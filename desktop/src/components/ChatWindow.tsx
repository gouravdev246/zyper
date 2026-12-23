"use client";

import {
  IconAdjustmentsHorizontal,
  IconArrowUp,
  IconBrandFigma,
  IconCamera,
  IconCirclePlus,
  IconClipboard,
  IconFileUpload,
  IconHistory,
  IconLayoutDashboard,
  IconLink,
  IconLoader2,
  IconMicrophone,
  IconPaperclip,
  IconPlayerPlay,
  IconPlus,
  IconSparkles,
  IconTemplate,
  IconX,
} from "@tabler/icons-react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent, FormEvent, KeyboardEvent } from "react";
import {
  getApiErrorMessage,
  sendAgentChat,
  type AgentChatResponse,
} from "../api/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface AttachedFile {
  id: string;
  name: string;
  file: File;
  preview?: string;
}

const ACTIONS = [
  { id: "clone-screenshot", icon: IconCamera, label: "Clone a Screenshot" },
  { id: "import-figma", icon: IconBrandFigma, label: "Import from Figma" },
  { id: "upload-project", icon: IconFileUpload, label: "Upload a Project" },
  { id: "landing-page", icon: IconLayoutDashboard, label: "Landing Page" },
];

export interface ChatWindowProps {
  onSubmit?: (prompt: string, files: AttachedFile[], sessionId: string) => void;
  onResponse?: (response: AgentChatResponse, prompt: string) => void;
  onError?: (errorMessage: string, prompt: string) => void;
  onSubmittingChange?: (isSubmitting: boolean) => void;
  sessionId?: string;
  onSessionIdChange?: (sessionId: string) => void;
  compact?: boolean;
  showHistory?: boolean;
  onShowHistoryChange?: (show: boolean) => void;
  focusTrigger?: number;
  isVoiceCapturing?: boolean;
  onVoiceTrigger?: () => void;
  onVoiceCancel?: () => void;
  className?: string;
}

export function ChatWindow({
  onSubmit,
  onResponse,
  onError,
  onSubmittingChange,
  sessionId: controlledSessionId,
  onSessionIdChange,
  compact = false,
  showHistory: controlledShowHistory,
  onShowHistoryChange,
  focusTrigger,
  isVoiceCapturing = false,
  onVoiceTrigger,
  onVoiceCancel,
  className,
}: ChatWindowProps) {
  const [prompt, setPrompt] = useState("");
  const [internalSessionId, setInternalSessionId] = useState("default");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestReply, setLatestReply] = useState<AgentChatResponse | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [attachedFiles, setAttachedFiles] = useState<AttachedFile[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (focusTrigger) {
      textareaRef.current?.focus();
    }
  }, [focusTrigger]);

  const currentSessionId = controlledSessionId ?? internalSessionId;
  const setSessionId = (nextSessionId: string) => {
    if (controlledSessionId === undefined) {
      setInternalSessionId(nextSessionId);
    }
    onSessionIdChange?.(nextSessionId);
  };

  const [settings, setSettings] = useState({
    autoComplete: true,
    streaming: false,
    showHistory: false,
  });

  const generateFileId = () => Math.random().toString(36).substring(7);
  const processFiles = (files: File[]) => {
    for (const file of files) {
      const fileId = generateFileId();
      const attachedFile: AttachedFile = {
        id: fileId,
        name: file.name,
        file,
      };

      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = () => {
          setAttachedFiles((prev) =>
            prev.map((f) =>
              f.id === fileId ? { ...f, preview: reader.result as string } : f,
            ),
          );
        };
        reader.readAsDataURL(file);
      }

      setAttachedFiles((prev) => [...prev, attachedFile]);
    }
  };
  const submitPrompt = async () => {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt || isSubmitting) return;

    const activeSessionId = currentSessionId.trim() || "default";
    const filesSnapshot = attachedFiles;

    setError(null);
    setIsSubmitting(true);
    onSubmittingChange?.(true);
    onSubmit?.(trimmedPrompt, filesSnapshot, activeSessionId);
    setPrompt("");
    setAttachedFiles([]);

    try {
      const response = await sendAgentChat({
        message: trimmedPrompt,
        sessionId: activeSessionId,
      });
      setLatestReply(response);
      onResponse?.(response, trimmedPrompt);
    } catch (err) {
      const errorMessage = getApiErrorMessage(err);
      setError(errorMessage);
      onError?.(errorMessage, trimmedPrompt);
    } finally {
      setIsSubmitting(false);
      onSubmittingChange?.(false);
    }
  };
  const updateSetting = (key: keyof typeof settings, value: boolean) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    if (key === "showHistory") {
      onShowHistoryChange?.(value);
    }
  };
  const showHistoryValue = controlledShowHistory ?? settings.showHistory;
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitPrompt();
  };
  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };
  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };
  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      processFiles(files);
    }
  };
  const handleTextareaChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setPrompt(e.target.value);
  };
  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitPrompt();
    }
  };

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    processFiles(files);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRemoveFile = (fileId: string) => {
    setAttachedFiles((prev) => prev.filter((file) => file.id !== fileId));
  };

  return (
    <div className={cn("mx-auto flex w-full flex-col gap-3", className)}>
      {!compact && (
        <>
          <h1 className="text-balance text-pretty text-center font-heading font-semibold text-[29px] text-foreground tracking-tighter sm:text-[32px] md:text-[46px]">
            Prompt. Refine. Ship.
          </h1>
          <h2 className="-my-3 text-balance pb-3 text-center text-muted-foreground text-xl">
            Build real, working software just by describing it
          </h2>
        </>
      )}

      <div
        className={cn(
          "relative z-10 mx-auto flex w-full flex-col content-center",
          compact ? "max-w-none" : "max-w-2xl",
        )}
      >
        <form
          className="relative overflow-visible rounded-2xl border border-border/80 bg-card/80 p-2.5 shadow-sm transition-colors duration-200 focus-within:border-ring"
          onDragLeave={handleDragLeave}
          onDragOver={handleDragOver}
          onDrop={handleDrop}
          onSubmit={handleSubmit}
        >
          {attachedFiles.length > 0 && (
            <div className="relative mb-2 flex w-fit items-center gap-2 overflow-hidden">
              {attachedFiles.map((file) => (
                <Badge
                  className="group relative h-6 max-w-30 cursor-pointer overflow-hidden px-0 text-[13px] transition-colors hover:bg-accent"
                  key={file.id}
                  variant="outline"
                >
                  <span className="flex h-full items-center gap-1.5 overflow-hidden pl-1 font-normal">
                    <div className="relative flex h-4 min-w-4 items-center justify-center">
                      {file.preview ? (
                        <img
                          alt={file.name}
                          className="absolute inset-0 h-4 w-4 rounded border object-cover"
                          height={16}
                          src={file.preview}
                          width={16}
                        />
                      ) : (
                        <IconPaperclip className="opacity-60" size={12} />
                      )}
                    </div>
                    <span className="inline overflow-hidden truncate pr-1.5">
                      {file.name}
                    </span>
                  </span>
                  <button
                    className="absolute right-1 z-10 rounded-sm p-0.5 text-muted-foreground opacity-0 focus-visible:bg-accent focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-background group-hover:opacity-100"
                    onClick={() => handleRemoveFile(file.id)}
                    type="button"
                  >
                    <IconX size={12} />
                  </button>
                </Badge>
              ))}
            </div>
          )}
          <Textarea
            className="max-h-50 min-h-12 resize-none rounded-none border-none bg-transparent! p-0 text-sm shadow-none focus-visible:border-transparent focus-visible:ring-0"
            onChange={handleTextareaChange}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything"
            ref={textareaRef}
            value={prompt}
          />

          <div className="flex items-center gap-1">
            <div className="flex items-end gap-0.5 sm:gap-1">
              <input
                className="sr-only"
                multiple
                onChange={handleFileSelect}
                ref={fileInputRef}
                type="file"
              />

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      aria-label="Add attachments"
                      className="ml-[-2px] rounded-md"
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                >
                  <IconPlus size={16} />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="max-w-xs rounded-2xl p-1.5"
                >
                  <DropdownMenuGroup className="space-y-1">
                    <DropdownMenuItem
                      className="rounded-md text-xs"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <div className="flex items-center gap-2">
                        <IconPaperclip
                          className="text-muted-foreground"
                          size={16}
                        />
                        <span>Attach Files</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem className="rounded-md text-xs">
                      <div className="flex items-center gap-2">
                        <IconLink className="text-muted-foreground" size={16} />
                        <span>Import from URL</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem className="rounded-md text-xs">
                      <div className="flex items-center gap-2">
                        <IconClipboard
                          className="text-muted-foreground"
                          size={16}
                        />
                        <span>Paste from Clipboard</span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem className="rounded-md text-xs">
                      <div className="flex items-center gap-2">
                        <IconTemplate
                          className="text-muted-foreground"
                          size={16}
                        />
                        <span>Use Template</span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      aria-label="Adjust settings"
                      className="rounded-md"
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                    />
                  }
                >
                  <IconAdjustmentsHorizontal size={16} />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="start"
                  className="w-48 rounded-2xl p-3"
                >
                  <DropdownMenuGroup className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <IconSparkles
                          className="text-muted-foreground"
                          size={16}
                        />
                        <Label className="text-xs">Auto-complete</Label>
                      </div>
                      <Switch
                        checked={settings.autoComplete}
                        className="scale-75"
                        onCheckedChange={(value) =>
                          updateSetting("autoComplete", value)
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <IconPlayerPlay
                          className="text-muted-foreground"
                          size={16}
                        />
                        <Label className="text-xs">Streaming</Label>
                      </div>
                      <Switch
                        checked={settings.streaming}
                        className="scale-75"
                        onCheckedChange={(value) =>
                          updateSetting("streaming", value)
                        }
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <IconHistory
                          className="text-muted-foreground"
                          size={16}
                        />
                        <Label className="text-xs">Show History</Label>
                      </div>
                      <Switch
                        checked={showHistoryValue}
                        className="scale-75"
                        onCheckedChange={(value) =>
                          updateSetting("showHistory", value)
                        }
                      />
                    </div>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <label className="flex items-center gap-1.5 rounded-md border border-border/70 bg-muted/40 px-2 py-1 text-xs text-muted-foreground focus-within:border-ring">
                <span className="shrink-0 select-none">Session</span>
                <input
                  aria-label="Session ID"
                  className="w-24 bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/70 sm:w-28"
                  onChange={(e) => setSessionId(e.target.value)}
                  placeholder="default"
                  type="text"
                  value={currentSessionId}
                />
              </label>

              {onVoiceTrigger && (
                <Button
                  aria-label={
                    isVoiceCapturing
                      ? "Cancel voice command"
                      : "Speak a command"
                  }
                  className={cn(
                    "rounded-md",
                    isVoiceCapturing &&
                      "border-sky-500/60 bg-sky-500/15 text-sky-400 animate-pulse",
                  )}
                  disabled={isSubmitting}
                  onClick={isVoiceCapturing ? onVoiceCancel : onVoiceTrigger}
                  size="icon-sm"
                  title={
                    isVoiceCapturing
                      ? "Listening for command… click to cancel"
                      : "Speak command (Ctrl+Shift+Z)"
                  }
                  type="button"
                  variant="outline"
                >
                  <IconMicrophone size={16} />
                </Button>
              )}

              <Button
                aria-label="Send message"
                className="rounded-md"
                disabled={!prompt.trim() || isSubmitting}
                size="icon-sm"
                type="submit"
                variant="default"
              >
                {isSubmitting ? (
                  <IconLoader2 className="animate-spin" size={16} />
                ) : (
                  <IconArrowUp size={16} />
                )}
              </Button>
            </div>
          </div>

          {error && (
            <p className="mt-2 px-1 text-xs text-destructive" role="alert">
              {error}
            </p>
          )}

          {!onResponse && latestReply && (
            <div className="mt-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs text-foreground">
              <div className="mb-1 text-[11px] font-medium text-muted-foreground">
                Session: {latestReply.sessionId}
              </div>
              <p className="whitespace-pre-wrap">{latestReply.reply}</p>
            </div>
          )}

          <div
            className={cn(
              "pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-[inherit] border border-border border-dashed bg-muted text-foreground text-sm transition-opacity duration-200",
              isDragOver ? "opacity-100" : "opacity-0",
            )}
          >
            <span className="flex w-full items-center justify-center gap-1 font-medium">
              <IconCirclePlus className="min-w-4" size={16} />
              Drop files here to add as attachments
            </span>
          </div>
        </form>
      </div>

      {!compact && (
        <div className="mx-auto flex min-h-0 max-w-250 shrink-0 flex-wrap items-center justify-center gap-3">
          {ACTIONS.map((action) => (
            <Button
              className="gap-2 rounded-full"
              key={action.id}
              onClick={() => setPrompt(action.label)}
              size="sm"
              type="button"
              variant="outline"
            >
              <action.icon size={16} />
              {action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

export default ChatWindow;
