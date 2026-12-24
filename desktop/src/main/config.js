import fs from "node:fs";
import path from "node:path";
import { app } from "electron";

const DEFAULT_THRESHOLD = 0.25;
const DEFAULT_BUILTIN_MODEL = "none";

export function getResourcesRoot(appRoot) {
  return app.isPackaged ? process.resourcesPath : appRoot;
}

function tryLoadEnvFile(envPath) {
  if (!fs.existsSync(envPath) || typeof process.loadEnvFile !== "function") {
    return;
  }
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore malformed .env entries so startup remains resilient.
  }
}

export function loadAppEnv(appRoot) {
  if (app.isPackaged) {
    tryLoadEnvFile(path.join(app.getPath("userData"), ".env"));
    return;
  }
  tryLoadEnvFile(path.join(appRoot, ".env"));
  tryLoadEnvFile(path.resolve(appRoot, "..", "backend", ".env"));
}

function getConfigPath() {
  return path.join(app.getPath("userData"), "zyper-wakeword.json");
}

export function readStoredConfig() {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) return {};
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function writeStoredConfig(patch) {
  const current = readStoredConfig();
  const next = { ...current, ...patch };
  fs.mkdirSync(path.dirname(getConfigPath()), { recursive: true });
  fs.writeFileSync(getConfigPath(), JSON.stringify(next, null, 2), "utf8");
  return next;
}

export function findBundledOnnxFile(appRoot) {
  const wakewordDir = path.join(
    getResourcesRoot(appRoot),
    "resources",
    "wakeword",
  );
  if (!fs.existsSync(wakewordDir)) return null;
  const entries = fs.readdirSync(wakewordDir, { withFileTypes: true });
  const onnx = entries.find(
    (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".onnx"),
  );
  return onnx ? path.join(wakewordDir, onnx.name) : null;
}

export function resolveSidecarCommand(appRoot) {
  const resourcesRoot = getResourcesRoot(appRoot);
  const bundledExe = path.join(
    resourcesRoot,
    "wakeword-sidecar",
    "bin",
    "zyper-listener.exe",
  );
  if (app.isPackaged || fs.existsSync(bundledExe)) {
    return {
      command: bundledExe,
      baseArgs: [],
      isBinary: true,
      exists: fs.existsSync(bundledExe),
    };
  }

  const scriptPath = path.join(resourcesRoot, "wakeword-sidecar", "listener.py");
  const configured = (process.env.OPENWAKEWORD_PYTHON_PATH ?? "").trim();
  if (configured) {
    return {
      command: configured,
      baseArgs: [scriptPath],
      isBinary: false,
      exists: fs.existsSync(scriptPath),
    };
  }

  const venvWin = path.join(
    resourcesRoot,
    "wakeword-sidecar",
    ".venv",
    "Scripts",
    "python.exe",
  );
  if (fs.existsSync(venvWin)) {
    return {
      command: venvWin,
      baseArgs: [scriptPath],
      isBinary: false,
      exists: fs.existsSync(scriptPath),
    };
  }

  const venvPosix = path.join(
    resourcesRoot,
    "wakeword-sidecar",
    ".venv",
    "bin",
    "python",
  );
  if (fs.existsSync(venvPosix)) {
    return {
      command: venvPosix,
      baseArgs: [scriptPath],
      isBinary: false,
      exists: fs.existsSync(scriptPath),
    };
  }

  return {
    command: "python",
    baseArgs: [scriptPath],
    isBinary: false,
    exists: fs.existsSync(scriptPath),
  };
}

export function resolveWakeWordConfig(appRoot) {
  const stored = readStoredConfig();
  const resourcesRoot = getResourcesRoot(appRoot);

  const rawThreshold = Number(
    stored.threshold ?? process.env.OPENWAKEWORD_THRESHOLD ?? DEFAULT_THRESHOLD,
  );
  const threshold = Number.isFinite(rawThreshold)
    ? Math.min(0.95, Math.max(0.05, rawThreshold))
    : DEFAULT_THRESHOLD;

  const rawDeviceIndex = Number(
    stored.deviceIndex ?? process.env.MIC_DEVICE_INDEX ?? -1,
  );
  const deviceIndex = Number.isInteger(rawDeviceIndex) ? rawDeviceIndex : -1;

  const configuredPath = (
    stored.modelPath ??
    process.env.OPENWAKEWORD_MODEL_PATH ??
    ""
  ).trim();
  const resolvedConfiguredPath = configuredPath
    ? path.isAbsolute(configuredPath)
      ? configuredPath
      : path.resolve(resourcesRoot, configuredPath)
    : null;

  const customModelPath =
    resolvedConfiguredPath && fs.existsSync(resolvedConfiguredPath)
      ? resolvedConfiguredPath
      : findBundledOnnxFile(appRoot);

  const builtinModel = (
    stored.builtinModel ??
    process.env.OPENWAKEWORD_BUILTIN_MODEL ??
    DEFAULT_BUILTIN_MODEL
  )
    .trim()
    .toLowerCase();

  const enabled = stored.enabled !== undefined ? Boolean(stored.enabled) : true;

  return {
    threshold,
    deviceIndex,
    customModelPath,
    builtinModel,
    enabled,
    sidecarCommand: resolveSidecarCommand(appRoot),
    sapiScriptPath: path.join(resourcesRoot, "wakeword-sidecar", "zyper_sapi.ps1"),
  };
}
