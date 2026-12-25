import axios, { type AxiosInstance } from "axios";

export const api: AxiosInstance = axios.create({
  baseURL: "http://localhost:5001",
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
});

export interface AgentChatRequest {
  message: string;
  sessionId?: string;
}

export interface AgentChatResponse {
  success: boolean;
  sessionId: string;
  reply: string;
  shouldListenFollowUp?: boolean;
}

export interface AgentVoiceRequest {
  audioBase64: string;
  mimeType?: string;
  sessionId?: string;
  includeAudio?: boolean;
  voice?: string;
}

export interface AgentVoiceResponse {
  success: boolean;
  sessionId: string;
  transcript: string;
  reply: string;
  shouldListenFollowUp?: boolean;
  endedConversation?: boolean;
  audioBase64?: string | null;
  audioMimeType?: string;
}

export interface AgentTtsResponse {
  success: boolean;
  audioBase64: string | null;
  audioMimeType?: string;
  message?: string;
}

export interface AgentApiError {
  success: false;
  message: string;
}

export async function sendAgentChat({
  message,
  sessionId,
}: AgentChatRequest): Promise<AgentChatResponse> {
  const trimmedSessionId = sessionId?.trim();
  const payload: AgentChatRequest = trimmedSessionId
    ? { message, sessionId: trimmedSessionId }
    : { message };

  const { data } = await api.post<AgentChatResponse>("/api/agent/chat", payload);
  return data;
}

export async function sendAgentVoice({
  audioBase64,
  mimeType = "audio/wav",
  sessionId,
  includeAudio = true,
  voice,
}: AgentVoiceRequest): Promise<AgentVoiceResponse> {
  const trimmedSessionId = sessionId?.trim();
  const payload: AgentVoiceRequest = {
    audioBase64,
    mimeType,
    includeAudio,
    ...(trimmedSessionId ? { sessionId: trimmedSessionId } : {}),
    ...(voice ? { voice } : {}),
  };

  const { data } = await api.post<AgentVoiceResponse>("/api/agent/voice", payload);
  return data;
}

export async function synthesizeAgentTts(payload: {
  text: string;
  voice?: string;
}): Promise<AgentTtsResponse> {
  const { data } = await api.post<AgentTtsResponse>("/api/agent/tts", payload);
  return data;
}

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError<AgentApiError>(error)) {
    return (
      error.response?.data?.message ||
      error.message ||
      "Failed to reach agent API"
    );
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Unexpected error communicating with agent API";
}

export interface InstalledApp {
  Name: string;
  AppID: string;
}

export interface WorkspaceAction {
  name: string;
  target: string;
  args?: string[];
  delayAfterMs?: number;
}

export interface WorkspaceConfig {
  name: string;
  aliases?: string[];
  actions: WorkspaceAction[];
}

export type WorkspaceMap = Record<string, WorkspaceConfig>;

export type ConfigurableKeyName =
  | "NEBIUS_API_KEY"
  | "GROQ_API_KEY"
  | "GOOGLE_API_KEY"
  | "COHERE_API_KEY";

export interface MaskedKeyInfo {
  configured: boolean;
  masked: string;
}

export interface ServiceConfigResponse {
  success: boolean;
  nebiusModel: string;
  groqWhisperModel: string;
  keys: Record<ConfigurableKeyName, MaskedKeyInfo>;
  availableModels?: {
    nebius: string[];
    groqWhisper: string[];
  };
}

export interface UpdateServiceConfigRequest {
  nebiusModel?: string;
  groqWhisperModel?: string;
  keys?: Partial<Record<ConfigurableKeyName, string>>;
}

export async function getInstalledApps(): Promise<InstalledApp[]> {
  const { data } = await api.get<{
    status: number;
    allapps?: InstalledApp[];
    message?: string;
  }>("/api/service/getinsallapps");

  if (!Array.isArray(data.allapps)) {
    return [];
  }
  return data.allapps.filter((app) => Boolean(app?.Name && app?.AppID));
}

export async function getWorkspaces(): Promise<WorkspaceMap> {
  const { data } = await api.get<{
    success: boolean;
    workspaces: WorkspaceMap;
  }>("/api/service/workspaces");
  return data.workspaces ?? {};
}

export async function saveWorkspace(payload: {
  key?: string;
  name: string;
  aliases?: string[];
  actions: WorkspaceAction[];
}): Promise<{ key: string; workspace: WorkspaceConfig; workspaces: WorkspaceMap }> {
  const { data } = await api.post<{
    success: boolean;
    key: string;
    workspace: WorkspaceConfig;
    workspaces: WorkspaceMap;
  }>("/api/service/workspaces", payload);
  return {
    key: data.key,
    workspace: data.workspace,
    workspaces: data.workspaces,
  };
}

export async function deleteWorkspace(key: string): Promise<WorkspaceMap> {
  const { data } = await api.delete<{
    success: boolean;
    workspaces: WorkspaceMap;
  }>(`/api/service/workspaces/${encodeURIComponent(key)}`);
  return data.workspaces ?? {};
}

export async function openWorkspace(key: string): Promise<{
  success: boolean;
  message: string;
}> {
  const { data } = await api.post<{
    success: boolean;
    message: string;
  }>(`/api/service/workspaces/${encodeURIComponent(key)}/open`);
  return data;
}

export async function getServiceConfig(): Promise<ServiceConfigResponse> {
  const { data } = await api.get<ServiceConfigResponse>("/api/service/config");
  return data;
}

export async function updateServiceConfig(
  payload: UpdateServiceConfigRequest,
): Promise<ServiceConfigResponse> {
  const { data } = await api.put<ServiceConfigResponse>(
    "/api/service/config",
    payload,
  );
  return data;
}

export interface GoogleConnectionStatus {
  success: boolean;
  connected: boolean;
  configured: boolean;
  email?: string;
  redirectUri: string;
}

export async function getGoogleStatus(): Promise<GoogleConnectionStatus> {
  const { data } = await api.get<GoogleConnectionStatus>("/api/google/status");
  return data;
}

export async function getGoogleAuthUrl(): Promise<{
  success: boolean;
  url: string;
  redirectUri: string;
}> {
  const { data } = await api.get<{
    success: boolean;
    url: string;
    redirectUri: string;
  }>("/api/google/auth-url");
  return data;
}

export async function disconnectGoogleAccount(): Promise<void> {
  await api.delete("/api/google/disconnect");
}
