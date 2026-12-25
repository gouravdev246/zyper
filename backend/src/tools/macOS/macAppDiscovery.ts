import { access, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export interface MacAppInfo {
  name: string;
  path: string;
}

const APP_SEARCH_DIRS = (): string[] => [
  '/Applications',
  '/System/Applications',
  path.join(os.homedir(), 'Applications'),
];

let cachedMacApps: MacAppInfo[] | null = null;
let inflightScan: Promise<MacAppInfo[]> | null = null;

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function scanDirectoryForApps(
  dirPath: string,
  depth: number,
  maxDepth: number,
  results: MacAppInfo[],
  seenPaths: Set<string>,
): Promise<void> {
  if (!(await pathExists(dirPath))) {
    return;
  }

  let entries;
  try {
    entries = await readdir(dirPath, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isDirectory() && !entry.isSymbolicLink()) {
      continue;
    }

    const fullPath = path.join(dirPath, entry.name);

    if (entry.name.endsWith('.app')) {
      if (!seenPaths.has(fullPath)) {
        seenPaths.add(fullPath);
        results.push({
          name: entry.name.slice(0, -4),
          path: fullPath,
        });
      }
      // Do not descend inside a .app bundle
      continue;
    }

    // Scan 1 level deep inside subfolders such as /Applications/Utilities
    if (depth < maxDepth && !entry.name.startsWith('.')) {
      await scanDirectoryForApps(fullPath, depth + 1, maxDepth, results, seenPaths);
    }
  }
}

async function scanInstalledAppsMac(): Promise<MacAppInfo[]> {
  const results: MacAppInfo[] = [];
  const seenPaths = new Set<string>();

  await Promise.all(
    APP_SEARCH_DIRS().map((dir) =>
      scanDirectoryForApps(dir, 0, 1, results, seenPaths)
    )
  );

  results.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  return results;
}

/**
 * Refreshes the in-memory cache of installed macOS `.app` bundles.
 */
export async function refreshMacAppCache(): Promise<MacAppInfo[]> {
  if (process.platform !== 'darwin') {
    cachedMacApps = [];
    return [];
  }

  if (!inflightScan) {
    inflightScan = scanInstalledAppsMac().finally(() => {
      inflightScan = null;
    });
  }

  const apps = await inflightScan;
  cachedMacApps = apps;
  return apps;
}

/**
 * Returns installed macOS applications from `/Applications`, `/System/Applications`,
 * and `~/Applications` (including 1-level subfolders like Utilities), using an
 * in-memory cache so repeated lookups return in <10ms.
 */
export async function getInstalledAppsMac(): Promise<MacAppInfo[]> {
  if (process.platform !== 'darwin') {
    return [];
  }

  if (cachedMacApps !== null) {
    return cachedMacApps;
  }

  return refreshMacAppCache();
}
