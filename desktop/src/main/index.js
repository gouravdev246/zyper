import fs from "node:fs";
import path from "node:path";
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  shell,
  systemPreferences,
} from "electron";
import { BackendService } from "./backend.js";
import { loadAppEnv } from "./config.js";
import { createTrayManager } from "./tray.js";
import { WakeWordService } from "./wakeword.js";

const APP_ROOT = app.getAppPath();
loadAppEnv(APP_ROOT);

// Allow wake sound playback immediately even before user interacts with the window.
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");

const hasSingleInstanceLock = app.requestSingleInstanceLock();
if (!hasSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;
let trayManager = null;
let wakeWordService = null;
let backendService = null;
let isQuitting = false;

function showAndFocusWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  if (!mainWindow.isVisible()) mainWindow.show();
  mainWindow.focus();
}

function toggleWindowVisibility() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide();
  } else {
    showAndFocusWindow();
  }
}

function resolveAppIconPath() {
  const candidates = [
    path.join(APP_ROOT, "dist-react", "logo.png"),
    path.join(APP_ROOT, "public", "logo.png"),
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function createMainWindow() {
  const iconPath = resolveAppIconPath();
  const windowIcon = iconPath ? nativeImage.createFromPath(iconPath) : undefined;

  const win = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 720,
    minHeight: 520,
    show: false,
    autoHideMenuBar: true,
    ...(windowIcon && !windowIcon.isEmpty() ? { icon: windowIcon } : {}),
    webPreferences: {
      preload: path.join(APP_ROOT, "src", "main", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  win.setMenuBarVisibility(false);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  win.once("ready-to-show", () => {
    win.show();
  });

  win.on("close", (event) => {
    if (!isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    win.loadURL(devUrl);
  } else if (process.argv.includes("--dev")) {
    win.loadURL("http://localhost:5173");
  } else {
    win.loadFile(path.join(APP_ROOT, "dist-react", "index.html"));
  }

  return win;
}

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function checkMacOsPermissions() {
  if (process.platform !== "darwin") {
    return;
  }

  const missingPermissions = [];

  try {
    const accessibilityTrusted =
      systemPreferences.isTrustedAccessibilityClient(true);
    if (!accessibilityTrusted) {
      missingPermissions.push(
        "Accessibility (System Settings > Privacy & Security > Accessibility) — required for UI automation, typing, and hotkeys.",
      );
    }

    const micStatus = systemPreferences.getMediaAccessStatus("microphone");
    if (micStatus !== "granted") {
      const micGranted = await systemPreferences.askForMediaAccess("microphone");
      if (!micGranted) {
        missingPermissions.push(
          "Microphone (System Settings > Privacy & Security > Microphone) — required for voice commands and wake-word capture.",
        );
      }
    }

    if (missingPermissions.length > 0) {
      await dialog.showMessageBox(
        mainWindow && !mainWindow.isDestroyed() ? mainWindow : undefined,
        {
          type: "warning",
          title: "Zyper Permissions Required",
          message:
            "Zyper needs additional macOS permissions for full desktop and voice functionality.",
          detail: missingPermissions.join("\n\n"),
          buttons: ["OK"],
        },
      );
    }
  } catch (error) {
    console.warn("[Permissions] macOS permission check failed:", error);
  }
}

function registerIpcHandlers() {
  ipcMain.handle("wakeword:get-state", () => wakeWordService.getState());
  ipcMain.handle("wakeword:toggle", (_event, enabled) =>
    wakeWordService.toggle(enabled),
  );
  ipcMain.handle("wakeword:update-config", (_event, config) =>
    wakeWordService.updateConfig(config),
  );
  ipcMain.handle("wakeword:trigger-capture", () =>
    wakeWordService.triggerCapture("Manual Mic"),
  );
  ipcMain.handle("wakeword:start-followup", () =>
    wakeWordService.startFollowUpCapture(),
  );
  ipcMain.handle("wakeword:cancel-capture", () =>
    wakeWordService.cancelCapture(),
  );
  ipcMain.handle("window:show", () => {
    showAndFocusWindow();
  });
}

if (hasSingleInstanceLock) {
  app.on("second-instance", () => {
    showAndFocusWindow();
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);

    backendService = new BackendService(APP_ROOT);
    await backendService.start();

    mainWindow = createMainWindow();
    await checkMacOsPermissions();
    wakeWordService = new WakeWordService(APP_ROOT);

    trayManager = createTrayManager({
      iconPath: resolveAppIconPath(),
      onToggleWindow: toggleWindowVisibility,
      onToggleWakeWord: () => wakeWordService.toggle(),
      onQuit: () => {
        isQuitting = true;
        app.quit();
      },
    });

    wakeWordService.on("state", (state) => {
      trayManager?.update(state);
      sendToRenderer("wakeword:state", state);
    });

    wakeWordService.on("telemetry", (telemetry) => {
      sendToRenderer("wakeword:telemetry", telemetry);
    });

    wakeWordService.on("detected", (event) => {
      showAndFocusWindow();
      sendToRenderer("wakeword:detected", event);
    });

    wakeWordService.on("capturing", () => {
      sendToRenderer("wakeword:capturing");
    });

    wakeWordService.on("command_audio", (payload) => {
      sendToRenderer("wakeword:command-audio", payload);
    });

    wakeWordService.on("command_timeout", (payload) => {
      sendToRenderer("wakeword:command-timeout", payload);
    });

    registerIpcHandlers();
    globalShortcut.register("CommandOrControl+Shift+Z", () => {
      showAndFocusWindow();
      void wakeWordService.triggerCapture("Shortcut");
    });

    await wakeWordService.start();
    trayManager.update(wakeWordService.getState());
  });

  app.on("activate", () => {
    showAndFocusWindow();
  });

  app.on("before-quit", async () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    if (wakeWordService) {
      await wakeWordService.stop();
    }
    if (backendService) {
      await backendService.stop();
    }
    trayManager?.destroy();
  });
}
