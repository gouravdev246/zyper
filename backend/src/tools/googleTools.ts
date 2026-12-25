import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getValidGoogleAccessToken } from '../modules/google/google.service.ts';

interface GmailHeader {
  name?: string;
  value?: string;
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

interface GmailMessageResponse {
  id: string;
  threadId?: string;
  snippet?: string;
  payload?: GmailMessagePart & { headers?: GmailHeader[] };
}

interface CalendarEventItem {
  id?: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
}

const GMAIL_API_BASE = 'https://gmail.googleapis.com/gmail/v1/users/me';
const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3/calendars/primary';

async function googleApiFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  const token = await getValidGoogleAccessToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  const data = text ? (JSON.parse(text) as T & { error?: { message?: string } }) : ({} as T);

  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google API error (${res.status})`;
    throw new Error(errMsg);
  }

  return data;
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf-8');
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractEmailBody(part?: GmailMessagePart): string {
  if (!part) return '';

  const findByMime = (node: GmailMessagePart, targetMime: string): string | null => {
    if (node.mimeType === targetMime && node.body?.data) {
      return decodeBase64Url(node.body.data);
    }
    for (const child of node.parts ?? []) {
      const found = findByMime(child, targetMime);
      if (found) return found;
    }
    return null;
  };

  const plain = findByMime(part, 'text/plain');
  if (plain) return plain.replace(/\s+/g, ' ').trim().slice(0, 2000);

  const html = findByMime(part, 'text/html');
  if (html) return stripHtmlTags(html).slice(0, 2000);

  if (part.body?.data) {
    return decodeBase64Url(part.body.data).replace(/\s+/g, ' ').trim().slice(0, 2000);
  }

  return '';
}

function getHeaderValue(headers: GmailHeader[] | undefined, name: string): string {
  const lower = name.toLowerCase();
  return headers?.find((h) => h.name?.toLowerCase() === lower)?.value ?? '';
}

function sanitizeHeaderValue(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

export async function gmailReadEmails(query?: string, maxResults = 5) {
  const limit = Math.min(Math.max(Math.round(maxResults), 1), 15);
  const params = new URLSearchParams({ maxResults: String(limit) });
  if (query?.trim()) {
    params.set('q', query.trim());
  }

  const list = await googleApiFetch<{ messages?: Array<{ id: string }> }>(
    `${GMAIL_API_BASE}/messages?${params.toString()}`
  );

  const messageRefs = list.messages ?? [];
  if (messageRefs.length === 0) {
    return { success: true, count: 0, emails: [] };
  }

  const details = await Promise.all(
    messageRefs.map((ref) =>
      googleApiFetch<GmailMessageResponse>(
        `${GMAIL_API_BASE}/messages/${encodeURIComponent(ref.id)}?format=full`
      )
    )
  );

  const emails = details.map((msg) => {
    const headers = msg.payload?.headers;
    const body = extractEmailBody(msg.payload);
    return {
      id: msg.id,
      from: getHeaderValue(headers, 'From'),
      subject: getHeaderValue(headers, 'Subject'),
      date: getHeaderValue(headers, 'Date'),
      snippet: msg.snippet ?? '',
      body: body || msg.snippet || '',
    };
  });

  return { success: true, count: emails.length, emails };
}

export async function gmailSendEmail(to: string, subject: string, body: string) {
  const cleanTo = sanitizeHeaderValue(to);
  const cleanSubject = sanitizeHeaderValue(subject);

  const rawMime = [
    `To: ${cleanTo}`,
    `Subject: ${cleanSubject}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset="UTF-8"',
    '',
    body,
  ].join('\r\n');

  const raw = Buffer.from(rawMime, 'utf-8').toString('base64url');
  const sent = await googleApiFetch<{ id: string; threadId?: string }>(
    `${GMAIL_API_BASE}/messages/send`,
    {
      method: 'POST',
      body: JSON.stringify({ raw }),
    }
  );

  return {
    success: true,
    id: sent.id,
    threadId: sent.threadId,
    to: cleanTo,
    subject: cleanSubject,
  };
}

function isDateOnly(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function addOneHourIso(isoStart: string): string {
  const parsed = new Date(isoStart);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid startTime format: "${isoStart}"`);
  }
  return new Date(parsed.getTime() + 60 * 60 * 1000).toISOString();
}

export async function calendarAddEvent(input: {
  summary: string;
  startTime: string;
  endTime?: string;
  description?: string;
  location?: string;
  timeZone?: string;
}) {
  const tz = input.timeZone?.trim() || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const startTrimmed = input.startTime.trim();
  const endTrimmed = input.endTime?.trim();

  const eventBody: Record<string, unknown> = {
    summary: input.summary.trim(),
    ...(input.description ? { description: input.description } : {}),
    ...(input.location ? { location: input.location } : {}),
  };

  if (isDateOnly(startTrimmed)) {
    const startDate = new Date(`${startTrimmed}T00:00:00Z`);
    const nextDay = new Date(startDate.getTime() + 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    eventBody.start = { date: startTrimmed };
    eventBody.end = { date: endTrimmed && isDateOnly(endTrimmed) ? endTrimmed : nextDay };
  } else {
    eventBody.start = { dateTime: startTrimmed, timeZone: tz };
    eventBody.end = {
      dateTime: endTrimmed || addOneHourIso(startTrimmed),
      timeZone: tz,
    };
  }

  const created = await googleApiFetch<CalendarEventItem>(`${CALENDAR_API_BASE}/events`, {
    method: 'POST',
    body: JSON.stringify(eventBody),
  });

  return {
    success: true,
    id: created.id,
    summary: created.summary,
    htmlLink: created.htmlLink,
    start: created.start,
    end: created.end,
  };
}

export async function calendarListEvents(input: {
  maxResults?: number;
  timeMin?: string;
  query?: string;
}) {
  const limit = Math.min(Math.max(Math.round(input.maxResults ?? 10), 1), 25);
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(limit),
    timeMin: input.timeMin?.trim() || new Date().toISOString(),
  });
  if (input.query?.trim()) {
    params.set('q', input.query.trim());
  }

  const data = await googleApiFetch<{ items?: CalendarEventItem[] }>(
    `${CALENDAR_API_BASE}/events?${params.toString()}`
  );

  const events = (data.items ?? []).map((item) => ({
    id: item.id,
    summary: item.summary ?? '(No title)',
    start: item.start?.dateTime ?? item.start?.date ?? '',
    end: item.end?.dateTime ?? item.end?.date ?? '',
    location: item.location,
    description: item.description,
    htmlLink: item.htmlLink,
  }));

  return { success: true, count: events.length, events };
}

export const gmailReadEmailsTool = tool(
  async ({ query, maxResults }) =>
    JSON.stringify(await gmailReadEmails(query, maxResults ?? 5)),
  {
    name: 'gmail_read_emails',
    description:
      'Reads and searches emails from the user’s connected Gmail account. Use this to find OTP codes, verification emails, receipts, or latest messages (e.g., query: "Amazon OTP").',
    schema: z.object({
      query: z
        .string()
        .optional()
        .describe(
          'Optional Gmail search query (e.g., "Amazon OTP", "from:amazon", "is:unread"). Omit to fetch the most recent emails.'
        ),
      maxResults: z
        .number()
        .optional()
        .describe('Maximum number of emails to return (1-15, defaults to 5).'),
    }),
  }
);

export const gmailSendEmailTool = tool(
  async ({ to, subject, body }) =>
    JSON.stringify(await gmailSendEmail(to, subject, body)),
  {
    name: 'gmail_send_email',
    description: 'Sends an email from the user’s connected Gmail account.',
    schema: z.object({
      to: z.string().describe('Recipient email address.'),
      subject: z.string().describe('Email subject line.'),
      body: z.string().describe('Plain-text body content of the email.'),
    }),
  }
);

export const calendarAddEventTool = tool(
  async ({ summary, startTime, endTime, description, location, timeZone }) =>
    JSON.stringify(
      await calendarAddEvent({
        summary,
        startTime,
        endTime,
        description,
        location,
        timeZone,
      })
    ),
  {
    name: 'calendar_add_event',
    description:
      'Creates a new event on the user’s primary Google Calendar.',
    schema: z.object({
      summary: z.string().describe('Event title or summary.'),
      startTime: z
        .string()
        .describe(
          'Event start in ISO 8601 format with timezone offset (e.g., "2026-12-25T15:00:00+05:30") or "YYYY-MM-DD" for all-day.'
        ),
      endTime: z
        .string()
        .optional()
        .describe(
          'Optional event end in ISO 8601 format (defaults to 1 hour after startTime).'
        ),
      description: z.string().optional().describe('Optional event description/notes.'),
      location: z.string().optional().describe('Optional event location or meeting link.'),
      timeZone: z
        .string()
        .optional()
        .describe('Optional IANA time zone (e.g., "Asia/Kolkata").'),
    }),
  }
);

export const calendarListEventsTool = tool(
  async ({ maxResults, timeMin, query }) =>
    JSON.stringify(await calendarListEvents({ maxResults, timeMin, query })),
  {
    name: 'calendar_list_events',
    description:
      'Lists upcoming events from the user’s primary Google Calendar.',
    schema: z.object({
      maxResults: z
        .number()
        .optional()
        .describe('Maximum number of events to return (1-25, defaults to 10).'),
      timeMin: z
        .string()
        .optional()
        .describe('Optional ISO 8601 lower bound for event start time (defaults to now).'),
      query: z
        .string()
        .optional()
        .describe('Optional free-text search term to filter events.'),
    }),
  }
);

export const googleTools = [
  gmailReadEmailsTool,
  gmailSendEmailTool,
  calendarAddEventTool,
  calendarListEventsTool,
];
