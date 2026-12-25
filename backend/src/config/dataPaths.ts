import { mkdirSync } from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

let envLoaded = false;

export function getDataDir(): string {
  const configured = process.env.ZYPER_DATA_DIR?.trim();
  const dir = configured ? path.resolve(configured) : process.cwd();
  mkdirSync(dir, { recursive: true });
  return dir;
}

export function getEnvPath(): string {
  return path.join(getDataDir(), '.env');
}

export function getWorkspacesPath(): string {
  return path.join(getDataDir(), 'workspaces.json');
}

export function getAppOpenPath(): string {
  return path.join(getDataDir(), 'AppOpen.json');
}

export function getGoogleTokensPath(): string {
  return path.join(getDataDir(), 'googleTokens.json');
}

export function loadBackendEnv(): void {
  if (envLoaded) return;
  envLoaded = true;
  dotenv.config({ path: getEnvPath() });
}
