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
