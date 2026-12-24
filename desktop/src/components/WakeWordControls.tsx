import { Mic, MicOff, Settings2, Volume2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type {
  WakeWordConfigPatch,
  WakeWordDetectionEvent,
  WakeWordState,
  WakeWordTelemetry,
} from "../types/electron";

interface WakeWordControlsProps {
  state: WakeWordState | null;
  telemetry: WakeWordTelemetry | null;
  lastDetection: WakeWordDetectionEvent | null;
  onToggle: (enabled?: boolean) => Promise<void>;
  onUpdateConfig: (patch: WakeWordConfigPatch) => Promise<void>;
}

const BUILTIN_MODELS = [
  { value: "none", label: "Hyy Zypee (Local SAPI)" },
  { value: "hey_jarvis", label: "Hey Jarvis" },
  { value: "alexa", label: "Alexa" },
  { value: "hey_mycroft", label: "Hey Mycroft" },
  { value: "hey_rhasspy", label: "Hey Rhasspy" },
];

const STATUS_DOT_CLASS: Record<WakeWordState["status"], string> = {
  listening: "bg-teal-500 animate-pulse",
  capturing: "bg-sky-400 animate-ping",
  starting: "bg-amber-500 animate-pulse",
  paused: "bg-muted-foreground/60",
  error: "bg-destructive",
  stopped: "bg-muted-foreground/60",
};

export function WakeWordControls({
  state,
  telemetry,
  lastDetection,
  onToggle,
  onUpdateConfig,
}: WakeWordControlsProps) {
  const [open, setOpen] = useState(false);
  const [threshold, setThreshold] = useState<string>("");
  const [deviceIndex, setDeviceIndex] = useState<string>("");
  const [builtinModel, setBuiltinModel] = useState<string>("");
  const [saving, setSaving] = useState(false);

  if (!state) return null;

  const isListening = state.status === "listening" || state.status === "capturing";
  const effectiveThreshold =
    threshold !== "" ? threshold : String(state.threshold);
  const effectiveDevice =
    deviceIndex !== "" ? deviceIndex : String(state.deviceIndex);
  const firstPart = state.keywordLabel.split("/")[0].trim().toLowerCase();
  const defaultBuiltin =
    firstPart === "hyy zypee"
      ? "none"
      : (BUILTIN_MODELS.find((m) => m.label.toLowerCase() === firstPart)
          ?.value ?? "none");
  const effectiveBuiltin = builtinModel !== "" ? builtinModel : defaultBuiltin;

  const micLevelPct = telemetry
    ? Math.min(100, Math.round((telemetry.rms / 2500) * 100))
    : 0;

  const pillLabel =
    state.status === "capturing"
      ? "Listening for command…"
      : lastDetection !== null
        ? `Heard "${lastDetection.keyword}"`
        : state.status === "listening"
          ? `Listening: "${state.keywordLabel}"`
          : state.status === "error"
            ? "Wake Word Error"
            : state.status === "starting"
              ? "Starting openWakeWord…"
              : "Wake Word Paused";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const patch: WakeWordConfigPatch = {
        threshold: Number(effectiveThreshold),
        deviceIndex: Number(effectiveDevice),
      };
      if (state.keywordSource === "builtin" && effectiveBuiltin) {
        patch.builtinModel = effectiveBuiltin;
      }
      await onUpdateConfig(patch);
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="relative flex items-center gap-1">
      <button
        className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        onClick={() => void onToggle()}
        title={
          state.error ??
          `${state.deviceName} (${state.keywordSource === "custom-onnx" ? "Custom .onnx" : "openWakeWord + Windows SAPI"})`
        }
        type="button"
      >
        <span
          className={`size-2 rounded-full ${
            lastDetection ? "bg-teal-400" : STATUS_DOT_CLASS[state.status]
          }`}
        />
        {isListening ? (
          <Mic
            className={`size-3.5 ${
              state.status === "capturing"
                ? "text-sky-400"
                : "text-teal-600 dark:text-[#4ea899]"
            }`}
          />
        ) : (
          <MicOff className="size-3.5" />
        )}
        <span className="max-w-52 truncate">{pillLabel}</span>
      </button>

      <Button
        aria-label="Wake word settings"
        onClick={() => setOpen((prev) => !prev)}
        size="icon-sm"
        type="button"
        variant={open ? "secondary" : "ghost"}
      >
        <Settings2 className="size-4" />
      </Button>

      {open && (
        <form
          className="absolute top-10 right-0 z-50 w-80 space-y-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-lg"
          onSubmit={handleSave}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Volume2 className="size-4 text-teal-600 dark:text-[#4ea899]" />
              <span className="text-xs font-semibold">
                Always-On Voice Wake
              </span>
            </div>
            <Switch
              checked={state.enabled}
              onCheckedChange={(checked) => void onToggle(checked)}
            />
          </div>

          <div className="space-y-1.5 rounded-lg border border-border/70 bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
            <div>
              Wake Phrases:{" "}
              <span className="font-medium text-foreground">
                {state.keywordLabel}
              </span>
            </div>
            <div>
              Mic:{" "}
              <span className="font-medium text-foreground">
                {state.deviceName}
              </span>
            </div>
            {isListening && (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between">
                  <span>Mic input level</span>
                  <span>
                    RMS {Math.round(telemetry?.rms ?? 0)} • score{" "}
                    {(telemetry?.peakScore ?? 0).toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-teal-500 transition-all duration-150"
                    style={{ width: `${micLevelPct}%` }}
                  />
                </div>
              </div>
            )}
            {state.error && (
              <p className="mt-1 text-destructive">{state.error}</p>
            )}
          </div>

          {state.keywordSource === "builtin" ? (
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="oww-model">
                Pretrained Wake Word
              </Label>
              <select
                className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
                id="oww-model"
                onChange={(e) => setBuiltinModel(e.target.value)}
                value={effectiveBuiltin}
              >
                {BUILTIN_MODELS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="oww-mic-device">
              Microphone
            </Label>
            <select
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
              id="oww-mic-device"
              onChange={(e) => setDeviceIndex(e.target.value)}
              value={effectiveDevice}
            >
              <option value="-1">System Default Microphone</option>
              {state.devices.map((dev) => (
                <option key={dev.index} value={String(dev.index)}>
                  {dev.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label className="text-xs" htmlFor="oww-threshold">
                Detection Threshold
              </Label>
              <span className="text-[11px] text-muted-foreground">
                {effectiveThreshold}
              </span>
            </div>
            <input
              className="w-full accent-teal-600"
              id="oww-threshold"
              max="0.95"
              min="0.05"
              onChange={(e) => setThreshold(e.target.value)}
              step="0.05"
              type="range"
              value={effectiveThreshold}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              onClick={() => setOpen(false)}
              size="sm"
              type="button"
              variant="ghost"
            >
              Close
            </Button>
            <Button disabled={saving} size="sm" type="submit">
              {saving ? "Saving…" : "Apply"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
