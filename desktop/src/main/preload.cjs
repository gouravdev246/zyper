const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld("zyperDesktop", {
  getWakeWordState: () => ipcRenderer.invoke("wakeword:get-state"),
  toggleWakeWord: (enabled) => ipcRenderer.invoke("wakeword:toggle", enabled),
  updateWakeWordConfig: (config) =>
    ipcRenderer.invoke("wakeword:update-config", config),
  triggerCapture: () => ipcRenderer.invoke("wakeword:trigger-capture"),
  startFollowUpCapture: () => ipcRenderer.invoke("wakeword:start-followup"),
  cancelCapture: () => ipcRenderer.invoke("wakeword:cancel-capture"),
  showWindow: () => ipcRenderer.invoke("window:show"),
  onWakeWordState: (callback) => subscribe("wakeword:state", callback),
  onWakeWordTelemetry: (callback) => subscribe("wakeword:telemetry", callback),
  onWakeWordDetected: (callback) => subscribe("wakeword:detected", callback),
  onVoiceCapturing: (callback) => subscribe("wakeword:capturing", callback),
  onVoiceCommandAudio: (callback) =>
    subscribe("wakeword:command-audio", callback),
  onVoiceCommandTimeout: (callback) =>
    subscribe("wakeword:command-timeout", callback),
});
