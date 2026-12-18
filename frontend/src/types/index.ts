export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  timestamp?: string;
  tool_outputs?: Array<{
    tool: string;
    status: string;
    result?: any;
    error?: string;
    approval_token?: string;
    message?: string;
  }>;
}

export interface Tool {
  name: string;
  description: string;
  permission_level: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface PendingApproval {
  token: string;
  tool_name: string;
  created_at: string;
  status: string;
}

export interface Document {
  id: string;
  filename: string;
  file_type: string;
  file_size: number;
  chunks_count: number;
  is_indexed: boolean;
  created_at?: string;
}

export interface Memory {
  id: string;
  category: string;
  content: string;
  source?: string;
  created_at?: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: 'pending' | 'in_progress' | 'completed';
  created_at?: string;
  completed_at?: string;
}

export interface AuditLog {
  id: number;
  timestamp: string;
  action: string;
  details: string;
}

export interface PrivacyStatus {
  leo_active: boolean;
  screen_capture_allowed: boolean;
  microphone_allowed: boolean;
  rag_indexing_allowed: boolean;
  web_search_allowed: boolean;
}

export interface Settings {
  ollama_base_url: string;
  ollama_model: string;
  global_shortcut: string;
  theme: 'spellbook' | 'glassmorphism' | string;
  auto_speak?: boolean;
  email_imap_server?: string;
  email_port?: string;
  email_user?: string;
  email_password?: string;
  email_webmail_url?: string;
}
