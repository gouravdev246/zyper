import path from "node:path";
import { app, BrowserWindow, globalShortcut, ipcMain } from "electron";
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

function createMainWindow() {
  const win = new BrowserWindow({
    width: 1120,
    height: 760,
    minWidth: 720,
    minHeight: 520,
    show: false,
    webPreferences: {
      preload: path.join(APP_ROOT, "src", "main", "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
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
    backendService = new BackendService(APP_ROOT);
    await backendService.start();

    mainWindow = createMainWindow();
    wakeWordService = new WakeWordService(APP_ROOT);

    trayManager = createTrayManager({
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
