import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Request, Response } from 'express';
import { z } from 'zod';
import { getInstalledApps, openWorkspace } from '../../tools/appTools.ts';
import { getEnvPath, getWorkspacesPath } from '../../config/dataPaths.ts';
import { getActiveAgentConfig, refreshAgent } from '../agent/agent.service.ts';

const CONFIGURABLE_KEY_NAMES = [
  'NEBIUS_API_KEY',
  'GROQ_API_KEY',
  'GOOGLE_API_KEY',
  'COHERE_API_KEY',
] as const;

type ConfigurableKeyName = (typeof CONFIGURABLE_KEY_NAMES)[number];

interface WorkspaceAction {
  name: string;
  target: string;
  args?: string[];
  delayAfterMs?: number;
}

interface WorkspaceConfig {
  name: string;
  aliases?: string[];
  actions: WorkspaceAction[];
}

type WorkspaceMap = Record<string, WorkspaceConfig>;

const workspaceActionSchema = z.object({
  name: z.string().trim().min(1, 'App name is required'),
  target: z.string().trim().min(1, 'App target/AppID is required'),
  args: z.array(z.string()).optional(),
  delayAfterMs: z.number().int().min(0).optional(),
});

const workspaceSaveSchema = z.object({
  key: z.string().trim().optional(),
  name: z.string().trim().min(1, 'Workspace name is required'),
  aliases: z.array(z.string().trim().min(1)).optional(),
  actions: z.array(workspaceActionSchema).min(1, 'Add at least one app to the workspace'),
});

const configUpdateSchema = z.object({
  nebiusModel: z.string().trim().min(1).optional(),
  groqWhisperModel: z.string().trim().min(1).optional(),
  keys: z
    .object({
      NEBIUS_API_KEY: z.string().optional(),
      GROQ_API_KEY: z.string().optional(),
      GOOGLE_API_KEY: z.string().optional(),
      COHERE_API_KEY: z.string().optional(),
    })
    .optional(),
});

async function readWorkspacesFile(): Promise<WorkspaceMap> {
  const workspacesPath = getWorkspacesPath();
  if (!existsSync(workspacesPath)) {
    return {};
  }
  const raw = await readFile(workspacesPath, 'utf-8');
  if (!raw.trim()) return {};
  return JSON.parse(raw) as WorkspaceMap;
}

async function writeWorkspacesFile(workspaces: WorkspaceMap): Promise<void> {
  await writeFile(getWorkspacesPath(), `${JSON.stringify(workspaces, null, 2)}\n`, 'utf-8');
}

function toWorkspaceKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function maskSecret(value: string | undefined): { configured: boolean; masked: string } {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) {
    return { configured: false, masked: '' };
  }
  const tail = trimmed.length > 4 ? trimmed.slice(-4) : trimmed;
  return {
    configured: true,
    masked: `••••${tail}`,
  };
}

function formatEnvValue(value: string): string {
  const sanitized = value.replace(/[\r\n]/g, '').trim();
  if (/[\s#'"`]/.test(sanitized)) {
    return JSON.stringify(sanitized);
  }
  return sanitized;
}

async function upsertEnvEntries(updates: Record<string, string>): Promise<void> {
  const envPath = getEnvPath();
  const existingRaw = existsSync(envPath) ? await readFile(envPath, 'utf-8') : '';
  const lines = existingRaw ? existingRaw.split(/\r?\n/) : [];
  const handled = new Set<string>();

  const nextLines = lines.map((line) => {
    const match = line.match(/^\s*([A-Za-z0-9_]+)\s*=/);
    if (!match) return line;
    const key = match[1];
    if (Object.prototype.hasOwnProperty.call(updates, key)) {
      handled.add(key);
      return `${key}=${formatEnvValue(updates[key])}`;
    }
    return line;
  });

  while (nextLines.length > 0 && nextLines[nextLines.length - 1] === '') {
    nextLines.pop();
  }

  for (const [key, value] of Object.entries(updates)) {
    if (!handled.has(key)) {
      nextLines.push(`${key}=${formatEnvValue(value)}`);
    }
  }

  await writeFile(envPath, `${nextLines.join('\n')}\n`, 'utf-8');
}

export async function getInstallAps(_req: Request, res: Response) {
  try {
    const allApps = await getInstalledApps();
    return res.send({
      status: 200,
      allapps: Array.isArray(allApps) ? allApps : allApps ? [allApps] : [],
    });
  } catch (error) {
    return res.status(500).send({
      message: 'Something Went Wrong',
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function listWorkspaces(_req: Request, res: Response) {
  try {
    const workspaces = await readWorkspacesFile();
    return res.status(200).json({
      success: true,
      workspaces,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to load workspaces',
    });
  }
}

export async function saveWorkspace(req: Request, res: Response) {
  const parsed = workspaceSaveSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid workspace payload',
    });
  }

  const { key: rawKey, name, aliases, actions } = parsed.data;
  const key = toWorkspaceKey(rawKey || name);
  if (!key) {
    return res.status(400).json({
      success: false,
      message: 'Workspace name must contain letters or numbers',
    });
  }

  try {
    const workspaces = await readWorkspacesFile();
    const workspace: WorkspaceConfig = {
      name,
      ...(aliases && aliases.length > 0 ? { aliases } : {}),
      actions,
    };

    workspaces[key] = workspace;
    await writeWorkspacesFile(workspaces);

    return res.status(200).json({
      success: true,
      key,
      workspace,
      workspaces,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to save workspace',
    });
  }
}

export async function deleteWorkspace(req: Request, res: Response) {
  const rawKey = typeof req.params.key === 'string' ? req.params.key.trim() : '';
  if (!rawKey) {
    return res.status(400).json({
      success: false,
      message: 'Workspace key is required',
    });
  }

  try {
    const workspaces = await readWorkspacesFile();
    const targetKey = Object.keys(workspaces).find(
      (k) => k === rawKey || k.toLowerCase() === rawKey.toLowerCase(),
    );

    if (!targetKey) {
      return res.status(404).json({
        success: false,
        message: `Workspace "${rawKey}" not found`,
      });
    }

    delete workspaces[targetKey];
    await writeWorkspacesFile(workspaces);

    return res.status(200).json({
      success: true,
      deletedKey: targetKey,
      workspaces,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to delete workspace',
    });
  }
}

export async function launchWorkspace(req: Request, res: Response) {
  const rawKey = typeof req.params.key === 'string' ? req.params.key.trim() : '';
  if (!rawKey) {
    return res.status(400).json({
      success: false,
      message: 'Workspace key is required',
    });
  }

  try {
    const result = await openWorkspace(rawKey);
    return res.status(result.success ? 200 : 400).json(result);
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to launch workspace',
    });
  }
}

export async function getConfig(_req: Request, res: Response) {
  try {
    const active = getActiveAgentConfig();
    const keys = Object.fromEntries(
      CONFIGURABLE_KEY_NAMES.map((keyName) => [keyName, maskSecret(process.env[keyName])]),
    ) as Record<ConfigurableKeyName, { configured: boolean; masked: string }>;

    return res.status(200).json({
      success: true,
      nebiusModel: active.nebiusModel,
      groqWhisperModel: active.groqWhisperModel,
      keys,
      availableModels: {
        nebius: [
          'nvidia/Nemotron-3.5-Super-VL',
          'meta-llama/Llama-3.3-70B-Instruct',
          'Qwen/Qwen3-32B',
        ],
        groqWhisper: ['whisper-large-v3', 'whisper-large-v3-turbo'],
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to load config',
    });
  }
}

export async function updateConfig(req: Request, res: Response) {
  const parsed = configUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid config payload',
    });
  }

  const { nebiusModel, groqWhisperModel, keys } = parsed.data;
  const envUpdates: Record<string, string> = {};

  if (nebiusModel) {
    envUpdates.NEBIUS_MODEL = nebiusModel;
    process.env.NEBIUS_MODEL = nebiusModel;
  }
  if (groqWhisperModel) {
    envUpdates.GROQ_WHISPER_MODEL = groqWhisperModel;
    process.env.GROQ_WHISPER_MODEL = groqWhisperModel;
  }
  if (keys) {
    for (const keyName of CONFIGURABLE_KEY_NAMES) {
      const value = keys[keyName];
      if (typeof value === 'string' && value.trim().length > 0) {
        const cleaned = value.trim();
        envUpdates[keyName] = cleaned;
        process.env[keyName] = cleaned;
      }
    }
  }

  try {
    if (Object.keys(envUpdates).length > 0) {
      await upsertEnvEntries(envUpdates);
      refreshAgent();
    }

    const active = getActiveAgentConfig();
    const maskedKeys = Object.fromEntries(
      CONFIGURABLE_KEY_NAMES.map((keyName) => [keyName, maskSecret(process.env[keyName])]),
    ) as Record<ConfigurableKeyName, { configured: boolean; masked: string }>;

    return res.status(200).json({
      success: true,
      nebiusModel: active.nebiusModel,
      groqWhisperModel: active.groqWhisperModel,
      keys: maskedKeys,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to save config',
    });
  }
}
