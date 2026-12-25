import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { getGoogleTokensPath } from '../../config/dataPaths.ts';

export interface GoogleTokens {
  access_token: string;
  refresh_token?: string;
  expiry_date: number;
  scope?: string;
  token_type?: string;
  email?: string;
}

export interface GoogleConnectionStatus {
  connected: boolean;
  configured: boolean;
  email?: string;
  redirectUri: string;
}

const DEFAULT_REDIRECT_URI = 'http://127.0.0.1:5001/api/google/callback';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email',
];

const pendingStates = new Map<string, number>();

function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? '';
  const redirectUri = process.env.GOOGLE_REDIRECT_URI?.trim() || DEFAULT_REDIRECT_URI;
  return {
    clientId,
    clientSecret,
    redirectUri,
    configured: Boolean(clientId && clientSecret),
  };
}

async function readTokensFile(): Promise<GoogleTokens | null> {
  const tokensPath = getGoogleTokensPath();
  if (!existsSync(tokensPath)) return null;

  try {
    const raw = await readFile(tokensPath, 'utf-8');
    if (!raw.trim()) return null;
    const parsed = JSON.parse(raw) as GoogleTokens;
    return parsed.access_token ? parsed : null;
  } catch {
    return null;
  }
}

async function writeTokensFile(tokens: GoogleTokens): Promise<void> {
  await writeFile(getGoogleTokensPath(), `${JSON.stringify(tokens, null, 2)}\n`, 'utf-8');
}

function cleanupExpiredStates(): void {
  const now = Date.now();
  for (const [state, expiresAt] of pendingStates) {
    if (expiresAt < now) {
      pendingStates.delete(state);
    }
  }
}

export function getGoogleAuthUrl(): { url: string; state: string; redirectUri: string } {
  const { clientId, redirectUri, configured } = getGoogleOAuthConfig();
  if (!configured) {
    throw new Error(
      'Google OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.'
    );
  }

  cleanupExpiredStates();
  const state = randomBytes(16).toString('hex');
  pendingStates.set(state, Date.now() + 10 * 60 * 1000);

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });

  return {
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    state,
    redirectUri,
  };
}

async function fetchGoogleUserEmail(accessToken: string): Promise<string | undefined> {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { email?: string };
    return data.email;
  } catch {
    return undefined;
  }
}

export async function exchangeGoogleCode(
  code: string,
  state?: string
): Promise<{ email?: string }> {
  const { clientId, clientSecret, redirectUri, configured } = getGoogleOAuthConfig();
  if (!configured) {
    throw new Error('Google OAuth is not configured.');
  }

  if (state) {
    cleanupExpiredStates();
    if (!pendingStates.has(state)) {
      throw new Error('Invalid or expired OAuth state. Please start connecting again.');
    }
    pendingStates.delete(state);
  }

  const body = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  });

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const tokenData = (await tokenRes.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    token_type?: string;
    error?: string;
    error_description?: string;
  };

  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error(
      tokenData.error_description || tokenData.error || 'Failed to exchange Google OAuth code.'
    );
  }

  const existing = await readTokensFile();
  const email = (await fetchGoogleUserEmail(tokenData.access_token)) ?? existing?.email;

  const tokens: GoogleTokens = {
    access_token: tokenData.access_token,
    refresh_token: tokenData.refresh_token ?? existing?.refresh_token,
    expiry_date: Date.now() + (tokenData.expires_in ?? 3600) * 1000,
    scope: tokenData.scope,
    token_type: tokenData.token_type,
    email,
  };

  await writeTokensFile(tokens);
  return { email };
}

export async function getValidGoogleAccessToken(): Promise<string> {
  const tokens = await readTokensFile();
  if (!tokens) {
    throw new Error(
      'Google account is not connected. Please connect your Google account in Zyper Settings first.'
    );
  }

  // Return cached token if still valid for at least 60 seconds
  if (Date.now() < tokens.expiry_date - 60_000) {
    return tokens.access_token;
  }

  if (!tokens.refresh_token) {
    throw new Error(
      'Google session expired and no refresh token is available. Please reconnect your Google account in Settings.'
    );
  }

  const { clientId, clientSecret, configured } = getGoogleOAuthConfig();
  if (!configured) {
    throw new Error('Google OAuth client credentials are missing in .env.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: tokens.refresh_token,
    grant_type: 'refresh_token',
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description ||
        data.error ||
        'Failed to refresh Google access token. Please reconnect your Google account.'
    );
  }

  const updated: GoogleTokens = {
    ...tokens,
    access_token: data.access_token,
    expiry_date: Date.now() + (data.expires_in ?? 3600) * 1000,
    scope: data.scope ?? tokens.scope,
  };
  await writeTokensFile(updated);
  return updated.access_token;
}

export async function getGoogleConnectionStatus(): Promise<GoogleConnectionStatus> {
  const { configured, redirectUri } = getGoogleOAuthConfig();
  const tokens = await readTokensFile();
  return {
    connected: Boolean(tokens?.access_token),
    configured,
    email: tokens?.email,
    redirectUri,
  };
}

export async function disconnectGoogleAccount(): Promise<void> {
  const tokens = await readTokensFile();
  if (tokens?.access_token) {
    await fetch(
      `https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(tokens.access_token)}`,
      { method: 'POST' }
    ).catch(() => {});
  }
  const tokensPath = getGoogleTokensPath();
  if (existsSync(tokensPath)) {
    await rm(tokensPath);
  }
}
