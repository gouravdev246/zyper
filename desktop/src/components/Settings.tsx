import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FolderKanban,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings as SettingsIcon,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  deleteWorkspace,
  disconnectGoogleAccount,
  getApiErrorMessage,
  getGoogleAuthUrl,
  getGoogleStatus,
  getInstalledApps,
  getServiceConfig,
  getWorkspaces,
  openWorkspace,
  saveWorkspace,
  updateServiceConfig,
  type ConfigurableKeyName,
  type GoogleConnectionStatus,
  type InstalledApp,
  type MaskedKeyInfo,
  type WorkspaceAction,
  type WorkspaceMap,
} from "../api/api";

export interface SettingsProps {
  onClose?: () => void;
  className?: string;
}

const KEY_FIELDS: Array<{
  name: ConfigurableKeyName;
  label: string;
  hint: string;
}> = [
  {
    name: "NEBIUS_API_KEY",
    label: "NEBIUS_API_KEY",
    hint: "Primary agent LLM",
  },
  {
    name: "GROQ_API_KEY",
    label: "GROQ_API_KEY",
    hint: "Voice transcription (Whisper)",
  },
  {
    name: "GOOGLE_API_KEY",
    label: "GOOGLE_API_KEY",
    hint: "Google Gemini",
  },
  {
    name: "COHERE_API_KEY",
    label: "COHERE_API_KEY",
    hint: "Cohere",
  },
];

const DEFAULT_NEBIUS_MODELS = [
  "nvidia/Nemotron-3.5-Super-VL",
  "meta-llama/Llama-3.3-70B-Instruct",
  "Qwen/Qwen3-32B",
];

const DEFAULT_GROQ_WHISPER_MODELS = [
  "whisper-large-v3",
  "whisper-large-v3-turbo",
];

export function Settings({ onClose, className }: SettingsProps) {
  // Left panel: workspace builder + installed apps
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState("");
  const [aliasesInput, setAliasesInput] = useState("");
  const [appSearch, setAppSearch] = useState("");
  const [installedApps, setInstalledApps] = useState<InstalledApp[]>([]);
  const [selectedAppId, setSelectedAppId] = useState("");
  const [draftActions, setDraftActions] = useState<WorkspaceAction[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [savingWorkspace, setSavingWorkspace] = useState(false);

  // Middle panel: saved workspaces
  const [workspaces, setWorkspaces] = useState<WorkspaceMap>({});
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(true);
  const [busyWorkspaceKey, setBusyWorkspaceKey] = useState<string | null>(null);

  // Right panel: .env API keys & model names
  const [nebiusModel, setNebiusModel] = useState(DEFAULT_NEBIUS_MODELS[0]);
  const [groqWhisperModel, setGroqWhisperModel] = useState(
    DEFAULT_GROQ_WHISPER_MODELS[0],
  );
  const [availableNebiusModels, setAvailableNebiusModels] = useState<string[]>(
    DEFAULT_NEBIUS_MODELS,
  );
  const [availableGroqModels, setAvailableGroqModels] = useState<string[]>(
    DEFAULT_GROQ_WHISPER_MODELS,
  );
  const [maskedKeys, setMaskedKeys] = useState<
    Partial<Record<ConfigurableKeyName, MaskedKeyInfo>>
  >({});
  const [keyDrafts, setKeyDrafts] = useState<
    Partial<Record<ConfigurableKeyName, string>>
  >({});
  const [visibleKeys, setVisibleKeys] = useState<
    Partial<Record<ConfigurableKeyName, boolean>>
  >({});
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  const [googleStatus, setGoogleStatus] = useState<GoogleConnectionStatus | null>(
    null,
  );
  const [loadingGoogle, setLoadingGoogle] = useState(true);
  const [busyGoogle, setBusyGoogle] = useState(false);

  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadInstalledApps = useCallback(async () => {
    setLoadingApps(true);
    try {
      const apps = await getInstalledApps();
      const sorted = [...apps].sort((a, b) => a.Name.localeCompare(b.Name));
      setInstalledApps(sorted);
      setSelectedAppId((prev) => prev || sorted[0]?.AppID || "");
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: `Installed apps: ${getApiErrorMessage(error)}`,
      });
    } finally {
      setLoadingApps(false);
    }
  }, []);

  const loadWorkspaces = useCallback(async () => {
    setLoadingWorkspaces(true);
    try {
      const map = await getWorkspaces();
      setWorkspaces(map);
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: `Workspaces: ${getApiErrorMessage(error)}`,
      });
    } finally {
      setLoadingWorkspaces(false);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    setLoadingConfig(true);
    try {
      const cfg = await getServiceConfig();
      setNebiusModel(cfg.nebiusModel);
      setGroqWhisperModel(cfg.groqWhisperModel);
      setMaskedKeys(cfg.keys);
      if (cfg.availableModels?.nebius?.length) {
        setAvailableNebiusModels(cfg.availableModels.nebius);
      }
      if (cfg.availableModels?.groqWhisper?.length) {
        setAvailableGroqModels(cfg.availableModels.groqWhisper);
      }
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: `Config: ${getApiErrorMessage(error)}`,
      });
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  const loadGoogleStatus = useCallback(async () => {
    setLoadingGoogle(true);
    try {
      const status = await getGoogleStatus();
      setGoogleStatus(status);
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: `Google status: ${getApiErrorMessage(error)}`,
      });
    } finally {
      setLoadingGoogle(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    getInstalledApps()
      .then((apps) => {
        if (!active) return;
        const sorted = [...apps].sort((a, b) => a.Name.localeCompare(b.Name));
        setInstalledApps(sorted);
        setSelectedAppId((prev) => prev || sorted[0]?.AppID || "");
      })
      .catch((error) => {
        if (!active) return;
        setStatusMessage({
          type: "error",
          text: `Installed apps: ${getApiErrorMessage(error)}`,
        });
      })
      .finally(() => {
        if (active) setLoadingApps(false);
      });

    getWorkspaces()
      .then((map) => {
        if (active) setWorkspaces(map);
      })
      .catch((error) => {
        if (!active) return;
        setStatusMessage({
          type: "error",
          text: `Workspaces: ${getApiErrorMessage(error)}`,
        });
      })
      .finally(() => {
        if (active) setLoadingWorkspaces(false);
      });

    getServiceConfig()
      .then((cfg) => {
        if (!active) return;
        setNebiusModel(cfg.nebiusModel);
        setGroqWhisperModel(cfg.groqWhisperModel);
        setMaskedKeys(cfg.keys);
        if (cfg.availableModels?.nebius?.length) {
          setAvailableNebiusModels(cfg.availableModels.nebius);
        }
        if (cfg.availableModels?.groqWhisper?.length) {
          setAvailableGroqModels(cfg.availableModels.groqWhisper);
        }
      })
      .catch((error) => {
        if (!active) return;
        setStatusMessage({
          type: "error",
          text: `Config: ${getApiErrorMessage(error)}`,
        });
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });

    getGoogleStatus()
      .then((status) => {
        if (active) setGoogleStatus(status);
      })
      .catch(() => {
        // Handled when user interacts with Google connection controls
      })
      .finally(() => {
        if (active) setLoadingGoogle(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredApps = useMemo(() => {
    const query = appSearch.trim().toLowerCase();
    if (!query) return installedApps;
    return installedApps.filter(
      (app) =>
        app.Name.toLowerCase().includes(query) ||
        app.AppID.toLowerCase().includes(query),
    );
  }, [installedApps, appSearch]);

  const selectedApp = useMemo(
    () =>
      installedApps.find((app) => app.AppID === selectedAppId) ??
      filteredApps[0] ??
      null,
    [installedApps, filteredApps, selectedAppId],
  );

  const handleAddAppToDraft = (appToAdd: InstalledApp | null = selectedApp) => {
    if (!appToAdd) return;
    setDraftActions((prev) => {
      if (prev.some((item) => item.target === appToAdd.AppID)) {
        return prev;
      }
      return [...prev, { name: appToAdd.Name, target: appToAdd.AppID }];
    });
  };

  const handleRemoveDraftApp = (target: string) => {
    setDraftActions((prev) => prev.filter((item) => item.target !== target));
  };

  const resetWorkspaceDraft = () => {
    setEditingKey(null);
    setWorkspaceName("");
    setAliasesInput("");
    setDraftActions([]);
  };

  const handleSaveWorkspace = async () => {
    const trimmedName = workspaceName.trim();
    if (!trimmedName) {
      setStatusMessage({ type: "error", text: "Enter a workspace name." });
      return;
    }
    if (draftActions.length === 0) {
      setStatusMessage({
        type: "error",
        text: "Add at least one app to the workspace before saving.",
      });
      return;
    }

    const aliases = aliasesInput
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    setSavingWorkspace(true);
    setStatusMessage(null);
    try {
      const result = await saveWorkspace({
        key: editingKey ?? undefined,
        name: trimmedName,
        aliases: aliases.length > 0 ? aliases : undefined,
        actions: draftActions,
      });
      setWorkspaces(result.workspaces);
      resetWorkspaceDraft();
      setStatusMessage({
        type: "success",
        text: `Saved workspace "${result.workspace.name}".`,
      });
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: getApiErrorMessage(error),
      });
    } finally {
      setSavingWorkspace(false);
    }
  };

  const handleEditWorkspace = (key: string) => {
    const ws = workspaces[key];
    if (!ws) return;
    setEditingKey(key);
    setWorkspaceName(ws.name);
    setAliasesInput((ws.aliases ?? []).join(", "));
    setDraftActions(ws.actions);
    setStatusMessage(null);
  };

  const handleDeleteWorkspace = async (key: string) => {
    setBusyWorkspaceKey(key);
    setStatusMessage(null);
    try {
      const next = await deleteWorkspace(key);
      setWorkspaces(next);
      if (editingKey === key) {
        resetWorkspaceDraft();
      }
      setStatusMessage({
        type: "success",
        text: `Deleted workspace "${key}".`,
      });
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: getApiErrorMessage(error),
      });
    } finally {
      setBusyWorkspaceKey(null);
    }
  };

  const handleLaunchWorkspace = async (key: string) => {
    setBusyWorkspaceKey(key);
    setStatusMessage(null);
    try {
      const res = await openWorkspace(key);
      setStatusMessage({
        type: res.success ? "success" : "error",
        text: res.message,
      });
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: getApiErrorMessage(error),
      });
    } finally {
      setBusyWorkspaceKey(null);
    }
  };

  const handleSaveConfig = async () => {
    const keysToSend: Partial<Record<ConfigurableKeyName, string>> = {};
    for (const field of KEY_FIELDS) {
      const val = keyDrafts[field.name]?.trim();
      if (val) {
        keysToSend[field.name] = val;
      }
    }

    setSavingConfig(true);
    setStatusMessage(null);
    try {
      const updated = await updateServiceConfig({
        nebiusModel: nebiusModel.trim() || undefined,
        groqWhisperModel: groqWhisperModel.trim() || undefined,
        keys: Object.keys(keysToSend).length > 0 ? keysToSend : undefined,
      });
      setNebiusModel(updated.nebiusModel);
      setGroqWhisperModel(updated.groqWhisperModel);
      setMaskedKeys(updated.keys);
      setKeyDrafts({});
      setStatusMessage({
        type: "success",
        text: "Updated backend .env keys and model configuration.",
      });
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: getApiErrorMessage(error),
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleConnectGoogle = async () => {
    setBusyGoogle(true);
    setStatusMessage(null);
    try {
      const { url } = await getGoogleAuthUrl();
      window.open(url, "_blank", "noopener,noreferrer");
      setStatusMessage({
        type: "success",
        text: "Complete Google sign-in in your browser. Waiting for confirmation...",
      });

      const deadline = Date.now() + 90_000;
      const timer = window.setInterval(async () => {
        try {
          const next = await getGoogleStatus();
          if (next.connected) {
            window.clearInterval(timer);
            setGoogleStatus(next);
            setBusyGoogle(false);
            setStatusMessage({
              type: "success",
              text: `Connected Google account${next.email ? ` (${next.email})` : ""}.`,
            });
          } else if (Date.now() > deadline) {
            window.clearInterval(timer);
            setBusyGoogle(false);
          }
        } catch {
          if (Date.now() > deadline) {
            window.clearInterval(timer);
            setBusyGoogle(false);
          }
        }
      }, 2000);
    } catch (error) {
      setBusyGoogle(false);
      setStatusMessage({
        type: "error",
        text: getApiErrorMessage(error),
      });
    }
  };

  const handleDisconnectGoogle = async () => {
    setBusyGoogle(true);
    setStatusMessage(null);
    try {
      await disconnectGoogleAccount();
      await loadGoogleStatus();
      setStatusMessage({
        type: "success",
        text: "Disconnected Google account.",
      });
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: getApiErrorMessage(error),
      });
    } finally {
      setBusyGoogle(false);
    }
  };

  const workspaceEntries = Object.entries(workspaces);

  return (
    <section
      aria-label="Settings"
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-card text-card-foreground shadow-lg",
        className,
      )}
    >
      <header className="flex shrink-0 items-center justify-between border-b border-border/70 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8 items-center justify-center rounded-lg border border-border/70 bg-muted/40">
            <SettingsIcon className="size-4 text-teal-600 dark:text-[#4ea899]" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-foreground">
              Settings
            </h1>
            <p className="text-xs text-muted-foreground">
              Manage workspaces, installed apps, backend .env keys, and model names
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {statusMessage && (
            <span
              className={cn(
                "max-w-sm truncate rounded-full border px-3 py-1 text-xs",
                statusMessage.type === "error"
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : "border-teal-500/30 bg-teal-500/10 text-teal-600 dark:text-[#4ea899]",
              )}
              role="status"
            >
              {statusMessage.text}
            </span>
          )}
          {onClose && (
            <Button
              aria-label="Close settings"
              onClick={onClose}
              size="icon-sm"
              type="button"
              variant="ghost"
            >
              <X className="size-4" />
            </Button>
          )}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-3">
        {/* Left Panel: Workspace Builder + /api/service/getinsallapps */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/80 bg-background/50 p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {editingKey ? `Edit Workspace (${editingKey})` : "Create Workspace"}
            </h2>
            {editingKey && (
              <Button
                onClick={resetWorkspaceDraft}
                size="xs"
                type="button"
                variant="ghost"
              >
                Cancel
              </Button>
            )}
          </div>

          <div className="space-y-2.5">
            <div className="space-y-1">
              <Label className="text-xs" htmlFor="ws-name">
                Workspace name
              </Label>
              <Input
                id="ws-name"
                onChange={(e) => setWorkspaceName(e.target.value)}
                placeholder="e.g. coding, fullstack, study"
                value={workspaceName}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs" htmlFor="ws-aliases">
                Aliases (optional)
              </Label>
              <Input
                id="ws-aliases"
                onChange={(e) => setAliasesInput(e.target.value)}
                placeholder="dev, work"
                value={aliasesInput}
              />
            </div>

            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between">
                <Label className="text-xs" htmlFor="app-search">
                  Installed apps
                </Label>
                <Button
                  aria-label="Refresh installed apps"
                  disabled={loadingApps}
                  onClick={() => void loadInstalledApps()}
                  size="icon-xs"
                  type="button"
                  variant="ghost"
                >
                  <RefreshCw
                    className={cn("size-3", loadingApps && "animate-spin")}
                  />
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    className="pl-8"
                    id="app-search"
                    onChange={(e) => setAppSearch(e.target.value)}
                    placeholder="Search installed apps..."
                    value={appSearch}
                  />
                </div>
                <Button
                  disabled={!selectedApp}
                  onClick={() => handleAddAppToDraft(selectedApp)}
                  size="default"
                  type="button"
                  variant="secondary"
                >
                  <Plus className="size-3.5" />
                  Add
                </Button>
              </div>
            </div>
          </div>

          {/* Searchable Installed Apps List */}
          <div className="mt-2.5 min-h-0 flex-1 overflow-y-auto rounded-lg border border-border/70 bg-muted/20 p-1.5 [scrollbar-width:thin]">
            {loadingApps ? (
              <div className="flex h-24 items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-3.5 animate-spin" />
                <span>Loading installed apps...</span>
              </div>
            ) : filteredApps.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                No matching apps found.
              </p>
            ) : (
              <ul className="space-y-1">
                {filteredApps.slice(0, 80).map((app) => {
                  const isSelected = selectedApp?.AppID === app.AppID;
                  const isAdded = draftActions.some(
                    (item) => item.target === app.AppID,
                  );
                  return (
                    <li
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors",
                        isSelected
                          ? "bg-muted text-foreground"
                          : "hover:bg-muted/60",
                      )}
                      key={app.AppID}
                    >
                      <button
                        className="min-w-0 flex-1 text-left"
                        onClick={() => setSelectedAppId(app.AppID)}
                        type="button"
                      >
                        <div className="truncate font-medium">{app.Name}</div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          {app.AppID}
                        </div>
                      </button>
                      <Button
                        aria-label={`Add ${app.Name}`}
                        disabled={isAdded}
                        onClick={() => handleAddAppToDraft(app)}
                        size="xs"
                        type="button"
                        variant={isAdded ? "ghost" : "outline"}
                      >
                        {isAdded ? <Check className="size-3" /> : "Add"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Draft Workspace Apps */}
          <div className="mt-3 space-y-2 border-t border-border/70 pt-3">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Draft apps ({draftActions.length})</span>
              {draftActions.length > 0 && (
                <button
                  className="hover:text-foreground"
                  onClick={() => setDraftActions([])}
                  type="button"
                >
                  Clear apps
                </button>
              )}
            </div>

            {draftActions.length > 0 && (
              <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
                {draftActions.map((action) => (
                  <Badge
                    className="gap-1 pr-1"
                    key={action.target}
                    variant="secondary"
                  >
                    <span className="max-w-36 truncate">{action.name}</span>
                    <button
                      aria-label={`Remove ${action.name}`}
                      className="rounded-full p-0.5 hover:bg-background/60"
                      onClick={() => handleRemoveDraftApp(action.target)}
                      type="button"
                    >
                      <X className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}

            <Button
              className="w-full"
              disabled={savingWorkspace}
              onClick={() => void handleSaveWorkspace()}
              type="button"
            >
              {savingWorkspace ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save Workspace
            </Button>
          </div>
        </div>

        {/* Middle Panel: Workspace List */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/80 bg-background/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderKanban className="size-4 text-teal-600 dark:text-[#4ea899]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Workspace List ({workspaceEntries.length})
              </h2>
            </div>
            <Button
              aria-label="Refresh workspaces"
              disabled={loadingWorkspaces}
              onClick={() => void loadWorkspaces()}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <RefreshCw
                className={cn("size-3", loadingWorkspaces && "animate-spin")}
              />
            </Button>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto [scrollbar-width:thin]">
            {loadingWorkspaces ? (
              <div className="flex h-32 items-center justify-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                <span>Loading workspaces...</span>
              </div>
            ) : workspaceEntries.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center rounded-lg border border-dashed border-border/70 px-4 text-center">
                <p className="text-xs font-medium text-foreground">
                  No workspaces saved yet
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Name a workspace on the left, add installed apps, and click
                  Save Workspace.
                </p>
              </div>
            ) : (
              workspaceEntries.map(([key, ws]) => {
                const isBusy = busyWorkspaceKey === key;
                return (
                  <div
                    className={cn(
                      "rounded-lg border p-3 transition-colors",
                      editingKey === key
                        ? "border-teal-500/50 bg-muted/40"
                        : "border-border/70 bg-muted/20",
                    )}
                    key={key}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-sm font-semibold text-foreground">
                            {ws.name}
                          </h3>
                          <Badge variant="outline">{key}</Badge>
                        </div>
                        {ws.aliases && ws.aliases.length > 0 && (
                          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                            Aliases: {ws.aliases.join(", ")}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          aria-label={`Launch ${ws.name}`}
                          disabled={isBusy}
                          onClick={() => void handleLaunchWorkspace(key)}
                          size="icon-xs"
                          title="Launch workspace"
                          type="button"
                          variant="ghost"
                        >
                          <Play className="size-3.5 text-teal-600 dark:text-[#4ea899]" />
                        </Button>
                        <Button
                          aria-label={`Edit ${ws.name}`}
                          disabled={isBusy}
                          onClick={() => handleEditWorkspace(key)}
                          size="icon-xs"
                          title="Edit workspace"
                          type="button"
                          variant="ghost"
                        >
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button
                          aria-label={`Delete ${ws.name}`}
                          disabled={isBusy}
                          onClick={() => void handleDeleteWorkspace(key)}
                          size="icon-xs"
                          title="Delete workspace"
                          type="button"
                          variant="ghost"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {ws.actions.map((action) => (
                        <Badge key={`${key}-${action.target}`} variant="secondary">
                          {action.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Panel: API Key Configuration (.env + models) */}
        <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border/80 bg-background/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-teal-600 dark:text-[#4ea899]" />
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                API Key Configuration
              </h2>
            </div>
            <Button
              aria-label="Reload backend config"
              disabled={loadingConfig}
              onClick={() => void loadConfig()}
              size="icon-xs"
              type="button"
              variant="ghost"
            >
              <RefreshCw
                className={cn("size-3", loadingConfig && "animate-spin")}
              />
            </Button>
          </div>

          <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
            <div className="rounded-lg border border-border/70 bg-card/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="size-3.5 text-teal-600 dark:text-[#4ea899]" />
                  <span className="text-xs font-medium">
                    Google (Gmail & Calendar)
                  </span>
                </div>
                <Badge
                  variant={googleStatus?.connected ? "secondary" : "outline"}
                >
                  {loadingGoogle
                    ? "Checking..."
                    : googleStatus?.connected
                      ? googleStatus.email || "Connected"
                      : "Not connected"}
                </Badge>
              </div>

              <div className="mt-2.5 flex items-center gap-2">
                {googleStatus?.connected ? (
                  <Button
                    className="flex-1"
                    disabled={busyGoogle || loadingGoogle}
                    onClick={() => void handleDisconnectGoogle()}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {busyGoogle ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Unlink className="size-3.5" />
                    )}
                    Disconnect Google
                  </Button>
                ) : (
                  <Button
                    className="flex-1"
                    disabled={
                      busyGoogle ||
                      loadingGoogle ||
                      googleStatus?.configured === false
                    }
                    onClick={() => void handleConnectGoogle()}
                    size="sm"
                    type="button"
                    variant="secondary"
                  >
                    {busyGoogle ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <ExternalLink className="size-3.5" />
                    )}
                    Connect Google
                  </Button>
                )}

                <Button
                  aria-label="Refresh Google connection status"
                  disabled={loadingGoogle || busyGoogle}
                  onClick={() => void loadGoogleStatus()}
                  size="icon-sm"
                  title="Refresh Google status"
                  type="button"
                  variant="ghost"
                >
                  <RefreshCw
                    className={cn("size-3.5", loadingGoogle && "animate-spin")}
                  />
                </Button>
              </div>

              {googleStatus && !googleStatus.configured && (
                <p className="mt-2 text-[11px] text-destructive">
                  Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in backend .env.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="nebius-model">
                Agent Model (NEBIUS_MODEL)
              </Label>
              <Input
                id="nebius-model"
                list="nebius-model-options"
                onChange={(e) => setNebiusModel(e.target.value)}
                placeholder="nvidia/Nemotron-3.5-Super-VL"
                value={nebiusModel}
              />
              <datalist id="nebius-model-options">
                {availableNebiusModels.map((modelName) => (
                  <option key={modelName} value={modelName} />
                ))}
              </datalist>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="groq-whisper-model">
                Voice Model (GROQ_WHISPER_MODEL)
              </Label>
              <Input
                id="groq-whisper-model"
                list="groq-whisper-options"
                onChange={(e) => setGroqWhisperModel(e.target.value)}
                placeholder="whisper-large-v3"
                value={groqWhisperModel}
              />
              <datalist id="groq-whisper-options">
                {availableGroqModels.map((modelName) => (
                  <option key={modelName} value={modelName} />
                ))}
              </datalist>
            </div>

            <div className="border-t border-border/70 pt-3">
              <p className="mb-2.5 text-xs font-medium text-muted-foreground">
                Backend .env Keys (leave blank to keep existing)
              </p>

              <div className="space-y-3">
                {KEY_FIELDS.map((field) => {
                  const info = maskedKeys[field.name];
                  const isVisible = Boolean(visibleKeys[field.name]);
                  return (
                    <div className="space-y-1" key={field.name}>
                      <div className="flex items-center justify-between gap-2">
                        <Label className="text-xs" htmlFor={field.name}>
                          {field.label}
                        </Label>
                        <Badge
                          variant={info?.configured ? "secondary" : "outline"}
                        >
                          {info?.configured
                            ? `Set ${info.masked}`
                            : "Not set"}
                        </Badge>
                      </div>

                      <div className="relative">
                        <Input
                          autoComplete="off"
                          className="pr-8"
                          id={field.name}
                          onChange={(e) =>
                            setKeyDrafts((prev) => ({
                              ...prev,
                              [field.name]: e.target.value,
                            }))
                          }
                          placeholder={`${field.hint} — enter new key`}
                          type={isVisible ? "text" : "password"}
                          value={keyDrafts[field.name] ?? ""}
                        />
                        <button
                          aria-label={
                            isVisible
                              ? `Hide ${field.label}`
                              : `Show ${field.label}`
                          }
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          onClick={() =>
                            setVisibleKeys((prev) => ({
                              ...prev,
                              [field.name]: !prev[field.name],
                            }))
                          }
                          type="button"
                        >
                          {isVisible ? (
                            <EyeOff className="size-3.5" />
                          ) : (
                            <Eye className="size-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-3 border-t border-border/70 pt-3">
            <Button
              className="w-full"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig()}
              type="button"
            >
              {savingConfig ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Save className="size-4" />
              )}
              Save Configuration
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Settings;
