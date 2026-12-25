import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { focusWindow, uiaClick, uiaSetText } from './desktop/uiaEngine.ts';
import { sendHotkey, sendKeys } from './desktop/inputEngine.ts';
import { visionClick } from './desktop/visionEngine.ts';
import {
  focusWindowMac,
  macClickElement,
  macPressHotkey,
  macSetElementText,
  macTypeText,
} from './macOS/macDesktopEngine.ts';

const isMac = (): boolean => process.platform === 'darwin';

async function focusPlatformWindow(windowTitle: string): Promise<boolean> {
  return isMac() ? focusWindowMac(windowTitle) : focusWindow(windowTitle);
}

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
    let focused = await focusPlatformWindow(windowTitle);

    while (!focused && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      focused = await focusPlatformWindow(windowTitle);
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
      'Brings an open desktop application window matching windowTitle (partial, case-insensitive) to the foreground on Windows or macOS. Use waitSeconds (e.g., 5) right after launching an app so its window has time to appear.',
    schema: z.object({
      windowTitle: z
        .string()
        .describe('Full or partial title/app name of the target window to focus (e.g., "Notepad", "Spotify", "Visual Studio Code").'),
      waitSeconds: z
        .number()
        .optional()
        .describe('Optional seconds to wait/poll for the window to appear (e.g., 5 right after launch_app).'),
    }),
  }
);

export const desktopClickElementTool = tool(
  async ({ windowTitle, elementName, useVisionFallback }) => {
    if (isMac()) {
      const macResult = await macClickElement(windowTitle, elementName);
      return JSON.stringify({
        success: macResult.success,
        tier: 'applescript',
        windowTitle,
        elementName,
        ...(macResult.error ? { error: macResult.error } : {}),
      });
    }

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
      'Clicks a UI button or control inside a desktop window (uses AppleScript System Events on macOS; tries Windows UI Automation first with Vision fallback on Windows).',
    schema: z.object({
      windowTitle: z
        .string()
        .describe('Full or partial title/app name of the target window (e.g., "Calculator", "Spotify").'),
      elementName: z
        .string()
        .describe('Visible name/label of the button or element to click (e.g., "Save", "Play", "Seven").'),
      useVisionFallback: z
        .boolean()
        .optional()
        .describe('Whether to fall back to Vision coordinate clicking if UIA fails on Windows (defaults to true).'),
    }),
  }
);

export const desktopTypeTextTool = tool(
  async ({ text, windowTitle, inputName, pressEnter }) => {
    const shouldPressEnter = pressEnter ?? false;

    if (isMac()) {
      try {
        if (windowTitle && inputName) {
          const macSetResult = await macSetElementText(windowTitle, inputName, text);
          if (macSetResult.success) {
            if (shouldPressEnter) {
              await focusWindowMac(windowTitle);
              await macTypeText('', true);
            }
            return JSON.stringify({
              success: true,
              tier: 'applescript',
              windowTitle,
              inputName,
              pressedEnter: shouldPressEnter,
            });
          }
        }

        if (windowTitle) {
          const focused = await focusWindowMac(windowTitle);
          if (!focused) {
            return JSON.stringify({
              success: false,
              tier: 'input',
              error: `Could not focus window "${windowTitle}" before typing.`,
            });
          }
        }

        await macTypeText(text, shouldPressEnter);
        return JSON.stringify({
          success: true,
          tier: 'input',
          windowTitle,
          pressedEnter: shouldPressEnter,
        });
      } catch (error) {
        return JSON.stringify({
          success: false,
          tier: 'input',
          windowTitle,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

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
      'Types text into a desktop application on Windows or macOS. Sets element value directly if windowTitle and inputName are provided and supported, otherwise focuses windowTitle (if given) and injects keystrokes.',
    schema: z.object({
      text: z.string().describe('The text to enter into the target input or focused window.'),
      windowTitle: z
        .string()
        .optional()
        .describe('Optional window title or app name to target or focus before typing (e.g., "Notepad", "Notes").'),
      inputName: z
        .string()
        .optional()
        .describe('Optional input field name for direct UI element value setting (requires windowTitle).'),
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

    if (isMac()) {
      try {
        if (windowTitle) {
          const focused = await focusWindowMac(windowTitle);
          if (!focused) {
            return JSON.stringify({
              success: false,
              keys,
              error: `Could not focus window "${windowTitle}" before sending hotkey.`,
            });
          }
        }

        await macPressHotkey(keys);
        return JSON.stringify({
          success: true,
          keys,
          windowTitle,
        });
      } catch (error) {
        return JSON.stringify({
          success: false,
          keys,
          windowTitle,
          error: error instanceof Error ? error.message : String(error),
        });
      }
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
      'Sends a keyboard shortcut or special key (e.g., "CTRL+S", "CMD+S", "CMD+L", "CMD+SPACE", "ALT+F4", "TAB", "ENTER", "ESC") to the active or specified window. Destructive shortcuts like ALT+F4 require confirm=true.',
    schema: z.object({
      keys: z
        .string()
        .describe('Hotkey combination or key name (e.g., "CTRL+S", "CMD+S", "CMD+L", "ALT+F4", "ENTER", "ESC").'),
      windowTitle: z
        .string()
        .optional()
        .describe('Optional window title or app name to focus before sending the hotkey.'),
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
