import fs from "node:fs";
import { Menu, Tray, app, nativeImage } from "electron";

const STATUS_DOT_COLORS = {
  listening: [20, 184, 166, 255], // teal-500
  capturing: [56, 189, 248, 255], // sky-400
  starting: [245, 158, 11, 255], // amber-500
  paused: [148, 163, 184, 255], // slate-400
  error: [239, 68, 68, 255], // red-500
  stopped: [148, 163, 184, 255],
};

function loadBaseBitmap(iconPath, size) {
  if (iconPath && fs.existsSync(iconPath)) {
    const base = nativeImage.createFromPath(iconPath);
    if (!base.isEmpty()) {
      const resized = base.resize({ width: size, height: size, quality: "best" });
      const bitmap = resized.toBitmap();
      if (bitmap.length === size * size * 4) {
        return Buffer.from(bitmap);
      }
    }
  }
  return null;
}

function createTrayIcon(status, iconPath) {
  const size = 32;
  const dot = STATUS_DOT_COLORS[status] ?? STATUS_DOT_COLORS.paused;
  const baseBuffer = loadBaseBitmap(iconPath, size);
  const buffer = baseBuffer ?? Buffer.alloc(size * size * 4);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;

      const dotDx = x - 25;
      const dotDy = y - 25;
      const dotDist = Math.sqrt(dotDx * dotDx + dotDy * dotDy);
      if (dotDist <= 5.2) {
        if (dotDist > 3.7) {
          buffer[idx] = 15;
          buffer[idx + 1] = 23;
          buffer[idx + 2] = 42;
          buffer[idx + 3] = 255;
        } else {
          // Electron createFromBitmap expects BGRA on Windows.
          buffer[idx] = dot[2];
          buffer[idx + 1] = dot[1];
          buffer[idx + 2] = dot[0];
          buffer[idx + 3] = dot[3];
        }
        continue;
      }

      if (baseBuffer) continue;

      const dx = x - 15.5;
      const dy = y - 15.5;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= 13.5) {
        const isRing = dist >= 10.5;
        const isZBarTop = y >= 9 && y <= 11 && x >= 10 && x <= 21;
        const isZBarBot = y >= 20 && y <= 22 && x >= 10 && x <= 21;
        const isZDiag =
          x >= 10 &&
          x <= 21 &&
          y >= 11 &&
          y <= 20 &&
          Math.abs(x + y - 31) <= 1.3;

        if (isRing || isZBarTop || isZBarBot || isZDiag) {
          buffer[idx] = 191;
          buffer[idx + 1] = 212;
          buffer[idx + 2] = 45;
          buffer[idx + 3] = 255;
        } else {
          buffer[idx] = 42;
          buffer[idx + 1] = 23;
          buffer[idx + 2] = 15;
          buffer[idx + 3] = 255;
        }
      }
    }
  }

  return nativeImage.createFromBitmap(buffer, { width: size, height: size });
}

function formatStatusLabel(state) {
  switch (state.status) {
    case "listening":
      return `Listening ("${state.keywordLabel}")`;
    case "capturing":
      return "Listening for command…";
    case "starting":
      return "Starting openWakeWord…";
    case "paused":
      return "Wake word paused";
    case "error":
      return "Microphone / sidecar error";
    default:
      return "Stopped";
  }
}

export function createTrayManager({
  iconPath,
  onToggleWindow,
  onToggleWakeWord,
  onQuit,
}) {
  const tray = new Tray(createTrayIcon("paused", iconPath));
  tray.setToolTip("Zyper Desktop Agent");
  tray.on("click", onToggleWindow);

  function update(wakeState) {
    tray.setImage(createTrayIcon(wakeState.status, iconPath));
    const statusLabel = formatStatusLabel(wakeState);
    tray.setToolTip(`Zyper — ${statusLabel}`);

    const loginSettings = app.getLoginItemSettings();
    const menu = Menu.buildFromTemplate([
      { label: `Zyper • ${statusLabel}`, enabled: false },
      { type: "separator" },
      { label: "Show / Hide Zyper", click: onToggleWindow },
      {
        label:
          wakeState.status === "listening" ||
          wakeState.status === "capturing" ||
          wakeState.status === "starting"
            ? "Pause Wake Word"
            : "Resume Wake Word",
        click: () => onToggleWakeWord(),
      },
      {
        label: "Start on Windows Login",
        type: "checkbox",
        checked: Boolean(loginSettings.openAtLogin),
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked });
        },
      },
      { type: "separator" },
      { label: "Quit Zyper", click: onQuit },
    ]);

    tray.setContextMenu(menu);
  }

  return {
    tray,
    update,
    destroy: () => tray.destroy(),
  };
}
