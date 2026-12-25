import { execFile, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { promisify } from "node:util";
import { resolveWakeWordConfig, writeStoredConfig } from "./config.js";

const execFileAsync = promisify(execFile);
const SHARED_COOLDOWN_MS = 1800;

function formatKeywordLabel(modelPath, builtinModel, isCustom) {
  if (!isCustom) {
    if (!builtinModel || builtinModel === "none" || builtinModel === "sapi") {
      return "Hyy Zypee";
    }
    const base = builtinModel
      .split("_")
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
    return process.platform === "win32" ? `${base} / Hyy Zypee` : base;
  }
  const stem = path.basename(modelPath, ".onnx");
  const clean = stem
    .replace(/_v\d+(\.\d+)?$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return clean
    ? clean
        .split(" ")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "Hyy Zypee";
}

function stopChildProcess(child) {
  if (!child) return Promise.resolve();

  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const forceTimer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Already exited.
      }
      finish();
    }, 1500);

    child.once("exit", () => {
      clearTimeout(forceTimer);
      finish();
    });

    try {
      if (child.stdin && !child.stdin.destroyed) {
        child.stdin.write("stop\n");
        child.stdin.end();
      } else {
        child.kill();
      }
    } catch {
      try {
        child.kill();
      } catch {
        clearTimeout(forceTimer);
        finish();
      }
    }
  });
}

/**
 * Always-on openWakeWord + Windows SAPI wake-word & command capture service.
 */
export class WakeWordService extends EventEmitter {
  constructor(appRoot) {
    super();
    this.appRoot = appRoot;
    this.child = null;
    this.sapiChild = null;
    this.stdoutReader = null;
    this.sapiReader = null;
    this.stopping = false;
    this.devices = [];
    this.lastTriggeredAt = 0;
    this.state = {
      status: "stopped",
      enabled: true,
      keywordLabel: "Hyy Zypee",
      keywordSource: "builtin",
      threshold: 0.25,
      deviceIndex: -1,
      deviceName: "System Default Microphone",
      devices: [],
      error: null,
      lastDetectedAt: null,
    };
  }

  getState() {
    return {
      ...this.state,
      devices: this.devices,
    };
  }

  setState(patch) {
    this.state = {
      ...this.state,
      ...patch,
      devices: this.devices,
    };
    this.emit("state", this.getState());
  }

  async refreshDevices(cfg) {
    if (!cfg.sidecarCommand.exists) return;
    try {
      const { stdout } = await execFileAsync(
        cfg.sidecarCommand.command,
        [...cfg.sidecarCommand.baseArgs, "--list-devices"],
        { windowsHide: true, timeout: 10000 },
      );
      const line = stdout.trim().split(/\r?\n/).find(Boolean);
      if (!line) return;
      const parsed = JSON.parse(line);
      if (parsed.type === "devices" && Array.isArray(parsed.devices)) {
        this.devices = parsed.devices;
      }
    } catch {
      // Device enumeration is best-effort when sidecar is idle.
    }
  }

  async start() {
    if (this.child) return;
    await this.stopResources();

    const cfg = resolveWakeWordConfig(this.appRoot);
    const isCustom = Boolean(cfg.customModelPath);
    const modelArg = isCustom ? cfg.customModelPath : cfg.builtinModel;
    const keywordLabel = formatKeywordLabel(
      modelArg,
      cfg.builtinModel,
      isCustom,
    );

    if (!cfg.sidecarCommand.exists) {
      this.setState({
        status: "error",
        enabled: cfg.enabled,
        keywordLabel,
        keywordSource: isCustom ? "custom-onnx" : "builtin",
        threshold: cfg.threshold,
        deviceIndex: cfg.deviceIndex,
        error: `Wake-word sidecar not found at ${cfg.sidecarCommand.command}`,
      });
      return;
    }

    if (!cfg.enabled) {
      await this.refreshDevices(cfg);
      const matchedDevice = this.devices.find(
        (d) => d.index === cfg.deviceIndex,
      );
      this.setState({
        status: "paused",
        enabled: false,
        keywordLabel,
        keywordSource: isCustom ? "custom-onnx" : "builtin",
        threshold: cfg.threshold,
        deviceIndex: cfg.deviceIndex,
        deviceName: matchedDevice?.name ?? "System Default Microphone",
        error: null,
      });
      return;
    }

    this.setState({
      status: "starting",
      enabled: true,
      keywordLabel,
      keywordSource: isCustom ? "custom-onnx" : "builtin",
      threshold: cfg.threshold,
      deviceIndex: cfg.deviceIndex,
      error: null,
    });

    const args = [
      ...cfg.sidecarCommand.baseArgs,
      "--model",
      modelArg,
      "--threshold",
      String(cfg.threshold),
      "--device-index",
      String(cfg.deviceIndex),
    ];

    this.stopping = false;
    let stderrTail = "";

    const child = spawn(cfg.sidecarCommand.command, args, {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    });
    this.child = child;

    const rl = readline.createInterface({ input: child.stdout });
    this.stdoutReader = rl;

    rl.on("line", (rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      try {
        const msg = JSON.parse(line);
        this.handleSidecarMessage(msg, keywordLabel);
      } catch {
        // Ignore non-JSON progress bars.
      }
    });

    child.stderr.on("data", (chunk) => {
      stderrTail = (stderrTail + chunk.toString("utf8")).slice(-1000);
    });

    child.on("error", (err) => {
      if (this.child !== child) return;
      this.child = null;
      this.stdoutReader?.close();
      this.stdoutReader = null;
      this.setState({
        status: "error",
        error: `Failed to start wake-word sidecar (${cfg.sidecarCommand.command}): ${err.message}`,
      });
    });

    child.on("exit", (code) => {
      if (this.child !== child) return;
      this.child = null;
      this.stdoutReader?.close();
      this.stdoutReader = null;

      if (this.stopping) return;
      if (this.state.status !== "error") {
        this.setState({
          status: "error",
          error:
            stderrTail.trim() ||
            `Wake-word sidecar exited unexpectedly (code ${code ?? "unknown"}).`,
        });
      }
    });

    if (process.platform === "win32" && fs.existsSync(cfg.sapiScriptPath)) {
      this.startSapiWatcher(cfg.sapiScriptPath);
    }
  }

  startSapiWatcher(sapiScriptPath) {
    const ps = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", sapiScriptPath],
      {
        stdio: ["pipe", "pipe", "pipe"],
        windowsHide: true,
      },
    );
    this.sapiChild = ps;

    const rl = readline.createInterface({ input: ps.stdout });
    this.sapiReader = rl;

    rl.on("line", (rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      try {
        const msg = JSON.parse(line);
        if (msg.type === "detected") {
          this.handleExternalWakeWord(msg);
        }
      } catch {
        // Ignore non-JSON lines.
      }
    });

    ps.on("exit", () => {
      if (this.sapiChild === ps) {
        this.sapiChild = null;
        this.sapiReader?.close();
        this.sapiReader = null;
      }
    });
  }

  handleExternalWakeWord(msg) {
    if (this.state.status === "capturing") return;
    const now = Date.now();
    if (now - this.lastTriggeredAt < SHARED_COOLDOWN_MS) return;
    this.lastTriggeredAt = now;

    this.setState({ lastDetectedAt: now });
    this.emit("detected", {
      keyword: msg.keyword ?? "Hyy Zypee",
      score: typeof msg.score === "number" ? msg.score : 1,
      timestamp: now,
    });

    this.sendSidecarCommand("capture");
  }

  handleSidecarMessage(msg, configuredLabel) {
    switch (msg.type) {
      case "status":
        this.setState({
          status: msg.status || "starting",
          error: null,
        });
        break;
      case "ready":
        if (Array.isArray(msg.devices)) {
          this.devices = msg.devices;
        }
        this.setState({
          status: "listening",
          enabled: true,
          keywordLabel: configuredLabel,
          keywordSource: msg.keywordSource ?? this.state.keywordSource,
          deviceIndex:
            typeof msg.deviceIndex === "number"
              ? msg.deviceIndex
              : this.state.deviceIndex,
          deviceName: msg.deviceName ?? this.state.deviceName,
          error: null,
        });
        break;
      case "telemetry":
        this.emit("telemetry", {
          rms: typeof msg.rms === "number" ? msg.rms : 0,
          peakScore: typeof msg.peakScore === "number" ? msg.peakScore : 0,
        });
        break;
      case "detected": {
        const now = Date.now();
        if (now - this.lastTriggeredAt < SHARED_COOLDOWN_MS) break;
        this.lastTriggeredAt = now;
        this.setState({ lastDetectedAt: now });
        this.emit("detected", {
          keyword: msg.keyword ?? configuredLabel,
          score: typeof msg.score === "number" ? msg.score : 1,
          timestamp: now,
        });
        break;
      }
      case "capturing":
        this.setState({ status: "capturing", error: null });
        this.emit("capturing");
        break;
      case "command_audio":
        this.setState({ status: "listening", error: null });
        this.consumeCommandWav(msg.wavPath, msg.durationMs);
        break;
      case "command_timeout":
        this.setState({ status: "listening", error: null });
        this.emit("command_timeout", { reason: msg.reason ?? "no_speech" });
        break;
      case "error":
        this.setState({
          status: "error",
          error: msg.message || "Unknown openWakeWord sidecar error.",
        });
        break;
      default:
        break;
    }
  }

  consumeCommandWav(wavPath, durationMs) {
    if (typeof wavPath !== "string" || !wavPath) return;
    try {
      const wavBuffer = fs.readFileSync(wavPath);
      const audioBase64 = wavBuffer.toString("base64");
      this.emit("command_audio", {
        audioBase64,
        mimeType: "audio/wav",
        durationMs: typeof durationMs === "number" ? durationMs : 0,
      });
    } catch (err) {
      this.emit("command_timeout", {
        reason: err instanceof Error ? err.message : "read_failed",
      });
    } finally {
      fs.unlink(wavPath, () => {});
    }
  }

  sendSidecarCommand(cmd) {
    if (this.child && this.child.stdin && !this.child.stdin.destroyed) {
      try {
        this.child.stdin.write(`${cmd}\n`);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  async triggerCapture(keyword = "Voice Command") {
    const now = Date.now();
    this.lastTriggeredAt = now;
    if (!this.child) {
      await this.start();
    }
    this.emit("detected", {
      keyword,
      score: 1,
      timestamp: now,
    });
    this.sendSidecarCommand("capture_immediate");
  }

  async startFollowUpCapture() {
    if (!this.child) {
      await this.start();
    }
    this.sendSidecarCommand("capture_immediate");
  }

  cancelCapture() {
    this.sendSidecarCommand("cancel");
  }

  async toggle(nextEnabled) {
    const cfg = resolveWakeWordConfig(this.appRoot);
    const targetEnabled =
      typeof nextEnabled === "boolean" ? nextEnabled : !cfg.enabled;
    writeStoredConfig({ enabled: targetEnabled });

    if (!targetEnabled) {
      await this.stopResources();
      this.setState({ status: "paused", enabled: false, error: null });
      return this.getState();
    }

    await this.start();
    return this.getState();
  }

  async updateConfig(patch) {
    const cleanPatch = {};
    if (typeof patch.threshold === "number" && Number.isFinite(patch.threshold)) {
      cleanPatch.threshold = Math.min(0.95, Math.max(0.05, patch.threshold));
    }
    if (typeof patch.deviceIndex === "number" && Number.isInteger(patch.deviceIndex)) {
      cleanPatch.deviceIndex = patch.deviceIndex;
    }
    if (typeof patch.modelPath === "string") {
      cleanPatch.modelPath = patch.modelPath.trim();
    }
    if (typeof patch.builtinModel === "string") {
      cleanPatch.builtinModel = patch.builtinModel.trim().toLowerCase();
    }
    if (typeof patch.enabled === "boolean") {
      cleanPatch.enabled = patch.enabled;
    }

    writeStoredConfig(cleanPatch);
    await this.stopResources();
    await this.start();
    return this.getState();
  }

  async stopResources() {
    this.stopping = true;
    const child = this.child;
    const sapiChild = this.sapiChild;
    this.child = null;
    this.sapiChild = null;

    if (this.stdoutReader) {
      this.stdoutReader.close();
      this.stdoutReader = null;
    }
    if (this.sapiReader) {
      this.sapiReader.close();
      this.sapiReader = null;
    }

    await Promise.all([
      stopChildProcess(child),
      stopChildProcess(sapiChild),
    ]);

    this.stopping = false;
  }

  async stop() {
    await this.stopResources();
    this.setState({ status: "stopped" });
  }
}
