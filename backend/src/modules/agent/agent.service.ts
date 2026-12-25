import 'dotenv/config';
import Groq, { toFile } from 'groq-sdk';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import OpenAI from 'openai';
import type { StructuredToolInterface } from '@langchain/core/tools';
import { toJsonSchema } from '@langchain/core/utils/json_schema';
import { Redis } from 'ioredis';
import { appTools } from '../../tools/appTools.ts';
import { browserTools } from '../../tools/browserTools.ts';
import { desktopTools } from '../../tools/desktopTools.ts';
import { googleTools } from '../../tools/googleTools.ts';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const MEMORY_KEY_PREFIX = 'agent:memory:';
const MEMORY_TTL_SECONDS = Number(process.env.REDIS_MEMORY_TTL_SECONDS) || 3600;
const MAX_HISTORY_MESSAGES = 20;
const MAX_TOOL_STEPS = 20;

const DEFAULT_NEBIUS_MODEL = 'nvidia/Nemotron-3.5-Super-VL';
const DEFAULT_GROQ_WHISPER_MODEL = 'whisper-large-v3';
const DEFAULT_TTS_VOICE = 'en-US-AriaNeural';
const TTS_TIMEOUT_MS = 6000;
const MAX_TTS_CHARACTERS = 900;

export interface ActiveAgentConfig {
  nebiusModel: string;
  groqWhisperModel: string;
}

export function getActiveAgentConfig(): ActiveAgentConfig {
  return {
    nebiusModel: (process.env.NEBIUS_MODEL || '').trim() || DEFAULT_NEBIUS_MODEL,
    groqWhisperModel:
      (process.env.GROQ_WHISPER_MODEL || '').trim() || DEFAULT_GROQ_WHISPER_MODEL,
  };
}

const IS_MAC = process.platform === 'darwin';
const SEARCH_HOTKEY_EXAMPLE = IS_MAC ? 'CMD+K' : 'CTRL+K';

const SYSTEM_PROMPT = [
  `You are Zyper, an autonomous ${IS_MAC ? 'macOS' : 'Windows'} desktop and browser assistant.`,
  'Always complete the full user request end-to-end using your tools—never stop after just opening an app and tell the user to search, click, or type manually.',
  'Tool selection:',
  '- App management (appTools): get_installed_apps, launch_app, close_app, current_running_apps, open_workspace, launch_multiple_apps, close_multiple_apps.',
  '- Browser automation (browserTools): browser_navigate, browser_get_page_snapshot, browser_click, browser_type, browser_scroll.',
  '- Desktop app automation (desktopTools): desktop_focus_window, desktop_click_element, desktop_type_text, desktop_press_hotkey.',
  '- Google Workspace (googleTools): gmail_read_emails, gmail_send_email, calendar_add_event, calendar_list_events. If any Google tool reports the account is not connected, tell the user to connect their Google account in Settings.',
  'Desktop workflow (e.g. Spotify, Notepad/Notes, VS Code):',
  '1. If the app is not running, launch it via launch_app (check get_installed_apps if unsure of the AppID), then call desktop_focus_window with waitSeconds: 5 so the window finishes opening.',
  `2. Perform in-app actions with desktopTools: e.g. in Spotify use desktop_press_hotkey("${SEARCH_HOTKEY_EXAMPLE}") or desktop_click_element to focus search, desktop_type_text with pressEnter: true, then desktop_click_element to play the track.`,
  '3. Keep final responses concise, conversational, and voice-friendly (avoid heavy markdown/URLs): confirm completed actions clearly, and if key details or confirmation are needed (e.g. before sending an email or choosing an item), ask one clear short question.',
].join('\n');

const redis = new Redis(REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: () => null,
});

redis.on('error', (err: Error) => {
  console.warn('[Redis] Short-term memory unavailable:', err.message);
});

let cachedNebiusClient: OpenAI | null = null;
let cachedNebiusKey = '';

function getNebiusClient(): OpenAI {
  const apiKey = process.env.NEBIUS_API_KEY ?? '';
  if (!cachedNebiusClient || cachedNebiusKey !== apiKey) {
    cachedNebiusClient = new OpenAI({
      baseURL: 'https://api.tokenfactory.us-north1.nebius.com/v1/',
      apiKey,
    });
    cachedNebiusKey = apiKey;
  }
  return cachedNebiusClient;
}

const allTools: StructuredToolInterface[] = [
  ...appTools,
  ...browserTools,
  ...desktopTools,
  ...googleTools,
];
const toolMap = new Map<string, StructuredToolInterface>(allTools.map((t) => [t.name, t]));

const responsesTools: OpenAI.Responses.FunctionTool[] = allTools.map((t) => ({
  type: 'function',
  name: t.name,
  description: t.description,
  parameters: toJsonSchema(t.schema) as Record<string, unknown>,
  strict: false,
}));

async function getRedisClient(): Promise<Redis | null> {
  if (redis.status === 'ready') return redis;
  if (redis.status === 'wait') {
    try {
      await redis.connect();
      return redis;
    } catch {
      return null;
    }
  }
  return null;
}

async function getMemory(sessionId: string): Promise<ChatMessage[]> {
  const client = await getRedisClient();
  if (!client) return [];

  try {
    const raw = await client.get(`${MEMORY_KEY_PREFIX}${sessionId}`);
    return raw ? (JSON.parse(raw) as ChatMessage[]) : [];
  } catch {
    return [];
  }
}

async function saveMemory(sessionId: string, messages: ChatMessage[]): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;

  try {
    const trimmed = messages.slice(-MAX_HISTORY_MESSAGES);
    await client.set(
      `${MEMORY_KEY_PREFIX}${sessionId}`,
      JSON.stringify(trimmed),
      'EX',
      MEMORY_TTL_SECONDS
    );
  } catch (err) {
    console.warn('[Redis] Failed to save short-term memory:', err);
  }
}

export async function clearAgentMemory(sessionId = 'default'): Promise<void> {
  const client = await getRedisClient();
  if (!client) return;
  await client.del(`${MEMORY_KEY_PREFIX}${sessionId}`);
}

export async function runAgent(userMessage: string, sessionId = 'default'): Promise<string> {
  const start = performance.now();

  if (!process.env.NEBIUS_API_KEY?.trim()) {
    throw new Error('NEBIUS_API_KEY is not configured.');
  }

  const history = await getMemory(sessionId);
  const conversationMessages: ChatMessage[] = [...history, { role: 'user', content: userMessage }];

  const input: OpenAI.Responses.ResponseInputItem[] = conversationMessages.map((msg) => ({
    role: msg.role,
    content: msg.content,
  }));

  let reply = '';

  const { nebiusModel } = getActiveAgentConfig();
  const nebiusClient = getNebiusClient();

  for (let step = 0; step < MAX_TOOL_STEPS; step++) {
    const response = await nebiusClient.responses.create({
      model: nebiusModel,
      instructions: `${SYSTEM_PROMPT}\nCurrent local date/time: ${new Date().toString()}`,
      input,
      tools: responsesTools,
    });

    const functionCalls = response.output.filter(
      (item): item is OpenAI.Responses.ResponseFunctionToolCall => item.type === 'function_call'
    );

    if (functionCalls.length === 0) {
      reply = (response.output_text ?? '').trim();
      break;
    }

    for (const item of response.output) {
      if (item.type === 'function_call' || item.type === 'reasoning') {
        input.push(item);
      }
    }

    for (const call of functionCalls) {
      const targetTool = toolMap.get(call.name);
      let output: string;

      if (!targetTool) {
        output = JSON.stringify({ error: `Unknown tool: ${call.name}` });
      } else {
        try {
          const parsedArgs = call.arguments ? (JSON.parse(call.arguments) as Record<string, unknown>) : {};
          const result = await targetTool.invoke(parsedArgs);
          output = typeof result === 'string' ? result : JSON.stringify(result);
        } catch (err) {
          output = JSON.stringify({
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      input.push({
        type: 'function_call_output',
        call_id: call.call_id,
        output,
      });
    }
  }

  if (!reply) {
    reply = 'Reached maximum tool execution steps without a final response.';
  }

  await saveMemory(sessionId, [...conversationMessages, { role: 'assistant', content: reply }]);

  const end = performance.now();
  console.log(`Execution time of runAgent: ${(end - start).toFixed(3)} ms`);

  return reply;
}

let cachedGroqClient: Groq | null = null;
let cachedGroqKey = '';

function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY ?? '';
  if (!cachedGroqClient || cachedGroqKey !== apiKey) {
    cachedGroqClient = new Groq({ apiKey });
    cachedGroqKey = apiKey;
  }
  return cachedGroqClient;
}

export function refreshAgent(): void {
  cachedNebiusClient = null;
  cachedNebiusKey = '';
  cachedGroqClient = null;
  cachedGroqKey = '';
}

export async function transcribeAudioBuffer(
  audioBuffer: Buffer,
  mimeType = 'audio/wav'
): Promise<string> {
  const start = performance.now();

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured for voice transcription.');
  }

  const ext = mimeType.includes('webm') ? 'webm' : mimeType.includes('mp3') ? 'mp3' : 'wav';
  const file = await toFile(audioBuffer, `command.${ext}`, { type: mimeType });
  const { groqWhisperModel } = getActiveAgentConfig();

  const transcription = await getGroqClient().audio.transcriptions.create({
    file,
    model: groqWhisperModel,
    temperature: 0,
    response_format: 'verbose_json',
    language: 'en',
  });
  const end = performance.now();
  console.log(`Execution time Transcribe: ${(end - start).toFixed(3)} ms`);
  console.log(transcription.text);

  return (transcription.text ?? '').trim();
}

export function formatTextForSpeech(rawText: string): string {
  const cleaned = rawText
    .replace(/```[\s\S]*?```/g, ' code snippet omitted ')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[`*_~#>]/g, ' ')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= MAX_TTS_CHARACTERS) {
    return cleaned;
  }

  const sliced = cleaned.slice(0, MAX_TTS_CHARACTERS);
  const lastSentenceEnd = Math.max(
    sliced.lastIndexOf('.'),
    sliced.lastIndexOf('!'),
    sliced.lastIndexOf('?'),
  );
  return lastSentenceEnd > 120 ? sliced.slice(0, lastSentenceEnd + 1) : `${sliced}...`;
}

export function detectFollowUpExpected(reply: string): boolean {
  const trimmed = reply.trim();
  if (!trimmed) return false;
  if (trimmed.endsWith('?')) return true;

  const tail = trimmed.slice(-220).toLowerCase();
  if (/\?\s*["')]*$/.test(tail)) return true;

  return /\b(would you like|do you want|should i|which one|please confirm|confirm if|let me know|tell me which|what should i|who should i)\b/.test(
    tail,
  );
}

export function isVoiceStopPhrase(transcript: string): boolean {
  const normalized = transcript
    .toLowerCase()
    .replace(/[.,!?]+/g, '')
    .trim();
  return new Set([
    'stop',
    'cancel',
    'never mind',
    'nevermind',
    "that's all",
    'thats all',
    'nothing else',
    'no thanks',
    'no thank you',
    'bye',
    'bye zypee',
    'goodbye',
    'exit',
    'quiet',
    'shut up',
  ]).has(normalized);
}

export async function synthesizeSpeechBuffer(
  rawText: string,
  voice?: string,
): Promise<Buffer> {
  const spokenText = formatTextForSpeech(rawText);
  if (!spokenText) {
    return Buffer.alloc(0);
  }

  const selectedVoice =
    voice?.trim() || (process.env.ZYPEE_TTS_VOICE || '').trim() || DEFAULT_TTS_VOICE;

  const tts = new MsEdgeTTS();
  let timer: NodeJS.Timeout | undefined;

  const synthesisPromise = (async () => {
    await tts.setMetadata(
      selectedVoice,
      OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3,
    );
    const { audioStream } = tts.toStream(spokenText);
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  })();

  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error('Edge TTS timed out'));
    }, TTS_TIMEOUT_MS);
  });

  try {
    return await Promise.race([synthesisPromise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
    try {
      tts.close();
    } catch {
      // Ignore close errors.
    }
  }
}
