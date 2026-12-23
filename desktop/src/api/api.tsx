import axios, { type AxiosInstance } from "axios";

export const api: AxiosInstance = axios.create({
  baseURL: "http://localhost:5001",
  timeout: 60000,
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
}

export interface AgentVoiceRequest {
  audioBase64: string;
  mimeType?: string;
  sessionId?: string;
}

export interface AgentVoiceResponse {
  success: boolean;
  sessionId: string;
  transcript: string;
  reply: string;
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
}: AgentVoiceRequest): Promise<AgentVoiceResponse> {
  const trimmedSessionId = sessionId?.trim();
  const payload: AgentVoiceRequest = trimmedSessionId
    ? { audioBase64, mimeType, sessionId: trimmedSessionId }
    : { audioBase64, mimeType };

  const { data } = await api.post<AgentVoiceResponse>("/api/agent/voice", payload);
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
