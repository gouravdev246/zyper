import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { focusWindow, uiaClick, uiaSetText } from './desktop/uiaEngine.ts';
import { sendHotkey, sendKeys } from './desktop/inputEngine.ts';
import { visionClick } from './desktop/visionEngine.ts';

const DESTRUCTIVE_HOTKEYS = new Set(['ALT+F4', 'CTRL+ALT+DEL', 'CTRL+ALT+DELETE', 'CTRL+SHIFT+ESC']);
const CRITICAL_WINDOWS = ['explorer', 'program manager', 'task manager', 'powershell', 'cmd', 'antigravity', 'system'];

function normalizeHotkey(keys: string): string {
  return keys
    .split('+')
    .map((part) => part.trim().toUpperCase())
    .filter(Boolean)
    .join('+');
}

function isDestructiveHotkey(keys: string, windowTitle?: string): string | null {
  const normalized = normalizeHotkey(keys);
  if (DESTRUCTIVE_HOTKEYS.has(normalized)) {
    const targetLower = windowTitle?.trim().toLowerCase() ?? '';
    const isCriticalWindow = CRITICAL_WINDOWS.some((w) => targetLower.includes(w));
    if (isCriticalWindow) {
      return `Blocked destructive hotkey "${normalized}" on critical window "${windowTitle}". Pass confirm=true to override.`;
    }
    return `Destructive hotkey "${normalized}" requires explicit confirmation (confirm=true).`;
  }
  return null;
}

export const desktopFocusWindowTool = tool(
  async ({ windowTitle, waitSeconds }) => {
    const deadline = Date.now() + Math.min(Math.max(waitSeconds ?? 0, 0), 15) * 1000;
    let focused = await focusWindow(windowTitle);

    while (!focused && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      focused = await focusWindow(windowTitle);
    }

    return JSON.stringify({
      success: focused,
      windowTitle,
      message: focused
        ? `Focused window matching "${windowTitle}".`
        : `No window matching "${windowTitle}" was found.`,
    });
  },
  {
    name: 'desktop_focus_window',
    description:
      'Brings an open Windows desktop application window matching windowTitle (partial, case-insensitive) to the foreground. Use waitSeconds (e.g., 5) right after launching an app so its window has time to appear.',
    schema: z.object({
      windowTitle: z
        .string()
        .describe('Full or partial title of the target window to focus (e.g., "Notepad", "Spotify", "Visual Studio Code").'),
      waitSeconds: z
        .number()
        .optional()
        .describe('Optional seconds to wait/poll for the window to appear (e.g., 5 right after launch_app).'),
    }),
  }
);

export const desktopClickElementTool = tool(
  async ({ windowTitle, elementName, useVisionFallback }) => {
    const uiaResult = await uiaClick(windowTitle, elementName);
    if (uiaResult.success) {
      return JSON.stringify({
        success: true,
        tier: 'uia',
        windowTitle,
        elementName,
      });
    }

    const shouldFallback = useVisionFallback ?? true;
    if (!shouldFallback) {
      return JSON.stringify({
        success: false,
        tier: 'uia',
        windowTitle,
        elementName,
        error: uiaResult.error,
      });
    }

    await focusWindow(windowTitle);
    const visionResult = await visionClick(windowTitle, elementName);
    return JSON.stringify({
      success: visionResult.success,
      tier: 'vision',
      windowTitle,
      elementName,
      x: visionResult.x,
      y: visionResult.y,
      error: visionResult.success ? undefined : visionResult.error ?? uiaResult.error,
    });
  },
  {
    name: 'desktop_click_element',
    description:
      'Clicks a UI button or control inside a Windows desktop window. Tries Windows UI Automation first and automatically falls back to Vision coordinate clicking if UIA fails.',
    schema: z.object({
      windowTitle: z
        .string()
        .describe('Full or partial title of the target window (e.g., "Calculator", "Spotify").'),
      elementName: z
        .string()
        .describe('Visible name/label of the button or element to click (e.g., "Save", "Play", "Seven").'),
      useVisionFallback: z
        .boolean()
        .optional()
        .describe('Whether to fall back to Vision coordinate clicking if UIA fails (defaults to true).'),
    }),
  }
);

export const desktopTypeTextTool = tool(
  async ({ text, windowTitle, inputName, pressEnter }) => {
    const shouldPressEnter = pressEnter ?? false;

    if (windowTitle && inputName) {
      const uiaResult = await uiaSetText(windowTitle, inputName, text);
      if (uiaResult.success) {
        if (shouldPressEnter) {
          await focusWindow(windowTitle);
          await sendKeys('', true);
        }
        return JSON.stringify({
          success: true,
          tier: 'uia',
          windowTitle,
          inputName,
          pressedEnter: shouldPressEnter,
        });
      }
    }

    if (windowTitle) {
      const focused = await focusWindow(windowTitle);
      if (!focused) {
        return JSON.stringify({
          success: false,
          tier: 'input',
          error: `Could not focus window "${windowTitle}" before typing.`,
        });
      }
    }

    await sendKeys(text, shouldPressEnter);
    return JSON.stringify({
      success: true,
      tier: 'input',
      windowTitle,
      pressedEnter: shouldPressEnter,
    });
  },
  {
    name: 'desktop_type_text',
    description:
      'Types text into a Windows desktop application. Uses UI Automation ValuePattern if both windowTitle and inputName are provided, otherwise focuses windowTitle (if given) and injects keystrokes directly.',
    schema: z.object({
      text: z.string().describe('The text to enter into the target input or focused window.'),
      windowTitle: z
        .string()
        .optional()
        .describe('Optional window title to target or focus before typing (e.g., "Notepad").'),
      inputName: z
        .string()
        .optional()
        .describe('Optional input field name for direct UI Automation value setting (requires windowTitle).'),
      pressEnter: z
        .boolean()
        .optional()
        .describe('Whether to press Enter after entering the text (defaults to false).'),
    }),
  }
);

export const desktopPressHotkeyTool = tool(
  async ({ keys, windowTitle, confirm }) => {
    const safetyBlock = isDestructiveHotkey(keys, windowTitle);
    if (safetyBlock && confirm !== true) {
      return JSON.stringify({
        success: false,
        blocked: true,
        keys,
        message: safetyBlock,
      });
    }

    if (windowTitle) {
      const focused = await focusWindow(windowTitle);
      if (!focused) {
        return JSON.stringify({
          success: false,
          keys,
          error: `Could not focus window "${windowTitle}" before sending hotkey.`,
        });
      }
    }

    await sendHotkey(keys);
    return JSON.stringify({
      success: true,
      keys,
      windowTitle,
    });
  },
  {
    name: 'desktop_press_hotkey',
    description:
      'Sends a keyboard shortcut or special key (e.g., "CTRL+S", "CTRL+L", "ALT+F4", "TAB", "ENTER", "ESC") to the active or specified window. Destructive shortcuts like ALT+F4 require confirm=true.',
    schema: z.object({
      keys: z
        .string()
        .describe('Hotkey combination or key name (e.g., "CTRL+S", "CTRL+SHIFT+S", "ALT+F4", "ENTER", "ESC").'),
      windowTitle: z
        .string()
        .optional()
        .describe('Optional window title to focus before sending the hotkey.'),
      confirm: z
        .boolean()
        .optional()
        .describe('Must be true to allow destructive hotkeys such as ALT+F4.'),
    }),
  }
);

export const desktopTools = [
  desktopFocusWindowTool,
  desktopClickElementTool,
  desktopTypeTextTool,
  desktopPressHotkeyTool,
];
