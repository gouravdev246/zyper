import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getAppOpenPath, getWorkspacesPath } from '../config/dataPaths.ts';
import { getInstalledAppsMac } from './macOS/macAppDiscovery.ts';
import {
  closeAppMac,
  currentRunningAppsMac,
  openAppMac,
} from './macOS/macOsController.ts';

interface InstalledApp {
  Name: string;
  AppID: string;
}

export interface LaunchAppResult {
  success: boolean;
  target: string;
  resolvedTarget: string;
  method: 'appsFolder' | 'executable' | 'shell';
  message: string;
  timestamp: string;
  error?: string;
}


export async function getInstalledApps() {
  if (process.platform === 'darwin') {
    const macApps = await getInstalledAppsMac();
    return macApps.map((app) => ({
      Name: app.name,
      AppID: app.path,
    }));
  }

  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', 'Get-StartApps | Select-Object Name, AppID | ConvertTo-Json'],
      { maxBuffer: 1024 * 1024 * 5 },
      (error, stdout) => {
        if (error) return reject(error);
        // await writeFile('./appList.json' , JSON.parse(stdout))

        resolve(JSON.parse(stdout));
      }
    );
  });
}

const DIRECT_EXT_RE = /\.(exe|bat|cmd|com|msc)$/i;

function isOnPath(command: string): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('where.exe', [command], (error) => resolve(!error));
  });
}

function isAppsFolderPattern(target: string): boolean {
  // UWP AppIDs ("...!App") or KnownFolder GUID AppIDs ("{GUID}\app.exe")
  if (target.includes('!') || target.startsWith('{')) {
    return true;
  }
  // Filesystem paths or explicit executable names are not AppsFolder AppIDs
  if (
    target.includes('\\') ||
    target.includes('/') ||
    existsSync(target) ||
    DIRECT_EXT_RE.test(target)
  ) {
    return false;
  }
  // Dotted Win32/Squirrel AUMIDs (e.g., "Docker.DockerForWindows.Settings", "com.squirrel.MongoDBCompass.MongoDBCompass")
  return target.includes('.');
}

async function resolveLaunchSpec(
  target: string,
  args: string[] = []
): Promise<{
  command: string;
  spawnArgs: string[];
  shell: boolean;
  method: LaunchAppResult['method'];
  resolvedTarget: string;
}> {
  const trimmed = target.trim();

  if (isAppsFolderPattern(trimmed)) {
    return {
      command: 'explorer.exe',
      spawnArgs: [`shell:AppsFolder\\${trimmed}`],
      shell: false,
      method: 'appsFolder',
      resolvedTarget: trimmed,
    };
  }

  // Explicit path or .exe/.bat/.cmd/.com/.msc command
  if (
    trimmed.includes('\\') ||
    trimmed.includes('/') ||
    existsSync(trimmed) ||
    DIRECT_EXT_RE.test(trimmed)
  ) {
    return {
      command: trimmed,
      spawnArgs: args,
      shell: !trimmed.toLowerCase().endsWith('.exe'),
      method: trimmed.toLowerCase().endsWith('.exe') ? 'executable' : 'shell',
      resolvedTarget: trimmed,
    };
  }

  // Bare word: prefer PATH if found (or args provided), otherwise look up Start Menu AppID/Name (e.g., "Chrome", "MSEdge", "Docker Desktop")
  if (args.length > 0 || (await isOnPath(trimmed))) {
    return {
      command: trimmed,
      spawnArgs: args,
      shell: true,
      method: 'shell',
      resolvedTarget: trimmed,
    };
  }

  const installed = (await getInstalledApps()) as InstalledApp[] | InstalledApp;
  const apps = Array.isArray(installed) ? installed : [installed];
  const lower = trimmed.toLowerCase();
  const matched = apps.find(
    (app) => app.AppID?.toLowerCase() === lower || app.Name?.toLowerCase() === lower
  );

  if (matched?.AppID) {
    return {
      command: 'explorer.exe',
      spawnArgs: [`shell:AppsFolder\\${matched.AppID}`],
      shell: false,
      method: 'appsFolder',
      resolvedTarget: matched.AppID,
    };
  }

  return {
    command: trimmed,
    spawnArgs: args,
    shell: true,
    method: 'shell',
    resolvedTarget: trimmed,
  };
}

async function spawnDetachedApp(
  target: string,
  args: string[] = []
): Promise<{ child: ChildProcess; method: LaunchAppResult['method']; resolvedTarget: string }> {
  const spec = await resolveLaunchSpec(target, args);
  const child = spawn(spec.command, spec.spawnArgs, {
    detached: true,
    stdio: 'ignore',
    shell: spec.shell,
  });
  child.unref();
  return { child, method: spec.method, resolvedTarget: spec.resolvedTarget };
}

async function recordAppOpen(entry: LaunchAppResult): Promise<void> {
  const appOpenPath = getAppOpenPath();
  let history: LaunchAppResult[] = [];
  if (existsSync(appOpenPath)) {
    try {
      const raw = await readFile(appOpenPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        history = parsed as LaunchAppResult[];
      }
    } catch {
      history = [];
    }
  }

  history.push(entry);
  await writeFile(appOpenPath, JSON.stringify(history, null, 2), 'utf-8');
}

export async function launchApp(
  target: string,
  args: string[] = []
): Promise<LaunchAppResult> {
  const timestamp = new Date().toISOString();

  if (process.platform === 'darwin') {
    const macResult = await openAppMac(target, args);
    const result: LaunchAppResult = {
      success: macResult.success,
      target,
      resolvedTarget: target.trim(),
      method: 'shell',
      message: macResult.message,
      timestamp,
      ...(macResult.error ? { error: macResult.error } : {}),
    };
    await recordAppOpen(result);
    return result;
  }

  try {
    const { child, method, resolvedTarget } = await spawnDetachedApp(target, args);
    await new Promise<void>((resolve, reject) => {
      child.once('spawn', () => resolve());
      child.once('error', (err) => reject(err));
    });

    const result: LaunchAppResult = {
      success: true,
      target,
      resolvedTarget,
      method,
      message: `Launched ${resolvedTarget}.`,
      timestamp,
    };
    await recordAppOpen(result);
    return result;
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    const result: LaunchAppResult = {
      success: false,
      target,
      resolvedTarget: target,
      method: 'shell',
      message: `Failed to launch ${target}: ${errorMessage}`,
      timestamp,
      error: errorMessage,
    };
    await recordAppOpen(result);
    return result;
  }
}

export async function launchmultipleApp(targetapps: string[]) {
  const results: LaunchAppResult[] = [];
  for (const app of targetapps) {
    results.push(await launchApp(app, []));
  }
  const failedCount = results.filter((r) => !r.success).length;
  return {
    success: failedCount === 0,
    results,
    message:
      failedCount === 0
        ? 'Opened all apps successfully.'
        : `Completed with ${failedCount} failure(s).`,
  };
}

export async function closemultipleapp(targetapps: string[], force = false) {
  const results = [];
  for (const app of targetapps) {
    const res = await closeApp(app, force);
    results.push({ target: app, ...(res as { success: boolean; message: string }) });
  }
  const failedCount = results.filter((r) => !r.success).length;
  return {
    success: failedCount === 0,
    results,
    message:
      failedCount === 0
        ? 'Closed all apps successfully.'
        : `Completed with ${failedCount} failure(s).`,
  };
}


// Protect critical Windows processes from accidental termination
const PROTECTED_PROCESSES = new Set([
  'explorer.exe',
  'svchost.exe',
  'csrss.exe',
  'wininit.exe',
  'winlogon.exe',
  'lsass.exe',
  'system',
]);

/**
 * Closes a Windows application by process name.
 * @param {string} processName - e.g., "chrome", "chrome.exe", "Code.exe"
 * @param {boolean} force - true for immediate kill (/F /T), false for graceful close
 * @returns {Promise<{ success: boolean, message: string }>}
 */
export function closeApp(processName : string, force = false) {
  if (process.platform === 'darwin') {
    return closeAppMac(processName, force);
  }

  return new Promise((resolve) => {
    if (!processName || typeof processName !== 'string') {
      return resolve({ success: false, message: 'Invalid process name.' });
    }

    // Normalize input (e.g., "chrome" -> "chrome.exe")
    const normalized = processName.trim().toLowerCase().endsWith('.exe')
      ? processName.trim()
      : `${processName.trim()}.exe`;

    if (PROTECTED_PROCESSES.has(normalized.toLowerCase())) {
      return resolve({
        success: false,
        message: `Blocked: "${normalized}" is a protected Windows system process.`,
      });
    }

    const args = force
      ? ['/F', '/IM', normalized, '/T']
      : ['/IM', normalized];

    execFile('taskkill.exe', args, (error, stdout, stderr) => {
      if (error) {
        const output = (stderr || stdout || error.message).trim();
        if (output.includes('not found')) {
          return resolve({
            success: false,
            message: `${normalized} is not currently running.`,
          });
        }
        return resolve({
          success: false,
          message: `Failed to close ${normalized}: ${output}`,
        });
      }

      resolve({
        success: true,
        message: `Successfully closed ${normalized}.`,
      });
    });
  });
}



export function CurrentRunningApps(){
  if (process.platform === 'darwin') {
    return currentRunningAppsMac();
  }

   return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', 'Get-Process | Where-Object { $_.MainWindowTitle -ne "" } | Select-Object ProcessName, MainWindowTitle | ConvertTo-Json'],
      { maxBuffer: 1024 * 1024 * 5 },
      (error, stdout) => {
        if (error) return reject(error);
        // await writeFile('./appList.json' , JSON.parse(stdout))

        resolve(JSON.parse(stdout));
      }
    );
  });
}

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

interface WorkspaceProgress {
  step: string;
}

interface WorkspaceActionResult {
  app: string;
  status: 'launched' | 'failed';
  error?: string;
}

export interface OpenWorkspaceResult {
  success: boolean;
  workspace?: string;
  results?: WorkspaceActionResult[];
  message: string;
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));


function loadWorkspaces(): WorkspaceMap {
  const workspacesPath = getWorkspacesPath();
  if (!existsSync(workspacesPath)) {
    return {};
  }
  const raw = readFileSync(workspacesPath, 'utf-8');
  return JSON.parse(raw) as WorkspaceMap;
}

function resolveWorkspace(
  query: string,
  workspaces: WorkspaceMap
): { key: string; config: WorkspaceConfig } | null {
  const normalized = query.trim().toLowerCase();

  if (workspaces[normalized]) {
    return { key: normalized, config: workspaces[normalized] };
  }

  for (const [key, config] of Object.entries(workspaces)) {
    const aliases = (config.aliases ?? []).map((alias) => alias.toLowerCase());
    if (aliases.includes(normalized) || config.name.toLowerCase() === normalized) {
      return { key, config };
    }
  }

  return null;
}

/**
 * Sets up a predefined workspace by launching all configured applications.
 * @param workspaceQuery - Workspace key, name, or alias (e.g., "coding", "fullstack", "study")
 * @param onProgress - Optional callback to stream progress updates
 */
export async function openWorkspace(
  workspaceQuery: string,
  onProgress: (status: WorkspaceProgress) => void = () => {}
): Promise<OpenWorkspaceResult> {
  const workspaces = loadWorkspaces();
  const match = resolveWorkspace(workspaceQuery, workspaces);

  if (!match) {
    const available = Object.values(workspaces)
      .map((w) => w.name)
      .join(', ');
    return {
      success: false,
      message: `Workspace "${workspaceQuery}" not found. Available workspaces: ${available || 'None'}.`,
    };
  }

  const { config } = match;
  const results: WorkspaceActionResult[] = [];

  onProgress({ step: `Setting up ${config.name}...` });

  for (const action of config.actions) {
    try {
      onProgress({ step: `Opening ${action.name}...` });
      const launchResult = await launchApp(action.target, action.args ?? []);
      if (launchResult.success) {
        results.push({ app: action.name, status: 'launched' });
      } else {
        results.push({
          app: action.name,
          status: 'failed',
          error: launchResult.error ?? launchResult.message,
        });
      }

      if (action.delayAfterMs && action.delayAfterMs > 0) {
        await sleep(action.delayAfterMs);
      }
    } catch (error) {
      results.push({
        app: action.name,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const failedCount = results.filter((r) => r.status === 'failed').length;
  return {
    success: failedCount === 0,
    workspace: config.name,
    results,
    message:
      failedCount === 0
        ? `${config.name} is ready.`
        : `${config.name} launched with ${failedCount} error(s).`,
  };
}



export const getInstalledAppsTool = tool(
  async () => {
    const apps = await getInstalledApps();
    return JSON.stringify(apps);
  },
  {
    name: 'get_installed_apps',
    description:
      'Lists all installed desktop applications (Windows Start Menu & UWP/Store apps, or macOS .app bundles) with their Name and AppID. Use this to find the AppID or name needed to launch an app.',
    schema: z.object({}),
  }
);

export const launchAppTool = tool(
  async ({ target, args }) => {
    const result = await launchApp(target, args ?? []);
    return JSON.stringify(result);
  },
  {
    name: 'launch_app',
    description:
      'Launches a desktop application by app Name, AppID/bundle path (from get_installed_apps), executable path, or command alias on Windows or macOS.',
    schema: z.object({
      target: z
        .string()
        .describe(
          'Application target to launch: an AppID/bundle path or Name (from get_installed_apps), a full executable path, or a command alias (e.g., "code", "notepad", "Spotify").'
        ),
      args: z
        .array(z.string())
        .optional()
        .describe(
          'Optional command-line arguments to pass when launching the application.'
        ),
    }),
  }
);

export const closeAppTool = tool(
  async ({ processName, force }) => {
    const result = await closeApp(processName, force ?? false);
    return JSON.stringify(result);
  },
  {
    name: 'close_app',
    description:
      'Closes a running desktop application by its process or app name (e.g., "chrome", "chrome.exe", "Code.exe", "Safari"). Blocks protected OS system processes.',
    schema: z.object({
      processName: z
        .string()
        .describe(
          'Process or application name to close (e.g., "chrome", "chrome.exe", "Code.exe", "Spotify").'
        ),
      force: z
        .boolean()
        .optional()
        .describe(
          'True for immediate forced termination; false or omitted for a graceful close.'
        ),
    }),
  }
);

export const currentRunningAppsTool = tool(
  async () => {
    const apps = await CurrentRunningApps();
    return JSON.stringify(apps);
  },
  {
    name: 'current_running_apps',
    description:
      'Lists currently running desktop applications that have a visible window, returning each ProcessName and MainWindowTitle.',
    schema: z.object({}),
  }
);

export const openWorkspaceTool = tool(
  async ({ workspaceQuery }) => {
    const result = await openWorkspace(workspaceQuery);
    return JSON.stringify(result);
  },
  {
    name: 'open_workspace',
    description:
      'Sets up a predefined workspace from workspaces.json by launching all of its configured applications in order (e.g., "coding", "fullstack", "study"). Matches by workspace key, display name, or alias and returns per-app launch results.',
    schema: z.object({
      workspaceQuery: z
        .string()
        .describe(
          'Workspace key, display name, or alias to launch (e.g., "coding", "fullstack", "study").'
        ),
    }),
  }
);

export const launchMultipleAppsTool = tool(
  async ({ targetapps }) => {
    const result = await launchmultipleApp(targetapps);
    return JSON.stringify(result);
  },
  {
    name: 'launch_multiple_apps',
    description:
      'Launches multiple Windows applications at once from a list of targets (Start Menu AppIDs, app Names, .exe paths, or PATH command aliases) and returns per-app launch results.',
    schema: z.object({
      targetapps: z
        .array(z.string())
        .min(1)
        .describe(
          'List of application targets to launch (Start Menu AppIDs or Names from get_installed_apps, .exe paths, or PATH command aliases).'
        ),
    }),
  }
);

export const closeMultipleAppsTool = tool(
  async ({ targetapps, force }) => {
    const result = await closemultipleapp(targetapps, force ?? false);
    return JSON.stringify(result);
  },
  {
    name: 'close_multiple_apps',
    description:
      'Closes multiple running Windows applications at once by their process names (e.g., ["chrome", "Code.exe"]). Blocks protected Windows system processes and returns per-app results.',
    schema: z.object({
      targetapps: z
        .array(z.string())
        .min(1)
        .describe(
          'List of process names to close (e.g., ["chrome", "notepad.exe", "Code.exe"]).'
        ),
      force: z
        .boolean()
        .optional()
        .describe(
          'True for immediate forced termination (/F /T) on all listed apps; false or omitted for a graceful close.'
        ),
    }),
  }
);

export const appTools = [
  getInstalledAppsTool,
  launchAppTool,
  closeAppTool,
  currentRunningAppsTool,
  openWorkspaceTool,
  launchMultipleAppsTool,
  closeMultipleAppsTool,
];

