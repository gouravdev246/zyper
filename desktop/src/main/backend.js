import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

const BACKEND_PORT = Number(process.env.PORT) || 5001;
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;

async function isBackendReachable() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`${BACKEND_URL}/`, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForBackend(timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isBackendReachable()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return false;
}

function resolveBackendEntry(appRoot) {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "backend", "server.cjs");
  }
  return path.resolve(appRoot, "..", "backend", "dist", "server.cjs");
}

function resolveBackendDataDir(appRoot) {
  if (app.isPackaged) {
    return app.getPath("userData");
  }
  return path.resolve(appRoot, "..", "backend");
}

/**
 * Manages the bundled Express backend process when packaged (or when dev backend isn't running).
 */
export class BackendService {
  constructor(appRoot) {
    this.appRoot = appRoot;
    this.child = null;
    this.stopping = false;
  }

  async start() {
    if (await isBackendReachable()) {
      return true;
    }

    const entryPath = resolveBackendEntry(this.appRoot);
    if (!fs.existsSync(entryPath)) {
      console.warn(`[BackendService] Bundled backend not found at ${entryPath}`);
      return false;
    }

    this.stopping = false;
    const dataDir = resolveBackendDataDir(this.appRoot);

    const child = spawn(process.execPath, [entryPath], {
      cwd: path.dirname(entryPath),
      env: {
        ...process.env,
        ELECTRON_RUN_AS_NODE: "1",
        PORT: String(BACKEND_PORT),
        ZYPER_DATA_DIR: dataDir,
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;

    child.stdout?.on("data", (chunk) => {
      const msg = chunk.toString("utf8").trim();
      if (msg) console.log(`[Backend] ${msg}`);
    });

    child.stderr?.on("data", (chunk) => {
      const msg = chunk.toString("utf8").trim();
      if (msg) console.warn(`[Backend] ${msg}`);
    });

    child.on("exit", (code) => {
      if (this.child === child) {
        this.child = null;
      }
      if (!this.stopping && code !== 0) {
        console.warn(`[BackendService] Backend exited with code ${code}`);
      }
    });

    return waitForBackend();
  }

  async stop() {
    this.stopping = true;
    const child = this.child;
    this.child = null;
    if (!child) return;

    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const timer = setTimeout(() => {
        try {
          child.kill("SIGKILL");
        } catch {
          // Already exited.
        }
        done();
      }, 1500);

      child.once("exit", () => {
        clearTimeout(timer);
        done();
      });

      try {
        child.kill();
      } catch {
        clearTimeout(timer);
        done();
      }
    });
  }
}
