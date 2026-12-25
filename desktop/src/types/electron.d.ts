export type WakeWordStatus =
  | "listening"
  | "capturing"
  | "starting"
  | "paused"
  | "error"
  | "stopped";

export interface WakeWordDevice {
  index: number;
  name: string;
}

export interface WakeWordState {
  status: WakeWordStatus;
  enabled: boolean;
  keywordLabel: string;
  keywordSource: "custom-onnx" | "builtin";
  threshold: number;
  deviceIndex: number;
  deviceName: string;
  devices: WakeWordDevice[];
  error: string | null;
  lastDetectedAt: number | null;
}

export interface WakeWordTelemetry {
  rms: number;
  peakScore: number;
}

export interface WakeWordDetectionEvent {
  keyword: string;
  score?: number;
  keywordIndex?: number;
  timestamp: number;
}

export interface VoiceCommandAudioPayload {
  audioBase64: string;
  mimeType: string;
  durationMs: number;
}

export interface WakeWordConfigPatch {
  threshold?: number;
  deviceIndex?: number;
  builtinModel?: string;
  enabled?: boolean;
}

export interface ZyperDesktopBridge {
  getWakeWordState: () => Promise<WakeWordState>;
  toggleWakeWord: (enabled?: boolean) => Promise<WakeWordState>;
  updateWakeWordConfig: (
    config: WakeWordConfigPatch,
  ) => Promise<WakeWordState>;
  triggerCapture: () => Promise<void>;
  startFollowUpCapture: () => Promise<void>;
  cancelCapture: () => Promise<void>;
  showWindow: () => Promise<void>;
  onWakeWordState: (callback: (state: WakeWordState) => void) => () => void;
  onWakeWordTelemetry: (
    callback: (telemetry: WakeWordTelemetry) => void,
  ) => () => void;
  onWakeWordDetected: (
    callback: (event: WakeWordDetectionEvent) => void,
  ) => () => void;
  onVoiceCapturing: (callback: () => void) => () => void;
  onVoiceCommandAudio: (
    callback: (payload: VoiceCommandAudioPayload) => void,
  ) => () => void;
  onVoiceCommandTimeout: (
    callback: (payload: { reason: string }) => void,
  ) => () => void;
}

declare global {
  interface Window {
    zyperDesktop?: ZyperDesktopBridge;
  }
}
