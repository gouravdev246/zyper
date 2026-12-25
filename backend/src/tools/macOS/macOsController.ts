import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface MacOsActionResult {
  success: boolean;
  message: string;
  error?: string;
}

export interface MacRunningApp {
  ProcessName: string;
  MainWindowTitle: string;
}

// Protect critical macOS system apps and processes from accidental termination.
export const PROTECTED_APPS_MAC = new Set([
  'finder',
  'system settings',
  'system preferences',
  'windowserver',
  'dock',
  'loginwindow',
  'spotlight',
  'control center',
  'notification center',
]);

/**
 * Escapes a string so it can be safely embedded inside an AppleScript double-quoted string literal.
 */
export function escapeAppleScriptString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
}

function normalizeMacAppName(rawName: string): string {
  let cleaned = rawName.trim();
  if (cleaned.toLowerCase().endsWith('.app')) {
    cleaned = cleaned.slice(0, -4);
  }
  return cleaned;
}

function extractBaseAppName(target: string): string {
  const trimmed = target.trim();
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/').filter(Boolean);
    const last = parts[parts.length - 1] ?? trimmed;
    return normalizeMacAppName(last);
  }
  return normalizeMacAppName(trimmed);
}

function formatExecError(error: unknown): string {
  if (error && typeof error === 'object') {
    const errObj = error as { stderr?: string; stdout?: string; message?: string };
    const stderr = typeof errObj.stderr === 'string' ? errObj.stderr.trim() : '';
    const stdout = typeof errObj.stdout === 'string' ? errObj.stdout.trim() : '';
    if (stderr) return stderr;
    if (stdout) return stdout;
    if (typeof errObj.message === 'string' && errObj.message.trim()) {
      return errObj.message.trim();
    }
  }
  return String(error);
}

/**
 * Launches a macOS application by name or `.app` bundle path using `open -a`.
 */
export async function openAppMac(
  appName: string,
  args: string[] = []
): Promise<MacOsActionResult> {
  if (process.platform !== 'darwin') {
    return {
      success: false,
      message: 'openAppMac is only supported on macOS.',
      error: 'Unsupported platform',
    };
  }

  const trimmed = appName?.trim() ?? '';
  if (!trimmed) {
    return {
      success: false,
      message: 'Invalid application name.',
      error: 'Invalid application name.',
    };
  }

  const openArgs = ['-a', trimmed];
  if (args.length > 0) {
    openArgs.push('--args', ...args);
  }

  try {
    await execFileAsync('open', openArgs);
    return {
      success: true,
      message: `Launched ${trimmed}.`,
    };
  } catch (error) {
    const detail = formatExecError(error);
    return {
      success: false,
      message: `Failed to launch ${trimmed}: ${detail}`,
      error: detail,
    };
  }
}

/**
 * Closes a running macOS application gracefully (`osascript` quit) or forcefully (`killall -9`).
 * Blocks protected macOS system apps in `PROTECTED_APPS_MAC`.
 */
export async function closeAppMac(
  appName: string,
  force = false
): Promise<MacOsActionResult> {
  if (process.platform !== 'darwin') {
    return {
      success: false,
      message: 'closeAppMac is only supported on macOS.',
      error: 'Unsupported platform',
    };
  }

  if (!appName || typeof appName !== 'string' || !appName.trim()) {
    return {
      success: false,
      message: 'Invalid process name.',
      error: 'Invalid process name.',
    };
  }

  const safeName = extractBaseAppName(appName);
  if (!safeName) {
    return {
      success: false,
      message: 'Invalid process name.',
      error: 'Invalid process name.',
    };
  }

  if (PROTECTED_APPS_MAC.has(safeName.toLowerCase())) {
    return {
      success: false,
      message: `Blocked: "${safeName}" is a protected macOS system process.`,
      error: 'Protected macOS system process.',
    };
  }

  if (force) {
    try {
      await execFileAsync('killall', ['-9', safeName]);
      return {
        success: true,
        message: `Successfully force-closed ${safeName}.`,
      };
    } catch (error) {
      const detail = formatExecError(error);
      if (/no matching processes/i.test(detail)) {
        return {
          success: false,
          message: `${safeName} is not currently running.`,
          error: detail,
        };
      }
      return {
        success: false,
        message: `Failed to close ${safeName}: ${detail}`,
        error: detail,
      };
    }
  }

  const escapedName = escapeAppleScriptString(safeName);
  try {
    // Check if the process is currently running so we return a clean message if not
    const { stdout: runningCheck } = await execFileAsync('osascript', [
      '-e',
      `tell application "System Events" to (name of processes whose background only is false) contains "${escapedName}"`,
    ]);

    if (runningCheck.trim().toLowerCase() !== 'true') {
      // Fallback: check pgrep -ix in case process name differs slightly from display name
      try {
        await execFileAsync('pgrep', ['-ix', safeName]);
      } catch {
        return {
          success: false,
          message: `${safeName} is not currently running.`,
        };
      }
    }

    await execFileAsync('osascript', ['-e', `quit app "${escapedName}"`]);
    return {
      success: true,
      message: `Successfully closed ${safeName}.`,
    };
  } catch (error) {
    const detail = formatExecError(error);
    if (/not running|application isn’t running|application isn't running|can’t get application|can't get application/i.test(detail)) {
      return {
        success: false,
        message: `${safeName} is not currently running.`,
        error: detail,
      };
    }
    return {
      success: false,
      message: `Failed to close ${safeName}: ${detail}`,
      error: detail,
    };
  }
}

/**
 * Lists currently running non-background macOS applications and their front window titles
 * using `osascript` / `System Events`.
 */
export async function currentRunningAppsMac(): Promise<MacRunningApp[]> {
  if (process.platform !== 'darwin') {
    return [];
  }

  const script = `
tell application "System Events"
  set outputLines to {}
  set visibleProcs to every application process whose background only is false
  repeat with p in visibleProcs
    set pName to name of p
    set winTitle to pName
    try
      if (count of windows of p) > 0 then
        set maybeTitle to name of front window of p
        if maybeTitle is not missing value and maybeTitle is not "" then
          set winTitle to maybeTitle
        end if
      end if
    end try
    set end of outputLines to pName & "|||" & winTitle
  end repeat
  set AppleScript's text item delimiters to linefeed
  return outputLines as text
end tell
`;

  const { stdout } = await execFileAsync('osascript', ['-e', script], {
    maxBuffer: 1024 * 1024 * 5,
  });

  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const separatorIdx = line.indexOf('|||');
      if (separatorIdx === -1) {
        return { ProcessName: line, MainWindowTitle: line };
      }
      const processName = line.slice(0, separatorIdx).trim();
      const windowTitle = line.slice(separatorIdx + 3).trim() || processName;
      return {
        ProcessName: processName,
        MainWindowTitle: windowTitle,
      };
    });
}
