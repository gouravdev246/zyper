import 'dotenv/config';
import { ChatGroq } from '@langchain/groq';
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { Redis } from 'ioredis';
import { createAgent } from 'langchain';
import { appTools } from '../../tools/appTools.ts';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';
const MEMORY_KEY_PREFIX = 'agent:memory:';
const MEMORY_TTL_SECONDS = Number(process.env.REDIS_MEMORY_TTL_SECONDS) || 3600;
const MAX_HISTORY_MESSAGES = 20;

const redis = new Redis(REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  retryStrategy: () => null,
});

redis.on('error', (err: Error) => {
  console.warn('[Redis] Short-term memory unavailable:', err.message);
});

const model = new ChatGoogleGenerativeAI({
  model: 'gemini-3.5-flash-lite',
  temperature: 0,
});

export const agent = createAgent({
  model,
  tools: appTools,
  systemPrompt:
    'You are Zyper, a helpful Windows desktop assistant. Use the available tools to check installed or running apps, launch or close applications, and open configured workspaces accurately. Always verify app names/AppIDs with tools when unsure, and keep responses concise.',
});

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
  const history = await getMemory(sessionId);
  const messages: ChatMessage[] = [...history, { role: 'user', content: userMessage }];

  const result = await agent.invoke({ messages });
  console.log(result)
  const lastMessage = result.messages[result.messages.length - 1];
  const reply =
    typeof lastMessage?.content === 'string'
      ? lastMessage.content
      : JSON.stringify(lastMessage?.content ?? '');

  await saveMemory(sessionId, [...messages, { role: 'assistant', content: reply }]);

  return reply;
}
