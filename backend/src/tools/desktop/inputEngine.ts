import { runUiaCommand } from './uiaEngine.ts';

const MODIFIER_MAP: Record<string, string> = {
  CTRL: '^',
  CONTROL: '^',
  ALT: '%',
  SHIFT: '+',
};

const SPECIAL_KEY_MAP: Record<string, string> = {
  ENTER: '{ENTER}',
  RETURN: '{ENTER}',
  TAB: '{TAB}',
  ESC: '{ESC}',
  ESCAPE: '{ESC}',
  BACKSPACE: '{BACKSPACE}',
  BKSP: '{BACKSPACE}',
  UP: '{UP}',
  DOWN: '{DOWN}',
  LEFT: '{LEFT}',
  RIGHT: '{RIGHT}',
  DELETE: '{DELETE}',
  DEL: '{DELETE}',
  INSERT: '{INSERT}',
  INS: '{INSERT}',
  HOME: '{HOME}',
  END: '{END}',
  PGUP: '{PGUP}',
  PAGEUP: '{PGUP}',
  PGDN: '{PGDN}',
  PAGEDOWN: '{PGDN}',
  SPACE: ' ',
  CAPSLOCK: '{CAPSLOCK}',
  PRINTSCREEN: '{PRTSC}',
  F1: '{F1}',
  F2: '{F2}',
  F3: '{F3}',
  F4: '{F4}',
  F5: '{F5}',
  F6: '{F6}',
  F7: '{F7}',
  F8: '{F8}',
  F9: '{F9}',
  F10: '{F10}',
  F11: '{F11}',
  F12: '{F12}',
};

function escapeSendKeysText(text: string): string {
  return text.replace(/([+^%~(){}])/g, '{$1}');
}

export function formatHotkeyForSendKeys(keys: string): string {
  const parts = keys
    .split('+')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    throw new Error('Hotkey string cannot be empty.');
  }

  let modifiers = '';
  const keyTokens: string[] = [];

  for (const part of parts) {
    const upper = part.toUpperCase();
    if (MODIFIER_MAP[upper]) {
      modifiers += MODIFIER_MAP[upper];
    } else if (SPECIAL_KEY_MAP[upper]) {
      keyTokens.push(SPECIAL_KEY_MAP[upper]);
    } else if (part.length === 1) {
      keyTokens.push(escapeSendKeysText(part.toLowerCase()));
    } else {
      throw new Error(`Unsupported key in hotkey: "${part}"`);
    }
  }

  if (keyTokens.length === 0) {
    throw new Error(`Hotkey "${keys}" must include a non-modifier key.`);
  }

  return `${modifiers}${keyTokens.join('')}`;
}

export async function sendKeys(text: string, pressEnter = false): Promise<void> {
  const escaped = escapeSendKeysText(text);
  const payload = pressEnter ? `${escaped}{ENTER}` : escaped;
  await runUiaCommand<{ success: boolean }>({ action: 'sendKeys', keys: payload });
}

export async function sendHotkey(keys: string): Promise<void> {
  const sendKeysSyntax = formatHotkeyForSendKeys(keys);
  await runUiaCommand<{ success: boolean }>({ action: 'sendKeys', keys: sendKeysSyntax });
}
