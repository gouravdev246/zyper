import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { escapeAppleScriptString } from './macOsController.ts';

const execFileAsync = promisify(execFile);

export interface MacUiActionResult {
  success: boolean;
  error?: string;
}

const KEY_CODE_MAP: Record<string, number> = {
  ENTER: 36,
  RETURN: 36,
  TAB: 48,
  SPACE: 49,
  DELETE: 51,
  BACKSPACE: 51,
  BKSP: 51,
  ESC: 53,
  ESCAPE: 53,
  FORWARDDELETE: 117,
  DEL: 117,
  LEFT: 123,
  RIGHT: 124,
  DOWN: 125,
  UP: 126,
  HOME: 115,
  END: 119,
  PAGEUP: 116,
  PGUP: 116,
  PAGEDOWN: 121,
  PGDN: 121,
  F1: 122,
  F2: 120,
  F3: 99,
  F4: 118,
  F5: 96,
  F6: 97,
  F7: 98,
  F8: 100,
  F9: 101,
  F10: 109,
  F11: 103,
  F12: 111,
};

const MODIFIER_MAP: Record<string, string> = {
  CMD: 'command down',
  COMMAND: 'command down',
  META: 'command down',
  SUPER: 'command down',
  WIN: 'command down',
  CTRL: 'control down',
  CONTROL: 'control down',
  OPT: 'option down',
  OPTION: 'option down',
  ALT: 'option down',
  SHIFT: 'shift down',
};

function formatAppleScriptError(error: unknown): string {
  if (error && typeof error === 'object') {
    const errObj = error as { stderr?: string; stdout?: string; message?: string };
    const raw = (errObj.stderr || errObj.stdout || errObj.message || '').trim();
    if (/not allowed assistive access|assistive access|(-1719)|(-25211)/i.test(raw)) {
      return 'macOS Accessibility permission is required. Enable it for Zyper/Terminal in System Settings > Privacy & Security > Accessibility.';
    }
    if (raw) return raw;
  }
  return String(error);
}

async function runAppleScript(script: string): Promise<string> {
  const { stdout } = await execFileAsync('osascript', ['-e', script]);
  return stdout.trim();
}

function normalizeTargetAppName(appName: string): string {
  const trimmed = appName.trim();
  if (trimmed.toLowerCase().endsWith('.app')) {
    return trimmed.slice(0, -4);
  }
  return trimmed;
}

/**
 * Resolves a partial/case-insensitive window or process query to a running macOS process name.
 * Falls back to the normalized query if no running process/window matched directly.
 */
async function resolveRunningMacProcess(query: string): Promise<string | null> {
  const escaped = escapeAppleScriptString(query.trim());
  const script = `
tell application "System Events"
  set q to "${escaped}"
  set procs to every application process whose background only is false
  repeat with p in procs
    if (name of p as text) is equal to q then
      return name of p as text
    end if
  end repeat
  ignoring case
    repeat with p in procs
      set pName to name of p as text
      if pName contains q then
        return pName
      end if
      try
        repeat with w in windows of p
          set wTitle to name of w as text
          if wTitle contains q then
            return pName
          end if
        end repeat
      end try
    end repeat
  end ignoring
  return ""
end tell
`;
  const resolved = await runAppleScript(script);
  return resolved || null;
}

/**
 * Activates and brings a macOS application window to the foreground.
 */
export async function focusWindowMac(appName: string): Promise<boolean> {
  if (process.platform !== 'darwin') {
    return false;
  }

  const normalized = normalizeTargetAppName(appName);
  if (!normalized) return false;

  try {
    const resolvedProc = await resolveRunningMacProcess(normalized);
    if (!resolvedProc) {
      return false;
    }

    const escapedProc = escapeAppleScriptString(resolvedProc);
    const script = `
tell application "${escapedProc}" to activate
tell application "System Events"
  if exists process "${escapedProc}" then
    set frontmost of process "${escapedProc}" to true
  end if
end tell
`;
    await runAppleScript(script);
    return true;
  } catch {
    return false;
  }
}

/**
 * Finds and clicks a UI element (button, menu item, menu bar item, or generic UI element)
 * inside a running macOS application process via AppleScript `System Events`.
 */
export async function macClickElement(
  appName: string,
  elementName: string
): Promise<MacUiActionResult> {
  if (process.platform !== 'darwin') {
    return { success: false, error: 'macClickElement is only supported on macOS.' };
  }

  const normalizedApp = normalizeTargetAppName(appName);
  const targetElement = elementName.trim();
  if (!normalizedApp || !targetElement) {
    return { success: false, error: 'Application name and element name are required.' };
  }

  try {
    const resolvedProc = await resolveRunningMacProcess(normalizedApp);
    if (!resolvedProc) {
      return {
        success: false,
        error: `Application or window matching "${appName}" is not currently running.`,
      };
    }

    const escapedProc = escapeAppleScriptString(resolvedProc);
    const escapedElement = escapeAppleScriptString(targetElement);

    const script = `
tell application "System Events"
  if not (exists process "${escapedProc}") then
    return "ERR_NOT_RUNNING"
  end if
  tell process "${escapedProc}"
    set frontmost to true
    set targetLabel to "${escapedElement}"

    if (count of windows) > 0 then
      tell front window
        set allElements to entire contents
        repeat with el in allElements
          try
            set elName to ""
            set elDesc to ""
            try
              set elName to name of el as text
            end try
            try
              set elDesc to description of el as text
            end try
            ignoring case
              if (elName is not "" and (elName is targetLabel or elName contains targetLabel)) or (elDesc is not "" and (elDesc is targetLabel or elDesc contains targetLabel)) then
                try
                  click el
                  return "OK"
                on error
                  try
                    perform action "AXPress" of el
                    return "OK"
                  end try
                end try
              end if
            end ignoring
          end try
        end repeat
      end tell
    end if

    -- Fallback: search menu bar items & menu items
    try
      repeat with mb in menu bar items of menu bar 1
        try
          set mbName to name of mb as text
          ignoring case
            if mbName is targetLabel or mbName contains targetLabel then
              click mb
              return "OK"
            end if
          end ignoring
        end try
        try
          repeat with mi in menu items of menu 1 of mb
            try
              set miName to name of mi as text
              ignoring case
                if miName is targetLabel or miName contains targetLabel then
                  click mi
                  return "OK"
                end if
              end ignoring
            end try
          end repeat
        end try
      end repeat
    end try
  end tell
  return "ERR_NOT_FOUND"
end tell
`;

    const result = await runAppleScript(script);
    if (result === 'OK') {
      return { success: true };
    }
    if (result === 'ERR_NOT_RUNNING') {
      return {
        success: false,
        error: `Application "${resolvedProc}" is not running.`,
      };
    }
    return {
      success: false,
      error: `Element "${elementName}" not found in "${resolvedProc}".`,
    };
  } catch (error) {
    return {
      success: false,
      error: formatAppleScriptError(error),
    };
  }
}

/**
 * Sets text directly on a matching input element inside a macOS window (if `inputName` is provided),
 * otherwise falls back to keystroke typing. Returns structured status.
 */
export async function macSetElementText(
  appName: string,
  inputName: string,
  text: string
): Promise<MacUiActionResult> {
  if (process.platform !== 'darwin') {
    return { success: false, error: 'macSetElementText is only supported on macOS.' };
  }

  try {
    const resolvedProc = await resolveRunningMacProcess(normalizeTargetAppName(appName));
    if (!resolvedProc) {
      return {
        success: false,
        error: `Application or window matching "${appName}" is not currently running.`,
      };
    }

    const escapedProc = escapeAppleScriptString(resolvedProc);
    const escapedInput = escapeAppleScriptString(inputName.trim());
    const escapedText = escapeAppleScriptString(text);

    const script = `
tell application "System Events"
  tell process "${escapedProc}"
    set frontmost to true
    if (count of windows) > 0 then
      tell front window
        set allElements to entire contents
        repeat with el in allElements
          try
            set elRole to role of el as text
            if elRole is "AXTextField" or elRole is "AXTextArea" or elRole is "AXComboBox" or elRole is "AXSearchField" then
              set elName to ""
              set elDesc to ""
              try
                set elName to name of el as text
              end try
              try
                set elDesc to description of el as text
              end try
              ignoring case
                if elName contains "${escapedInput}" or elDesc contains "${escapedInput}" then
                  set focused of el to true
                  set value of el to "${escapedText}"
                  return "OK"
                end if
              end ignoring
            end if
          end try
        end repeat
      end tell
    end if
  end tell
  return "ERR_NOT_FOUND"
end tell
`;

    const result = await runAppleScript(script);
    if (result === 'OK') {
      return { success: true };
    }
    return {
      success: false,
      error: `Input "${inputName}" not found in "${resolvedProc}".`,
    };
  } catch (error) {
    return {
      success: false,
      error: formatAppleScriptError(error),
    };
  }
}

/**
 * Types text into the currently focused macOS application using AppleScript `System Events`.
 */
export async function macTypeText(
  text: string,
  pressEnter = false
): Promise<void> {
  if (process.platform !== 'darwin') {
    throw new Error('macTypeText is only supported on macOS.');
  }

  const lines: string[] = ['tell application "System Events"'];
  if (text.length > 0) {
    const escaped = escapeAppleScriptString(text);
    lines.push(`  keystroke "${escaped}"`);
  }
  if (pressEnter) {
    lines.push('  key code 36');
  }
  lines.push('end tell');

  try {
    await runAppleScript(lines.join('\n'));
  } catch (error) {
    throw new Error(formatAppleScriptError(error));
  }
}

/**
 * Sends a keyboard shortcut or special key (e.g., `'CMD+S'`, `'CMD+L'`, `'CMD+Q'`,
 * `'CMD+SPACE'`, `'TAB'`, `'ENTER'`, `'ESC'`) via AppleScript `System Events`.
 */
export async function macPressHotkey(keys: string): Promise<void> {
  if (process.platform !== 'darwin') {
    throw new Error('macPressHotkey is only supported on macOS.');
  }

  const parts = keys
    .split('+')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    throw new Error('Hotkey string cannot be empty.');
  }

  const modifiers: string[] = [];
  const nonModifiers: string[] = [];

  for (const part of parts) {
    const upper = part.toUpperCase();
    const mappedModifier = MODIFIER_MAP[upper];
    if (mappedModifier) {
      if (!modifiers.includes(mappedModifier)) {
        modifiers.push(mappedModifier);
      }
    } else {
      nonModifiers.push(part);
    }
  }

  if (nonModifiers.length !== 1) {
    throw new Error(
      nonModifiers.length === 0
        ? `Hotkey "${keys}" must include a non-modifier key.`
        : `Unsupported multi-key sequence in hotkey: "${keys}".`
    );
  }

  const keyToken = nonModifiers[0];
  const upperKey = keyToken.toUpperCase();
  const usingClause = modifiers.length > 0 ? ` using {${modifiers.join(', ')}}` : '';

  let commandLine: string;
  if (KEY_CODE_MAP[upperKey] !== undefined) {
    commandLine = `key code ${KEY_CODE_MAP[upperKey]}${usingClause}`;
  } else if (keyToken.length === 1) {
    const escapedChar = escapeAppleScriptString(keyToken.toLowerCase());
    commandLine = `keystroke "${escapedChar}"${usingClause}`;
  } else {
    throw new Error(`Unsupported key in hotkey: "${keyToken}"`);
  }

  const script = `tell application "System Events" to ${commandLine}`;
  try {
    await runAppleScript(script);
  } catch (error) {
    throw new Error(formatAppleScriptError(error));
  }
}
