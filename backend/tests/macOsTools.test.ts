import test from 'node:test';
import assert from 'node:assert/strict';
import { convertToOpenAITool } from '@langchain/core/utils/function_calling';
import { desktopTools } from '../src/tools/desktopTools.ts';
import {
  getInstalledAppsMac,
  refreshMacAppCache,
} from '../src/tools/macOS/macAppDiscovery.ts';
import {
  PROTECTED_APPS_MAC,
  closeAppMac,
  currentRunningAppsMac,
  escapeAppleScriptString,
  openAppMac,
} from '../src/tools/macOS/macOsController.ts';
import {
  focusWindowMac,
  macClickElement,
  macPressHotkey,
  macSetElementText,
  macTypeText,
} from '../src/tools/macOS/macDesktopEngine.ts';

test('desktopTools exports all 4 tools with valid OpenAI/LangChain schemas', () => {
  const expectedNames = [
    'desktop_focus_window',
    'desktop_click_element',
    'desktop_type_text',
    'desktop_press_hotkey',
  ];

  assert.equal(desktopTools.length, expectedNames.length);
  assert.deepEqual(
    desktopTools.map((t) => t.name),
    expectedNames
  );

  for (const t of desktopTools) {
    assert.ok(t.description.trim().length > 0, `${t.name} must have a description`);
    const openAITool = convertToOpenAITool(t);
    assert.equal(openAITool.type, 'function');
    assert.equal(openAITool.function.name, t.name);
  }
});

test('escapeAppleScriptString escapes backslashes, quotes, and control characters', () => {
  const raw = 'He said "Hello\\World"\nNext\tLine\r';
  const escaped = escapeAppleScriptString(raw);
  assert.equal(escaped, 'He said \\"Hello\\\\World\\"\\nNext\\tLine\\r');
});

test('PROTECTED_APPS_MAC includes critical macOS system processes', () => {
  for (const name of ['finder', 'system settings', 'windowserver', 'dock']) {
    assert.equal(PROTECTED_APPS_MAC.has(name), true);
  }
});

test('macOS functions safely guard non-darwin platforms', async () => {
  if (process.platform === 'darwin') {
    return;
  }

  assert.deepEqual(await getInstalledAppsMac(), []);
  assert.deepEqual(await refreshMacAppCache(), []);
  assert.deepEqual(await currentRunningAppsMac(), []);

  const openRes = await openAppMac('Safari');
  assert.equal(openRes.success, false);

  const closeRes = await closeAppMac('Safari');
  assert.equal(closeRes.success, false);

  assert.equal(await focusWindowMac('Safari'), false);

  const clickRes = await macClickElement('Safari', 'Reload');
  assert.equal(clickRes.success, false);

  const setTextRes = await macSetElementText('Notes', 'Search', 'hello');
  assert.equal(setTextRes.success, false);

  await assert.rejects(() => macTypeText('hello'), /only supported on macOS/i);
  await assert.rejects(() => macPressHotkey('CMD+S'), /only supported on macOS/i);
});
