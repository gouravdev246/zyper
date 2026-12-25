import { useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Folder,
  Loader2,
  Lock,
  Moon,
  PanelLeft,
  PanelRight,
  Play,
  Settings as SettingsIcon,
  Sparkles,
  SquareTerminal,
  Sun,
  Terminal,
} from "lucide-react";
import {
  getApiErrorMessage,
  sendAgentVoice,
  synthesizeAgentTts,
  type AgentChatResponse,
} from "./api/api";
import {
  playFollowUpCue,
  speakText,
  stopSpeaking,
  type ConversationMode,
  type VoiceReplyMode,
} from "./lib/tts";
import type {
  WakeWordConfigPatch,
  WakeWordDetectionEvent,
  WakeWordState,
  WakeWordTelemetry,
} from "./types/electron";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  Message,
  MessageContent,
  MessageGroup,
  MessageHeader,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { ChatHistory, type ChatHistoryItem } from "./components/ChatHistory";
import { ChatWindow } from "./components/ChatWindow";
import { Settings } from "./components/Settings";
import { PluginSideBar, type PluginItem } from "./components/SideBar-Pulgins";
import { VoiceReplyControls } from "./components/VoiceReplyControls";
import { WakeWordControls } from "./components/WakeWordControls";

interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  steps?: string[];
  attachments?: string[];
  isError?: boolean;
}

const INITIAL_CHATS: ChatHistoryItem[] = [
  { id: "task-1", title: "Arrange workspace windows", daysAgo: 0, pinned: true },
  // { id: "task-2", title: "Organize Downloads folder", daysAgo: 0 },
  // { id: "task-3", title: "Start local Docker services", daysAgo: 0 },
  // { id: "task-4", title: "Focus VS Code and terminal", daysAgo: 1 },
  // { id: "task-5", title: "Archive Q4 desktop screenshots", daysAgo: 3 },
  // { id: "task-6", title: "Clean temporary build caches", daysAgo: 8 },
];

const INITIAL_MESSAGES: Record<string, AgentMessage[]> = {
  "task-1": [
    {
      id: "m-1",
      role: "user",
      content: "Snap VS Code to the left half and my terminal to the right half.",
      timestamp: "Just now",
    },
    {
      id: "m-2",
      role: "assistant",
      content: "Workspace layout updated using Window Manager and Dev Environment.",
      timestamp: "Just now",
      steps: [
        "Detected primary display (1920x1080)",
        "Tiled VS Code to left 50% region",
        "Focused and snapped terminal window to right 50%",
      ],
    },
  ],
  "task-2": [
    {
      id: "m-3",
      role: "user",
      content: "Sort installers and PDFs in Downloads into subfolders.",
      timestamp: "Today",
    },
    {
      id: "m-4",
      role: "assistant",
      content: "File Operations is ready to preview 18 file moves before applying.",
      timestamp: "Today",
      steps: [
        "Scanned ~/Downloads (18 matching items)",
        "Prepared folders: Installers/ and Documents/",
      ],
    },
  ],
};

const INITIAL_PLUGINS: PluginItem[] = [
  {
    id: "app-control",
    name: "App Control",
    status: "Ready",
    description: "Launch, focus, and quit Windows desktop apps.",
    enabled: true,
    icon: Play,
  },
  {
    id: "window-manager",
    name: "Window Manager",
    status: "Ready",
    description: "Snap, tile, and arrange windows across displays.",
    enabled: true,
    icon: PanelLeft,
  },
  {
    id: "file-operations",
    name: "File Operations",
    status: "Ready",
    description: "Move, rename, and organize local folders safely.",
    enabled: true,
    icon: Folder,
  },
  {
    id: "dev-environment",
    name: "Dev Environment",
    status: "Active",
    description: "Control VS Code, terminals, and Docker containers.",
    enabled: true,
    icon: SquareTerminal,
  },
  {
    id: "browser",
    name: "Browser",
    status: "Coming soon",
    description: "Deep DOM actions, tab groups, and form automation.",
    enabled: false,
    icon: Lock,
    comingSoon: true,
  },
];

let nextSequence = 1;
const createId = (prefix: string) => `${prefix}-${nextSequence++}`;
const formatTimestamp = () =>
  new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

function App() {
  const [isDark, setIsDark] = useState(true);
  const [showHistory, setShowHistory] = useState(true);
  const [showPlugins, setShowPlugins] = useState(true);
  const [chats, setChats] = useState<ChatHistoryItem[]>(INITIAL_CHATS);
  const [activeChatId, setActiveChatId] = useState<string>(INITIAL_CHATS[0].id);
  const [messagesByChat, setMessagesByChat] =
    useState<Record<string, AgentMessage[]>>(INITIAL_MESSAGES);
  const [plugins, setPlugins] = useState<PluginItem[]>(INITIAL_PLUGINS);
  const [showSettings, setShowSettings] = useState(false);
  const [sessionId, setSessionId] = useState("default");
  const [isAgentThinking, setIsAgentThinking] = useState(false);
  const [wakeWordState, setWakeWordState] = useState<WakeWordState | null>(null);
  const [wakeTelemetry, setWakeTelemetry] = useState<WakeWordTelemetry | null>(
    null,
  );
  const [lastWakeDetection, setLastWakeDetection] =
    useState<WakeWordDetectionEvent | null>(null);
  const [isVoiceCapturing, setIsVoiceCapturing] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceReplyMode, setVoiceReplyMode] = useState<VoiceReplyMode>(() => {
    const saved = localStorage.getItem("zypee:voiceReplyMode");
    return saved === "always" || saved === "muted" || saved === "voice-only"
      ? saved
      : "voice-only";
  });
  const [conversationMode, setConversationMode] = useState<ConversationMode>(
    () => {
      const saved = localStorage.getItem("zypee:conversationMode");
      return saved === "smart" || saved === "continuous" || saved === "single"
        ? saved
        : "smart";
    },
  );
  const [ttsVoice, setTtsVoice] = useState<string>(
    () => localStorage.getItem("zypee:ttsVoice") || "en-US-AriaNeural",
  );
  const [wakeFocusTrigger, setWakeFocusTrigger] = useState(0);
  const pendingChatIdRef = useRef<string | null>(null);
  const sessionIdRef = useRef(sessionId);
  const activeChatIdRef = useRef(activeChatId);
  const voiceReplyModeRef = useRef(voiceReplyMode);
  const conversationModeRef = useRef(conversationMode);
  const ttsVoiceRef = useRef(ttsVoice);
  const wakeAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    sessionIdRef.current = sessionId;
  }, [sessionId]);

  useEffect(() => {
    activeChatIdRef.current = activeChatId;
  }, [activeChatId]);

  useEffect(() => {
    voiceReplyModeRef.current = voiceReplyMode;
    localStorage.setItem("zypee:voiceReplyMode", voiceReplyMode);
  }, [voiceReplyMode]);

  useEffect(() => {
    conversationModeRef.current = conversationMode;
    localStorage.setItem("zypee:conversationMode", conversationMode);
  }, [conversationMode]);

  useEffect(() => {
    ttsVoiceRef.current = ttsVoice;
    localStorage.setItem("zypee:ttsVoice", ttsVoice);
  }, [ttsVoice]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);

  useEffect(() => {
    if (!showSettings) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowSettings(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showSettings]);

  useEffect(() => {
    const audio = new Audio("./weakupsound.mp3");
    audio.preload = "auto";
    wakeAudioRef.current = audio;

    const bridge = window.zyperDesktop;
    if (!bridge) return;

    let active = true;
    let clearDetectionTimer: ReturnType<typeof setTimeout> | undefined;

    bridge
      .getWakeWordState()
      .then((initialState) => {
        if (active) setWakeWordState(initialState);
      })
      .catch(() => {});

    const unsubState = bridge.onWakeWordState((nextState) => {
      setWakeWordState(nextState);
      if (nextState.status !== "capturing") {
        setIsVoiceCapturing(false);
      }
    });

    const unsubTelemetry = bridge.onWakeWordTelemetry((telemetry) => {
      setWakeTelemetry(telemetry);
    });

    const unsubDetected = bridge.onWakeWordDetected((event) => {
      stopSpeaking();
      setIsSpeaking(false);
      setLastWakeDetection(event);
      setWakeFocusTrigger((count) => count + 1);

      if (wakeAudioRef.current) {
        wakeAudioRef.current.currentTime = 0;
        void wakeAudioRef.current.play().catch(() => {});
      }

      if (clearDetectionTimer) clearTimeout(clearDetectionTimer);
      clearDetectionTimer = setTimeout(() => {
        setLastWakeDetection(null);
      }, 3000);
    });

    const unsubCapturing = bridge.onVoiceCapturing(() => {
      setIsVoiceCapturing(true);
    });

    const unsubCommandAudio = bridge.onVoiceCommandAudio((payload) => {
      setIsVoiceCapturing(false);
      setIsAgentThinking(true);

      const currentSession = sessionIdRef.current;
      const shouldSpeak = voiceReplyModeRef.current !== "muted";

      void sendAgentVoice({
        audioBase64: payload.audioBase64,
        mimeType: payload.mimeType,
        sessionId: currentSession,
        includeAudio: shouldSpeak,
        voice: ttsVoiceRef.current,
      })
        .then(async (res) => {
          if (!res.transcript) {
            return;
          }

          let targetId = activeChatIdRef.current;
          const shortTitle =
            res.transcript.length > 38
              ? `${res.transcript.slice(0, 38).trimEnd()}…`
              : res.transcript;

          if (!targetId) {
            targetId = createId("task");
            const created: ChatHistoryItem = {
              id: targetId,
              title: shortTitle,
              daysAgo: 0,
            };
            setChats((prev) => [created, ...prev]);
            setActiveChatId(targetId);
          } else {
            setChats((prev) =>
              prev.map((item) =>
                item.id === targetId && item.title === "New task"
                  ? { ...item, title: shortTitle }
                  : item,
              ),
            );
          }

          const userMessage: AgentMessage = {
            id: createId("msg-u"),
            role: "user",
            content: res.transcript,
            timestamp: formatTimestamp(),
          };
          const assistantMessage: AgentMessage = {
            id: createId("msg-a"),
            role: "assistant",
            content: res.reply,
            timestamp: formatTimestamp(),
            steps: [`Voice • Session: ${res.sessionId}`],
          };

          setMessagesByChat((prev) => ({
            ...prev,
            [targetId]: [
              ...(prev[targetId] ?? []),
              userMessage,
              assistantMessage,
            ],
          }));

          setIsAgentThinking(false);

          if (shouldSpeak && res.reply) {
            setIsSpeaking(true);
            const speakRes = await speakText(res.reply, {
              audioBase64: res.audioBase64,
              mimeType: res.audioMimeType,
            });
            setIsSpeaking(false);

            const wantFollowUp =
              !speakRes.interrupted &&
              !res.endedConversation &&
              (conversationModeRef.current === "continuous" ||
                (conversationModeRef.current === "smart" &&
                  Boolean(res.shouldListenFollowUp)));

            if (wantFollowUp) {
              await playFollowUpCue();
              await window.zyperDesktop?.startFollowUpCapture();
            }
          }
        })
        .catch((err: unknown) => {
          const targetId = activeChatIdRef.current;
          if (!targetId) return;
          const errorReply: AgentMessage = {
            id: createId("msg-err"),
            role: "assistant",
            content: getApiErrorMessage(err),
            timestamp: formatTimestamp(),
            isError: true,
          };
          setMessagesByChat((prev) => ({
            ...prev,
            [targetId]: [...(prev[targetId] ?? []), errorReply],
          }));
        })
        .finally(() => {
          setIsAgentThinking(false);
        });
    });

    const unsubCommandTimeout = bridge.onVoiceCommandTimeout(() => {
      setIsVoiceCapturing(false);
    });

    return () => {
      active = false;
      if (clearDetectionTimer) clearTimeout(clearDetectionTimer);
      stopSpeaking();
      unsubState();
      unsubTelemetry();
      unsubDetected();
      unsubCapturing();
      unsubCommandAudio();
      unsubCommandTimeout();
    };
  }, []);

  const handleToggleWakeWord = async (enabled?: boolean) => {
    const nextState = await window.zyperDesktop?.toggleWakeWord(enabled);
    if (nextState) setWakeWordState(nextState);
  };

  const handleUpdateWakeWordConfig = async (patch: WakeWordConfigPatch) => {
    const nextState = await window.zyperDesktop?.updateWakeWordConfig(patch);
    if (nextState) setWakeWordState(nextState);
  };

  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? chats[0];
  const activeMessages = activeChat
    ? (messagesByChat[activeChat.id] ?? [])
    : [];
  const enabledPlugins = plugins.filter(
    (plugin) => plugin.enabled && !plugin.comingSoon,
  );

  const handleNewChat = () => {
    const id = createId("task");
    const nextChat: ChatHistoryItem = {
      id,
      title: "New task",
      daysAgo: 0,
    };
    setChats((prev) => [nextChat, ...prev]);
    setActiveChatId(id);
    setMessagesByChat((prev) => ({ ...prev, [id]: [] }));
  };

  const handlePinChat = (chat: ChatHistoryItem, pinned: boolean) => {
    setChats((prev) =>
      prev.map((item) => (item.id === chat.id ? { ...item, pinned } : item)),
    );
  };

  const handleRenameChat = (chat: ChatHistoryItem, title: string) => {
    setChats((prev) =>
      prev.map((item) => (item.id === chat.id ? { ...item, title } : item)),
    );
  };

  const handleDeleteChat = (chat: ChatHistoryItem) => {
    setChats((prev) => {
      const remaining = prev.filter((item) => item.id !== chat.id);
      if (activeChatId === chat.id) {
        setActiveChatId(remaining[0]?.id ?? "");
      }
      return remaining;
    });
    setMessagesByChat((prev) => {
      const next = { ...prev };
      delete next[chat.id];
      return next;
    });
  };

  const handleTogglePlugin = (plugin: PluginItem, enabled: boolean) => {
    setPlugins((prev) =>
      prev.map((item) =>
        item.id === plugin.id ? { ...item, enabled } : item,
      ),
    );
  };

  const handlePromptSubmit = (
    prompt: string,
    files: Array<{ id: string; name: string }>,
  ) => {
    let targetId = activeChat?.id;
    const shortTitle =
      prompt.length > 38 ? `${prompt.slice(0, 38).trimEnd()}…` : prompt;

    if (!targetId) {
      targetId = createId("task");
      const created: ChatHistoryItem = {
        id: targetId,
        title: shortTitle,
        daysAgo: 0,
      };
      setChats((prev) => [created, ...prev]);
      setActiveChatId(targetId);
    } else if (activeChat?.title === "New task") {
      setChats((prev) =>
        prev.map((item) =>
          item.id === targetId ? { ...item, title: shortTitle } : item,
        ),
      );
    }

    const userMessage: AgentMessage = {
      id: createId("msg-u"),
      role: "user",
      content: prompt,
      timestamp: formatTimestamp(),
      attachments: files.map((file) => file.name),
    };

    const resolvedId = targetId;
    pendingChatIdRef.current = resolvedId;
    setMessagesByChat((prev) => ({
      ...prev,
      [resolvedId]: [...(prev[resolvedId] ?? []), userMessage],
    }));
  };

  const handleStopSpeaking = () => {
    stopSpeaking();
    setIsSpeaking(false);
  };

  const handleAgentResponse = (response: AgentChatResponse) => {
    const resolvedId = pendingChatIdRef.current ?? activeChat?.id;
    pendingChatIdRef.current = null;
    if (!resolvedId) return;

    const assistantMessage: AgentMessage = {
      id: createId("msg-a"),
      role: "assistant",
      content: response.reply,
      timestamp: formatTimestamp(),
      steps: [`Session: ${response.sessionId}`],
    };

    setMessagesByChat((prev) => ({
      ...prev,
      [resolvedId]: [...(prev[resolvedId] ?? []), assistantMessage],
    }));

    if (voiceReplyModeRef.current === "always" && response.reply) {
      void (async () => {
        setIsSpeaking(true);
        try {
          const ttsRes = await synthesizeAgentTts({
            text: response.reply,
            voice: ttsVoiceRef.current,
          }).catch(() => null);
          await speakText(response.reply, {
            audioBase64: ttsRes?.audioBase64 ?? null,
            mimeType: ttsRes?.audioMimeType,
          });
        } finally {
          setIsSpeaking(false);
        }
      })();
    }
  };

  const handleAgentError = (errorMessage: string) => {
    const resolvedId = pendingChatIdRef.current ?? activeChat?.id;
    pendingChatIdRef.current = null;
    if (!resolvedId) return;

    const errorReply: AgentMessage = {
      id: createId("msg-err"),
      role: "assistant",
      content: errorMessage,
      timestamp: formatTimestamp(),
      isError: true,
    };

    setMessagesByChat((prev) => ({
      ...prev,
      [resolvedId]: [...(prev[resolvedId] ?? []), errorReply],
    }));
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-border/70 bg-background/95 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            aria-label="Toggle task history"
            onClick={() => setShowHistory((prev) => !prev)}
            size="icon-sm"
            type="button"
            variant={showHistory ? "secondary" : "ghost"}
          >
            <PanelLeft className="size-4" />
          </Button>

          <div className="flex items-center gap-1.5 px-1">
            <Terminal className="size-4 text-teal-600 dark:text-[#4ea899]" />
            <span className="text-sm font-semibold tracking-tight">Zyper</span>
          </div>

          {activeChat && (
            <span className="hidden truncate rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground sm:inline-block">
              {activeChat.title}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <VoiceReplyControls
            conversationMode={conversationMode}
            isSpeaking={isSpeaking}
            onConversationModeChange={setConversationMode}
            onStopSpeaking={handleStopSpeaking}
            onTtsVoiceChange={setTtsVoice}
            onVoiceReplyModeChange={(nextMode) => {
              if (nextMode === "muted") {
                handleStopSpeaking();
              }
              setVoiceReplyMode(nextMode);
            }}
            ttsVoice={ttsVoice}
            voiceReplyMode={voiceReplyMode}
          />
          <WakeWordControls
            lastDetection={lastWakeDetection}
            onToggle={handleToggleWakeWord}
            onUpdateConfig={handleUpdateWakeWordConfig}
            state={wakeWordState}
            telemetry={wakeTelemetry}
          />
          <Button
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            onClick={() => setIsDark((prev) => !prev)}
            size="icon-sm"
            type="button"
            variant="ghost"
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>
          <Button
            aria-label="Toggle plugins sidebar"
            onClick={() => setShowPlugins((prev) => !prev)}
            size="icon-sm"
            type="button"
            variant={showPlugins ? "secondary" : "ghost"}
          >
            <PanelRight className="size-4" />
          </Button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 gap-3 overflow-hidden p-3">
        {showHistory && (
          <aside className="hidden h-full w-[272px] shrink-0 flex-col overflow-hidden rounded-2xl border border-border/80 bg-[#f9f9fb] dark:bg-[#1c1c1e] md:flex">
            <ChatHistory
              activeId={activeChatId}
              chats={chats}
              className="h-auto! min-h-0 flex-1 max-w-none rounded-none [box-shadow:none]"
              onDelete={handleDeleteChat}
              onNew={handleNewChat}
              onOpen={(chat) => setActiveChatId(chat.id)}
              onPin={handlePinChat}
              onRename={handleRenameChat}
              theme="auto"
            />
            <footer className="flex shrink-0 items-center justify-between border-t border-border/70 px-2.5 py-2">
              <Button
                aria-label="Open settings"
                className="gap-2 text-muted-foreground hover:text-foreground"
                onClick={() => setShowSettings(true)}
                size="sm"
                type="button"
                variant="ghost"
              >
                <SettingsIcon className="size-4" />
                <span className="text-xs">Settings</span>
              </Button>
            </footer>
          </aside>
        )}

        <section className="flex h-full min-w-0 flex-1 flex-col gap-3">
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-card text-card-foreground shadow-sm">
            <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <Activity className="size-4 shrink-0 text-teal-600 dark:text-[#4ea899]" />
                <h1 className="truncate text-sm font-semibold tracking-tight">
                  Agent Progress Window
                </h1>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-xs text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-teal-500" />
                  {enabledPlugins.length} active
                </span>
              </div>
            </div>

            <div className="min-h-0 flex-1">
              {activeMessages.length > 0 ? (
                <MessageScrollerProvider>
                  <MessageScroller className="h-full">
                    <MessageScrollerViewport className="p-4">
                      <MessageScrollerContent className="gap-4">
                        <MessageGroup className="gap-4">
                          {activeMessages.map((msg) => (
                            <MessageScrollerItem key={msg.id} scrollAnchor>
                              <Message
                                align={msg.role === "user" ? "end" : "start"}
                              >
                                <MessageContent>
                                  <MessageHeader>
                                    {msg.role === "user" ? "You" : "Zyper Agent"} •{" "}
                                    {msg.timestamp}
                                  </MessageHeader>
                                  <Bubble
                                    align={msg.role === "user" ? "end" : "start"}
                                    variant={
                                      msg.isError
                                        ? "destructive"
                                        : msg.role === "user"
                                          ? "default"
                                          : "secondary"
                                    }
                                  >
                                    <BubbleContent className="space-y-2">
                                      <p className="whitespace-pre-wrap">
                                        {msg.isError && (
                                          <AlertCircle className="mr-1.5 inline size-3.5 align-text-bottom" />
                                        )}
                                        {msg.content}
                                      </p>
                                      {msg.attachments &&
                                        msg.attachments.length > 0 && (
                                          <p className="text-xs opacity-80">
                                            Files: {msg.attachments.join(", ")}
                                          </p>
                                        )}
                                      {msg.steps && msg.steps.length > 0 && (
                                        <ul className="space-y-1 border-t border-border/50 pt-2 text-xs text-muted-foreground">
                                          {msg.steps.map((step) => (
                                            <li
                                              className="flex items-start gap-1.5"
                                              key={step}
                                            >
                                              <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-teal-600 dark:text-[#4ea899]" />
                                              <span>{step}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </BubbleContent>
                                  </Bubble>
                                </MessageContent>
                              </Message>
                            </MessageScrollerItem>
                          ))}
                          {isAgentThinking && (
                            <MessageScrollerItem scrollAnchor>
                              <Message align="start">
                                <MessageContent>
                                  <MessageHeader>Zyper Agent</MessageHeader>
                                  <Bubble align="start" variant="secondary">
                                    <BubbleContent className="flex items-center gap-2 text-muted-foreground">
                                      <Loader2 className="size-3.5 animate-spin" />
                                      <span>Thinking…</span>
                                    </BubbleContent>
                                  </Bubble>
                                </MessageContent>
                              </Message>
                            </MessageScrollerItem>
                          )}
                        </MessageGroup>
                      </MessageScrollerContent>
                    </MessageScrollerViewport>
                    <MessageScrollerButton />
                  </MessageScroller>
                </MessageScrollerProvider>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
                  <div className="flex size-10 items-center justify-center rounded-xl border border-border/70 bg-muted/40">
                    <Sparkles className="size-5 text-teal-600 dark:text-[#4ea899]" />
                  </div>
                  <div className="max-w-md space-y-1">
                    <h2 className="text-base font-semibold tracking-tight">
                      Ready for a new task
                    </h2>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Enter an instruction below to run desktop actions and
                      track step-by-step agent progress here.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                    {enabledPlugins.map((plugin) => (
                      <span
                        className="rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 text-xs text-muted-foreground"
                        key={plugin.id}
                      >
                        {plugin.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <ChatWindow
            className="shrink-0"
            compact
            focusTrigger={wakeFocusTrigger}
            isVoiceCapturing={isVoiceCapturing}
            onError={handleAgentError}
            onResponse={handleAgentResponse}
            onSessionIdChange={setSessionId}
            onShowHistoryChange={setShowHistory}
            onSubmit={handlePromptSubmit}
            onSubmittingChange={setIsAgentThinking}
            onVoiceCancel={
              window.zyperDesktop
                ? () => void window.zyperDesktop?.cancelCapture()
                : undefined
            }
            onVoiceTrigger={
              window.zyperDesktop
                ? () => void window.zyperDesktop?.triggerCapture()
                : undefined
            }
            sessionId={sessionId}
            showHistory={showHistory}
          />
        </section>

        {showPlugins && (
          <div className="hidden h-full w-[300px] shrink-0 lg:block">
            <PluginSideBar
              className="h-full max-w-none"
              onOpenSettings={() => setShowSettings(true)}
              onTogglePlugin={handleTogglePlugin}
              plugins={plugins}
            />
          </div>
        )}
      </main>

      {showSettings && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setShowSettings(false);
            }
          }}
        >
          <div className="h-[min(86vh,760px)] w-full max-w-6xl">
            <Settings onClose={() => setShowSettings(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
