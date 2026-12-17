import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { convertToOpenAITool } from '@langchain/core/utils/function_calling';
import {
  appTools,
  closeAppTool,
  closeMultipleAppsTool,
  currentRunningAppsTool,
  getInstalledAppsTool,
  launchAppTool,
  launchMultipleAppsTool,
  openWorkspaceTool,
} from '../src/tools/appTools.ts';

const execFileAsync = promisify(execFile);

function parseJsonResult<T>(raw: unknown): T {
  assert.equal(typeof raw, 'string', 'Tool output should be a JSON string');
  return JSON.parse(raw as string) as T;
}

async function isProcessRunning(imageName: string): Promise<boolean> {
  const { stdout } = await execFileAsync('tasklist.exe', [
    '/FI',
    `IMAGENAME eq ${imageName}`,
    '/NH',
  ]);
  return stdout.toLowerCase().includes(imageName.toLowerCase());
}

test('appTools exports all 7 tools with valid OpenAI/LangChain schemas', () => {
  const expectedNames = [
    'get_installed_apps',
    'launch_app',
    'close_app',
    'current_running_apps',
    'open_workspace',
    'launch_multiple_apps',
    'close_multiple_apps',
  ];

  assert.equal(appTools.length, expectedNames.length);
  assert.deepEqual(
    appTools.map((t) => t.name),
    expectedNames
  );

  for (const t of appTools) {
    assert.ok(t.description.trim().length > 0, `${t.name} must have a description`);
    const openAITool = convertToOpenAITool(t);
    assert.equal(openAITool.type, 'function');
    assert.equal(openAITool.function.name, t.name);
  }
});

test('getInstalledAppsTool returns installed Windows applications', async () => {
  const raw = await getInstalledAppsTool.invoke({});
  const result = parseJsonResult<Array<{ Name: string; AppID: string }> | { Name: string; AppID: string }>(raw);
  const apps = Array.isArray(result) ? result : [result];

  assert.ok(apps.length > 0, 'Expected at least one installed app');
  assert.equal(typeof apps[0].Name, 'string');
  assert.equal(typeof apps[0].AppID, 'string');
});

test('currentRunningAppsTool returns currently running windowed applications', async () => {
  const raw = await currentRunningAppsTool.invoke({});
  const result = parseJsonResult<
    Array<{ ProcessName: string; MainWindowTitle: string }> | { ProcessName: string; MainWindowTitle: string }
  >(raw);
  const apps = Array.isArray(result) ? result : [result];

  assert.ok(apps.length > 0, 'Expected at least one running app with a window');
  assert.equal(typeof apps[0].ProcessName, 'string');
  assert.equal(typeof apps[0].MainWindowTitle, 'string');
});

test('closeAppTool blocks protected processes and handles non-running processes safely', async () => {
  const protectedRes = parseJsonResult<{ success: boolean; message: string }>(
    await closeAppTool.invoke({ processName: 'explorer.exe' })
  );
  assert.equal(protectedRes.success, false);
  assert.match(protectedRes.message, /protected Windows system process/i);

  const missingRes = parseJsonResult<{ success: boolean; message: string }>(
    await closeAppTool.invoke({ processName: 'zyper_nonexistent_test_process_999' })
  );
  assert.equal(missingRes.success, false);
  assert.match(missingRes.message, /not currently running/i);

  const emptyRes = parseJsonResult<{ success: boolean; message: string }>(
    await closeAppTool.invoke({ processName: '' })
  );
  assert.equal(emptyRes.success, false);
  assert.match(emptyRes.message, /invalid process name/i);
});

test('launchAppTool launches an app, logs to AppOpen.json, and closeAppTool closes it', async () => {
  const appOpenPath = path.join(process.cwd(), 'AppOpen.json');
  const hadAppOpen = existsSync(appOpenPath);
  const prevAppOpen = hadAppOpen ? readFileSync(appOpenPath, 'utf-8') : null;

  try {
    const testExe = 'charmap.exe';
    const alreadyRunning = await isProcessRunning(testExe);
    assert.equal(alreadyRunning, false, `${testExe} should not be running before the test`);

    const launchRes = parseJsonResult<{
      success: boolean;
      method: string;
      message: string;
    }>(await launchAppTool.invoke({ target: testExe }));
    assert.equal(launchRes.success, true);
    assert.equal(launchRes.method, 'executable');
    assert.match(launchRes.message, /launched/i);

    // Wait briefly for Windows to register the spawned process
    let running = false;
    for (let i = 0; i < 15; i++) {
      running = await isProcessRunning(testExe);
      if (running) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(running, true, `Expected ${testExe} to be running after launchAppTool`);

    const closeRes = parseJsonResult<{ success: boolean; message: string }>(
      await closeAppTool.invoke({ processName: 'charmap', force: true })
    );
    assert.equal(closeRes.success, true);
    assert.match(closeRes.message, /successfully closed/i);

    // Verify AppOpen.json recorded the launch response
    assert.equal(existsSync(appOpenPath), true, 'AppOpen.json should be created/updated');
    const logEntries = JSON.parse(readFileSync(appOpenPath, 'utf-8')) as Array<{
      target: string;
      success: boolean;
    }>;
    assert.ok(logEntries.some((e) => e.target === testExe && e.success === true));

    // Verify Start Menu AppsFolder AppID launch (KnownFolder GUID format)
    const appId = '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\charmap.exe';
    const appIdRes = parseJsonResult<{
      success: boolean;
      method: string;
      resolvedTarget: string;
    }>(await launchAppTool.invoke({ target: appId }));
    assert.equal(appIdRes.success, true);
    assert.equal(appIdRes.method, 'appsFolder');
    assert.equal(appIdRes.resolvedTarget, appId);

    let runningFromAppId = false;
    for (let i = 0; i < 15; i++) {
      runningFromAppId = await isProcessRunning(testExe);
      if (runningFromAppId) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(runningFromAppId, true, 'Expected charmap.exe to launch via AppsFolder AppID');

    await closeAppTool.invoke({ processName: 'charmap', force: true });
  } finally {
    if (hadAppOpen && prevAppOpen !== null) {
      writeFileSync(appOpenPath, prevAppOpen, 'utf-8');
    } else if (existsSync(appOpenPath)) {
      rmSync(appOpenPath);
    }
  }
});

test('openWorkspaceTool handles missing workspace and launches a configured workspace', async () => {
  const unknownRes = parseJsonResult<{ success: boolean; message: string }>(
    await openWorkspaceTool.invoke({ workspaceQuery: '__nonexistent_workspace__' })
  );
  assert.equal(unknownRes.success, false);
  assert.match(unknownRes.message, /not found/i);

  const workspacesPath = path.join(process.cwd(), 'workspaces.json');
  const hadExistingFile = existsSync(workspacesPath);
  if (hadExistingFile) {
    // Do not overwrite a user-defined workspaces.json
    return;
  }

  const testConfig = {
    zyper_test: {
      name: 'Zyper Test Workspace',
      aliases: ['ztest'],
      actions: [
        {
          name: 'PowerShell No-Op',
          target: 'powershell.exe',
          args: ['-NoProfile', '-Command', 'exit 0'],
          delayAfterMs: 0,
        },
      ],
    },
  };

  const appOpenPath = path.join(process.cwd(), 'AppOpen.json');
  const hadAppOpen = existsSync(appOpenPath);
  const prevAppOpen = hadAppOpen ? readFileSync(appOpenPath, 'utf-8') : null;

  try {
    writeFileSync(workspacesPath, JSON.stringify(testConfig, null, 2), 'utf-8');

    const res = parseJsonResult<{
      success: boolean;
      workspace?: string;
      results?: Array<{ app: string; status: string; error?: string }>;
      message: string;
    }>(await openWorkspaceTool.invoke({ workspaceQuery: 'ztest' }));

    assert.equal(res.success, true);
    assert.equal(res.workspace, 'Zyper Test Workspace');
    assert.equal(res.results?.length, 1);
    assert.equal(res.results?.[0].status, 'launched');
  } finally {
    if (existsSync(workspacesPath)) {
      rmSync(workspacesPath);
    }
    if (hadAppOpen && prevAppOpen !== null) {
      writeFileSync(appOpenPath, prevAppOpen, 'utf-8');
    } else if (existsSync(appOpenPath)) {
      rmSync(appOpenPath);
    }
  }
});

test('launchMultipleAppsTool and closeMultipleAppsTool handle multiple apps cleanly', async () => {
  const appOpenPath = path.join(process.cwd(), 'AppOpen.json');
  const hadAppOpen = existsSync(appOpenPath);
  const prevAppOpen = hadAppOpen ? readFileSync(appOpenPath, 'utf-8') : null;

  try {
    const launchRes = parseJsonResult<{
      success: boolean;
      results: Array<{ target: string; success: boolean }>;
      message: string;
    }>(await launchMultipleAppsTool.invoke({ targetapps: ['charmap.exe'] }));

    assert.equal(launchRes.success, true);
    assert.equal(launchRes.results.length, 1);
    assert.equal(launchRes.results[0].success, true);

    let running = false;
    for (let i = 0; i < 15; i++) {
      running = await isProcessRunning('charmap.exe');
      if (running) break;
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.equal(running, true);

    const closeRes = parseJsonResult<{
      success: boolean;
      results: Array<{ target: string; success: boolean; message: string }>;
      message: string;
    }>(
      await closeMultipleAppsTool.invoke({
        targetapps: ['charmap.exe', 'explorer.exe'],
        force: true,
      })
    );

    assert.equal(closeRes.success, false);
    assert.equal(closeRes.results.length, 2);
    assert.equal(closeRes.results[0].success, true);
    assert.equal(closeRes.results[1].success, false);
    assert.match(closeRes.results[1].message, /protected Windows system process/i);
  } finally {
    if (hadAppOpen && prevAppOpen !== null) {
      writeFileSync(appOpenPath, prevAppOpen, 'utf-8');
    } else if (existsSync(appOpenPath)) {
      rmSync(appOpenPath);
    }
  }
});
