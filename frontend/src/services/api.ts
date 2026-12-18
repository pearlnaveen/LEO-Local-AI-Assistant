import {
  Message,
  Tool,
  PendingApproval,
  Document,
  Memory,
  Task,
  AuditLog,
  PrivacyStatus,
  Settings
} from '../types';

const API_BASE = 'http://127.0.0.1:8000/api';

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${endpoint}`;
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {})
    },
    ...options
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(errData.detail || `HTTP Error ${res.status}`);
  }

  return res.json();
}

export const api = {
  // Health
  getHealth: () => request<{ status: string; ollama_available: boolean; active_provider: string }>('/health'),

  // Privacy & Master State
  getPrivacyStatus: () => request<PrivacyStatus>('/privacy/status'),
  togglePrivacy: (setting: string, enabled: boolean) =>
    request<{ status: string }>('/privacy/toggle', {
      method: 'POST',
      body: JSON.stringify({ setting, enabled })
    }),
  getAuditLogs: () => request<AuditLog[]>('/privacy/audit'),

  // Voice & Audio
  transcribeAudio: async (audioBlob: Blob): Promise<{ status: string; transcription: string; message?: string }> => {
    const formData = new FormData();
    formData.append('file', audioBlob, 'recording.wav');
    const res = await fetch(`${API_BASE}/voice/transcribe`, {
      method: 'POST',
      body: formData
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || 'Voice transcription failed');
    }
    return res.json();
  },

  // Chat & Agent
  sendMessage: (message: string, context?: any, session_id: string = 'default') =>
    request<{
      session_id: string;
      intent: string;
      selected_tools: string[];
      tool_outputs: any[];
      response: string;
      error?: string;
    }>('/chat', {
      method: 'POST',
      body: JSON.stringify({ message, context, session_id })
    }),

  streamMessage: async (
    message: string,
    onToken: (token: string) => void,
    onDone: (data: { response: string; tool_outputs?: any[]; intent?: string; selected_tools?: string[] }) => void,
    onError?: (err: Error) => void,
    context?: any,
    session_id: string = 'default'
  ) => {
    try {
      const res = await fetch(`${API_BASE}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ message, context, session_id })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(errData.detail || `HTTP Error ${res.status}`);
      }

      if (!res.body) {
        throw new Error('Streaming response body not supported');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulatedResponse = '';
      let finalData: any = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const jsonStr = trimmed.slice(6);
            try {
              const data = JSON.parse(jsonStr);
              if (data.type === 'token') {
                accumulatedResponse += data.content;
                onToken(data.content);
              } else if (data.type === 'done') {
                finalData = data;
              }
            } catch (e) {
              // ignore parse errors on malformed lines
            }
          }
        }
      }

      onDone({
        response: finalData?.response || accumulatedResponse,
        tool_outputs: finalData?.tool_outputs || [],
        intent: finalData?.intent || 'general_chat',
        selected_tools: finalData?.selected_tools || []
      });
    } catch (err: any) {
      if (onError) onError(err);
      else throw err;
    }
  },

  // Tools
  getTools: () => request<Tool[]>('/tools'),
  executeTool: (tool_name: string, args: any = {}) =>
    request<{ status: string; result?: any; approval_token?: string; message?: string }>('/tools/execute', {
      method: 'POST',
      body: JSON.stringify({ tool_name, args })
    }),
  confirmTool: (token: string, action: 'approve' | 'reject') =>
    request<{ status: string; token: string }>('/tools/confirm', {
      method: 'POST',
      body: JSON.stringify({ token, action })
    }),
  getPendingApprovals: () => request<PendingApproval[]>('/tools/pending'),

  // Context Capture
  captureContext: (capture_type: 'window' | 'selection' | 'screenshot' | 'all' = 'all') =>
    request<{ status: string; context: any }>('/context/capture', {
      method: 'POST',
      body: JSON.stringify({ capture_type })
    }),

  // Memory
  getMemories: () => request<Memory[]>('/memory'),
  addMemory: (content: string, category: string = 'preference') =>
    request<{ status: string; memory: Memory }>('/memory', {
      method: 'POST',
      body: JSON.stringify({ content, category })
    }),
  deleteMemory: (id: string) => request<{ status: string }>(`/memory/${id}`, { method: 'DELETE' }),

  // Documents & RAG
  getDocuments: () => request<Document[]>('/documents'),
  uploadDocument: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/documents/upload`, {
      method: 'POST',
      body: formData
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      throw new Error(err.detail || 'Upload failed');
    }
    return res.json();
  },
  deleteDocument: (id: string) => request<{ status: string }>(`/documents/${id}`, { method: 'DELETE' }),
  searchRAG: (query: string, top_k: number = 3) =>
    request<{ query: string; results: any[]; count: number }>('/rag/search', {
      method: 'POST',
      body: JSON.stringify({ query, top_k })
    }),
  getRAGStats: () => request<{ total_documents: number; total_chunks: number; storage_mode: string }>('/rag/stats'),

  // Tasks
  getTasks: () => request<Task[]>('/tasks'),
  createTask: (title: string, description?: string) =>
    request<Task>('/tasks', {
      method: 'POST',
      body: JSON.stringify({ title, description })
    }),
  updateTask: (id: string, fields: Partial<Task>) =>
    request<Task>(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(fields)
    }),
  deleteTask: (id: string) => request<{ status: string }>(`/tasks/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request<Settings>('/settings'),
  updateSetting: (key: string, value: string) =>
    request<{ status: string; key: string; value: string }>('/settings', {
      method: 'POST',
      body: JSON.stringify({ key, value })
    })
};
