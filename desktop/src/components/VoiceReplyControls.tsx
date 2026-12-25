import {
  ChevronDown,
  MessageSquare,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { ConversationMode, VoiceReplyMode } from "../lib/tts";

interface VoiceReplyControlsProps {
  voiceReplyMode: VoiceReplyMode;
  conversationMode: ConversationMode;
  ttsVoice: string;
  isSpeaking: boolean;
  onVoiceReplyModeChange: (mode: VoiceReplyMode) => void;
  onConversationModeChange: (mode: ConversationMode) => void;
  onTtsVoiceChange: (voice: string) => void;
  onStopSpeaking: () => void;
}

const TTS_VOICES = [
  { value: "en-US-AriaNeural", label: "Aria (US Natural)" },
  { value: "en-US-JennyNeural", label: "Jenny (US Warm)" },
  { value: "en-US-GuyNeural", label: "Guy (US Male)" },
  { value: "en-GB-SoniaNeural", label: "Sonia (UK)" },
  { value: "en-AU-NatashaNeural", label: "Natasha (AU)" },
  { value: "en-IN-NeerjaNeural", label: "Neerja (IN)" },
];

export function VoiceReplyControls({
  voiceReplyMode,
  conversationMode,
  ttsVoice,
  isSpeaking,
  onVoiceReplyModeChange,
  onConversationModeChange,
  onTtsVoiceChange,
  onStopSpeaking,
}: VoiceReplyControlsProps) {
  const [open, setOpen] = useState(false);

  const isMuted = voiceReplyMode === "muted";

  const pillLabel = isSpeaking
    ? "Speaking… (stop)"
    : isMuted
      ? "Voice Muted"
      : conversationMode === "continuous"
        ? "Voice Chat: Loop"
        : voiceReplyMode === "always"
          ? "Voice Reply: All"
          : "Voice Reply";

  const handlePrimaryClick = () => {
    if (isSpeaking) {
      onStopSpeaking();
      return;
    }
    onVoiceReplyModeChange(isMuted ? "voice-only" : "muted");
  };

  return (
    <div className="relative flex items-center gap-0.5">
      <button
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
          isSpeaking
            ? "border-sky-500/60 bg-sky-500/15 text-sky-400"
            : "border-border/70 bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
        onClick={handlePrimaryClick}
        title={
          isSpeaking
            ? "Click to stop Zypee speaking"
            : isMuted
              ? "Click to unmute Zypee voice replies"
              : "Click to mute Zypee voice replies"
        }
        type="button"
      >
        {isSpeaking ? (
          <Square className="size-3 fill-current" />
        ) : isMuted ? (
          <VolumeX className="size-3.5" />
        ) : (
          <Volume2 className="size-3.5 text-teal-600 dark:text-[#4ea899]" />
        )}
        <span className="hidden max-w-36 truncate sm:inline">{pillLabel}</span>
      </button>

      <Button
        aria-label="Interactive voice reply settings"
        onClick={() => setOpen((prev) => !prev)}
        size="icon-sm"
        type="button"
        variant={open ? "secondary" : "ghost"}
      >
        <ChevronDown className="size-3.5" />
      </Button>

      {open && (
        <div className="absolute top-10 right-0 z-50 w-76 space-y-3 rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-lg">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-4 text-teal-600 dark:text-[#4ea899]" />
            <span className="text-xs font-semibold">
              Interactive Voice Reply
            </span>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="zypee-reply-mode">
              When to Speak Back
            </Label>
            <select
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
              id="zypee-reply-mode"
              onChange={(e) =>
                onVoiceReplyModeChange(e.target.value as VoiceReplyMode)
              }
              value={voiceReplyMode}
            >
              <option value="voice-only">Voice commands automatically</option>
              <option value="always">All tasks (voice &amp; typed)</option>
              <option value="muted">Muted (text only)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="zypee-convo-mode">
              Follow-up Listening
            </Label>
            <select
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
              id="zypee-convo-mode"
              onChange={(e) =>
                onConversationModeChange(e.target.value as ConversationMode)
              }
              value={conversationMode}
            >
              <option value="smart">Smart (when Zypee asks a question)</option>
              <option value="continuous">
                Continuous loop (until &quot;stop&quot; or silence)
              </option>
              <option value="single">Single-turn (wait for wake word)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="zypee-tts-voice">
              Voice
            </Label>
            <select
              className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus:border-ring"
              id="zypee-tts-voice"
              onChange={(e) => onTtsVoiceChange(e.target.value)}
              value={ttsVoice}
            >
              {TTS_VOICES.map((voice) => (
                <option key={voice.value} value={voice.value}>
                  {voice.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              onClick={() => setOpen(false)}
              size="sm"
              type="button"
              variant="ghost"
            >
              Close
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
