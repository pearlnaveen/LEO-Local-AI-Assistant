import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import {
  Document,
  Memory,
  Task,
  AuditLog,
  PrivacyStatus,
  Settings,
  Tool,
  PendingApproval
} from '../types';
import { startListening, speakText, cancelSpeech } from '../services/voice';
import { sfx } from '../services/sound';
import {
  LayoutDashboard,
  MessageSquare,
  BookOpen,
  Brain,
  Wrench,
  ShieldCheck,
  Settings as SettingsIcon,
  Power,
  UploadCloud,
  Search,
  Trash2,
  Plus,
  ShieldAlert,
  Send,
  X,
  Mic,
  MicOff,
  Volume2,
  Minimize2,
  Zap
} from 'lucide-react';

export const Dashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'overview' | 'chat' | 'rag' | 'memory' | 'tools' | 'privacy' | 'settings'>('overview');

  // Dashboard Data State
  const [privacy, setPrivacy] = useState<PrivacyStatus | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [tools, setTools] = useState<Tool[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [health, setHealth] = useState<any>(null);

  // Form & Query State
  const [isListening, setIsListening] = useState(false);
  const stopListeningRef = useRef<(() => void) | null>(null);
  const [ragQuery, setRagQuery] = useState('');
  const [ragResults, setRagResults] = useState<any[]>([]);
  const [newMemoryContent, setNewMemoryContent] = useState('');
  const [newMemoryCategory, setNewMemoryCategory] = useState('preference');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<any[]>([
    { role: 'assistant', content: "Yo! Welcome to the **LEO Agent Control Center**! Spider-Sense is calm, systems operational. What's the mission today? 🕸️" }
  ]);
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = async () => {
    try {
      const [p, docs, mems, tks, logs, tls, pending, st, h] = await Promise.all([
        api.getPrivacyStatus().catch(() => null),
        api.getDocuments().catch(() => []),
        api.getMemories().catch(() => []),
        api.getTasks().catch(() => []),
        api.getAuditLogs().catch(() => []),
        api.getTools().catch(() => []),
        api.getPendingApprovals().catch(() => []),
        api.getSettings().catch(() => null),
        api.getHealth().catch(() => null)
      ]);

      if (p) setPrivacy(p);
      setDocuments(docs);
      setMemories(mems);
      setTasks(tks);
      setAuditLogs(logs);
      setTools(tls);
      setPendingApprovals(pending);
      if (st) setSettings(st);
      if (h) setHealth(h);
    } catch (e) {
      console.error('Failed to load dashboard data:', e);
    }
  };

  const handleTogglePrivacy = async (setting: string, currentVal: boolean) => {
    try {
      sfx.playThwip();
      await api.togglePrivacy(setting, !currentVal);
      const updated = await api.getPrivacyStatus();
      setPrivacy(updated);
      const logs = await api.getAuditLogs();
      setAuditLogs(logs);
    } catch (e) {
      console.error('Toggle error:', e);
    }
  };

  const handleToggleVoiceDictation = () => {
    cancelSpeech();
    if (isListening) {
      if (stopListeningRef.current) stopListeningRef.current();
      setIsListening(false);
      return;
    }

    setIsListening(true);
    sfx.playSense();
    const stopFn = startListening(
      (transcript) => setChatInput(transcript),
      () => setIsListening(false),
      () => setIsListening(false)
    );
    stopListeningRef.current = stopFn;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];
    try {
      sfx.playThwip();
      await api.uploadDocument(file);
      const docs = await api.getDocuments();
      setDocuments(docs);
    } catch (err: any) {
      alert(`Upload failed: ${err.message}`);
    }
  };

  const handleDeleteDoc = async (id: string) => {
    try {
      sfx.playThwip();
      await api.deleteDocument(id);
      setDocuments(documents.filter((d) => d.id !== id));
    } catch (e) {
      console.error(e);
    }
  };

  const handleSearchRAG = async () => {
    if (!ragQuery.trim()) return;
    try {
      sfx.playSense();
      const res = await api.searchRAG(ragQuery);
      setRagResults(res.results);
    } catch (e: any) {
      alert(`Search failed: ${e.message}`);
    }
  };

  const handleAddMemory = async () => {
    if (!newMemoryContent.trim()) return;
    try {
      sfx.playThwip();
      await api.addMemory(newMemoryContent, newMemoryCategory);
      setNewMemoryContent('');
      const mems = await api.getMemories();
      setMemories(mems);
    } catch (e: any) {
      alert(`Failed to add memory: ${e.message}`);
    }
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      sfx.playThwip();
      await api.deleteMemory(id);
      setMemories(memories.filter((m) => m.id !== id));
    } catch (e) {
      console.error(e);
    }
  };

  const handleAddTask = async () => {
    if (!newTaskTitle.trim()) return;
    try {
      sfx.playThwip();
      await api.createTask(newTaskTitle);
      setNewTaskTitle('');
      const tks = await api.getTasks();
      setTasks(tks);
    } catch (e: any) {
      alert(`Failed to add task: ${e.message}`);
    }
  };

  const handleDashboardChatSend = async () => {
    if (!chatInput.trim()) return;
    cancelSpeech();
    sfx.playThwip();
    const userText = chatInput;
    setChatInput('');
    const assistantIndex = chatMessages.length + 1;
    setChatMessages((prev) => [
      ...prev,
      { role: 'user', content: userText },
      { role: 'assistant', content: '', intent: '', tools: [] }
    ]);
    setChatLoading(true);

    try {
      await api.streamMessage(
        userText,
        (token) => {
          setChatMessages((prev) => {
            const next = [...prev];
            if (next.length > assistantIndex) {
              next[assistantIndex] = {
                ...next[assistantIndex],
                content: next[assistantIndex].content + token
              };
            }
            return next;
          });
        },
        (data) => {
          setChatMessages((prev) => {
            const next = [...prev];
            if (next.length > assistantIndex) {
              next[assistantIndex] = {
                ...next[assistantIndex],
                content: data.response || 'Done.',
                intent: data.intent,
                tools: data.selected_tools
              };
            }
            return next;
          });
        },
        async (err) => {
          try {
            const res = await api.sendMessage(userText);
            setChatMessages((prev) => {
              const next = [...prev];
              if (next.length > assistantIndex) {
                next[assistantIndex] = {
                  role: 'assistant',
                  content: res.response || res.error || 'Done.',
                  intent: res.intent,
                  tools: res.selected_tools
                };
              }
              return next;
            });
          } catch (fallbackErr: any) {
            setChatMessages((prev) => {
              const next = [...prev];
              if (next.length > assistantIndex) {
                next[assistantIndex] = {
                  role: 'assistant',
                  content: `Error: ${fallbackErr.message || err.message}`
                };
              }
              return next;
            });
          }
        }
      );
    } catch (e: any) {
      setChatMessages((prev) => [
        ...prev.slice(0, -1),
        { role: 'assistant', content: `Error: ${e.message}` }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const returnToWidget = () => {
    if ((window as any).electronAPI) {
      (window as any).electronAPI.toggleWidgetMode('widget');
    } else {
      window.location.search = '?view=widget';
    }
  };

  const isLeoActive = privacy?.leo_active ?? true;

  return (
    <div className="web-mesh-bg text-black min-h-screen flex flex-col p-2 sm:p-4 font-body selection:bg-[#FFD200]">
      
      {/* Marvel-Style Top Header Ribbon */}
      <div className="bg-[#FFD200] border-4 border-black comic-shadow flex items-center justify-between px-3 py-1.5 font-action text-xs font-black uppercase tracking-wider mb-3 shrink-0">
        <div className="flex items-center gap-2">
          <span className="bg-black text-white px-2 py-0.5 transform -skew-x-12">MARVEL GROUP</span>
          <span className="hidden sm:inline font-comic text-base tracking-widest text-black">THE AMAZING LEO AGENT // ISSUE #42</span>
          <span className="text-[#E22633] font-black">&bull; 25¢ ORIG.</span>
        </div>

        <div className="flex items-center gap-3">
          {/* LEO SENSE Alert Beacon */}
          <div
            onClick={() => sfx.playSense()}
            className="flex items-center gap-1 px-2.5 py-0.5 bg-black text-[#FFD200] border border-black cursor-pointer rounded"
          >
            <Zap size={14} className="text-[#FFD200]" />
            <span className="text-[11px] font-comic tracking-widest uppercase">
              LEO-SENSE: CALM
            </span>
          </div>

          {/* Master Active Switch */}
          <button
            onClick={() => handleTogglePrivacy('leo_active', isLeoActive)}
            className="px-3 py-0.5 font-comic text-xs border-2 border-black comic-shadow-sm flex items-center gap-1"
            style={{ backgroundColor: isLeoActive ? '#10b981' : '#E22633', color: '#fff' }}
          >
            <Power size={12} />
            LEO: {isLeoActive ? 'ACTIVE' : 'OFF'}
          </button>

          {/* Minimize Back to Widget View */}
          <button
            onClick={returnToWidget}
            className="comic-btn-hover px-3 py-0.5 bg-white text-black border-2 border-black comic-shadow-sm font-comic text-xs flex items-center gap-1"
          >
            <Minimize2 size={13} />
            <span>WIDGET VIEW</span>
          </button>
        </div>
      </div>

      {/* Main Comic Dashboard Shell */}
      <div className="bg-[#FDFCF7] border-4 border-black comic-shadow-lg flex flex-1 relative overflow-hidden rounded-sm">
        
        {/* Halftone Dot Grid Overlay */}
        <div className="benday-pattern absolute inset-0 pointer-events-none opacity-40 z-0" />

        {/* Sidebar Navigation */}
        <div className="w-64 bg-[#E22633] border-r-4 border-black p-3 flex flex-col justify-between z-10 relative shrink-0">
          <div>
            {/* Header Brand */}
            <div className="flex items-center gap-2.5 pb-3 border-b-3 border-black mb-3">
              <div className="w-10 h-10 bg-[#FFD200] border-2 border-black comic-shadow-sm flex items-center justify-center rounded-full overflow-hidden shrink-0">
                <svg className="w-8 h-8 text-[#E22633]" viewBox="0 0 100 100" fill="currentColor">
                  <path d="M50 8 C25 8 12 30 12 60 C12 85 36 96 50 96 C64 96 88 85 88 60 C88 30 75 8 50 8 Z" fill="#E22633" stroke="#000" strokeWidth="5" />
                  <path d="M26 40 C34 40 45 48 44 64 C35 63 24 55 26 40 Z" fill="#FFF" stroke="#000" strokeWidth="4" />
                  <path d="M74 40 C66 40 55 48 56 64 C65 63 76 55 74 40 Z" fill="#FFF" stroke="#000" strokeWidth="4" />
                </svg>
              </div>
              <div>
                <h2 className="font-comic text-xl text-white tracking-wider filter drop-shadow-[1.5px_1.5px_0px_#000] leading-none">
                  LEO DASHBOARD
                </h2>
                <div className="font-action text-[9px] text-yellow-200 font-bold uppercase tracking-widest mt-0.5">
                  CONTEXT & PRIVACY HUB
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <nav className="space-y-2">
              {[
                { id: 'overview', label: 'OVERVIEW', icon: LayoutDashboard },
                { id: 'chat', label: 'CHAT ASSISTANT', icon: MessageSquare },
                { id: 'rag', label: 'KNOWLEDGE BASE', icon: BookOpen },
                { id: 'memory', label: 'MEMORY STORE', icon: Brain },
                { id: 'tools', label: 'TOOL ACTIVITY', icon: Wrench, badge: pendingApprovals.length },
                { id: 'privacy', label: 'PRIVACY HUB', icon: ShieldCheck },
                { id: 'settings', label: 'SETTINGS', icon: SettingsIcon }
              ].map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      sfx.playThwip();
                      setActiveTab(item.id as any);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 border-3 border-black comic-shadow-sm font-comic tracking-wider text-sm transition uppercase text-left ${
                      isActive
                        ? 'bg-[#FFD200] text-black font-black translate-x-1'
                        : 'bg-white hover:bg-yellow-100 text-black'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon size={16} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge ? (
                      <span className="bg-[#E22633] text-white border border-black px-1.5 py-0.2 font-comic text-xs">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Footer Badge */}
          <div className="pt-3 border-t-3 border-black text-center">
            <div className="bg-[#FFD200] border-2 border-black p-1.5 comic-shadow-sm font-action font-black text-[10px] text-black uppercase">
              STATUS: {isLeoActive ? 'ONLINE 🕸️' : 'OFFLINE ⚠️'}
            </div>
          </div>
        </div>

        {/* Main Section Content Container */}
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto z-10 relative space-y-5">
          
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow benday-red-dots">
                <h1 className="font-comic text-2xl text-black tracking-wider uppercase filter drop-shadow-[1px_1px_0px_#fff]">
                  ⚡ SYSTEM OVERVIEW & METRICS
                </h1>
                <p className="font-body text-xs font-bold text-black mt-0.5">
                  Monitor desktop AI status, indexed knowledge sources, active memories, and tool registry.
                </p>
              </div>

              {/* Top Metrics Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border-3 border-black p-4 comic-shadow">
                  <div className="font-action font-black text-xs text-zinc-600 uppercase">INDEXED RAG DOCS</div>
                  <div className="font-comic text-4xl text-[#E22633] mt-1">{documents.length}</div>
                  <div className="font-body text-xs text-zinc-500 font-bold mt-1">Knowledge files ready</div>
                </div>

                <div className="bg-white border-3 border-black p-4 comic-shadow">
                  <div className="font-action font-black text-xs text-zinc-600 uppercase">LONG-TERM MEMORIES</div>
                  <div className="font-comic text-4xl text-[#1358C8] mt-1">{memories.length}</div>
                  <div className="font-body text-xs text-zinc-500 font-bold mt-1">User facts & goals</div>
                </div>

                <div className="bg-white border-3 border-black p-4 comic-shadow">
                  <div className="font-action font-black text-xs text-zinc-600 uppercase">REGISTERED TOOLS</div>
                  <div className="font-comic text-4xl text-[#10b981] mt-1">{tools.length}</div>
                  <div className="font-body text-xs text-zinc-500 font-bold mt-1">Automation routines</div>
                </div>

                <div className="bg-white border-3 border-black p-4 comic-shadow">
                  <div className="font-action font-black text-xs text-zinc-600 uppercase">AI ENGINE PROVIDER</div>
                  <div className="font-comic text-xl text-black mt-2">
                    {health?.active_provider === 'ollama' ? '🦙 OLLAMA LOCAL' : '⚡ HEURISTIC LOCAL'}
                  </div>
                  <div className="font-body text-xs text-green-700 font-bold mt-1">
                    {health?.ollama_available ? 'Ollama Online' : 'Local Fallback Ready'}
                  </div>
                </div>
              </div>

              {/* Security & Action Items Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-[#FFD200] border-3 border-black p-4 comic-shadow">
                  <h3 className="font-comic text-xl text-black uppercase tracking-wider mb-2">
                    🛡️ PRIVACY PHILOSOPHY
                  </h3>
                  <blockquote className="border-l-4 border-black pl-3 font-body font-bold text-sm italic text-black my-2">
                    "Leo doesn't watch you. Leo waits for you."
                  </blockquote>
                  <p className="font-body text-xs font-bold text-black leading-relaxed">
                    Leo is built from the ground up with strict privacy controls. Screen context, microphone audio, and system tools execution only trigger when explicitly called.
                  </p>
                </div>

                <div className="bg-white border-3 border-black p-4 comic-shadow">
                  <h3 className="font-comic text-xl text-black uppercase tracking-wider mb-2">
                    📝 ACTIVE ACTION ITEMS & TASKS
                  </h3>
                  <div className="flex gap-2 mb-3">
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      placeholder="Add a hero task..."
                      className="flex-1 bg-white border-2 border-black font-bold px-3 py-1.5 text-xs outline-none focus:bg-yellow-50"
                    />
                    <button
                      onClick={handleAddTask}
                      className="comic-btn-hover bg-[#E22633] text-white border-2 border-black px-3 py-1.5 font-comic text-sm uppercase"
                    >
                      ADD
                    </button>
                  </div>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {tasks.length === 0 ? (
                      <div className="font-body text-xs text-zinc-500 font-bold">No active tasks logged yet.</div>
                    ) : (
                      tasks.map((t) => (
                        <div key={t.id} className="flex items-center justify-between bg-[#E9ECF2] border-2 border-black p-2 text-xs font-bold">
                          <span>{t.title}</span>
                          <span className="bg-[#FFD200] text-black border border-black px-1.5 font-comic text-[10px]">{t.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: CHAT ASSISTANT */}
          {activeTab === 'chat' && (
            <div className="space-y-4 flex flex-col h-full">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow flex items-center justify-between">
                <div>
                  <h1 className="font-comic text-2xl text-black tracking-wider uppercase">
                    💬 EXPANDED AGENT CHAT COMMAND CENTER
                  </h1>
                  <p className="font-body text-xs font-bold text-black">
                    Full workspace chat window with tool execution and speech dictation.
                  </p>
                </div>
              </div>

              {/* Chat Container */}
              <div className="bg-white border-3 border-black comic-shadow flex-1 flex flex-col p-3 min-h-[440px]">
                <div className="flex-1 overflow-y-auto space-y-3 pr-2">
                  {chatMessages.map((m, idx) => (
                    <div
                      key={idx}
                      className={`flex flex-col gap-1 max-w-[85%] ${m.role === 'user' ? 'ml-auto items-end' : 'items-start'}`}
                    >
                      <div className={`font-comic text-xs font-bold ${m.role === 'user' ? 'text-[#E22633]' : 'text-[#1358C8]'}`}>
                        {m.role === 'user' ? 'YOU (HERO IN TRAINING)' : 'LEO (DESKTOP AI AGENT)'}
                      </div>
                      <div
                        className={`border-3 border-black font-body text-sm font-bold p-3 comic-shadow ${
                          m.role === 'user' ? 'bg-[#E22633] text-white speech-tail-right rounded-xl' : 'bg-white text-black speech-tail-left rounded-xl'
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="whitespace-pre-wrap">{m.content}</div>
                          {m.role !== 'user' && (
                            <button onClick={() => speakText(m.content)} className="text-black hover:text-red-600">
                              <Volume2 size={14} />
                            </button>
                          )}
                        </div>
                        {m.intent && (
                          <div className="mt-2 text-[10px] font-action font-black border-t border-black/30 pt-1">
                            INTENT: {m.intent} {m.tools?.length > 0 && `| TOOLS: ${m.tools.join(', ')}`}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="bg-[#FFD200] border-2 border-black px-3 py-1 font-comic text-xs uppercase inline-block">
                      LEO IS SLINGING A RESPONSE...
                    </div>
                  )}
                </div>

                {/* Input Bar */}
                <div className="flex gap-2 mt-3 pt-3 border-t-3 border-black">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleDashboardChatSend()}
                    placeholder="Type your hero query to Leo..."
                    className="flex-1 bg-white border-3 border-black font-bold text-sm px-3 py-2 outline-none focus:bg-yellow-50 comic-shadow-sm"
                  />
                  <button
                    onClick={handleToggleVoiceDictation}
                    className={`p-2 border-3 border-black comic-shadow-sm font-bold ${isListening ? 'bg-red-500 text-white' : 'bg-white text-black'}`}
                  >
                    {isListening ? <MicOff size={16} /> : <Mic size={16} />}
                  </button>
                  <button
                    onClick={handleDashboardChatSend}
                    className="comic-btn-hover bg-[#E22633] text-white border-3 border-black px-4 py-2 font-comic text-lg tracking-wider comic-shadow-sm uppercase flex items-center gap-1"
                  >
                    <span>THWIP!</span>
                    <Send size={14} />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: KNOWLEDGE BASE (RAG) */}
          {activeTab === 'rag' && (
            <div className="space-y-4">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow">
                <h1 className="font-comic text-2xl text-black tracking-wider uppercase">
                  📚 RAG KNOWLEDGE BASE & VECTOR INDEX
                </h1>
                <p className="font-body text-xs font-bold text-black">
                  Upload PDF, TXT, or MD documents to index into Leo's local semantic memory.
                </p>
              </div>

              {/* Upload Dropzone Card */}
              <div className="bg-white border-3 border-black p-5 comic-shadow text-center benday-blue-dots">
                <UploadCloud size={44} className="text-[#1358C8] mx-auto mb-2" />
                <h3 className="font-comic text-xl text-black uppercase">UPLOAD KNOWLEDGE FILES</h3>
                <p className="font-body text-xs font-bold text-zinc-600 mb-3">Supports PDF, TXT, MD format.</p>
                <label className="comic-btn-hover inline-flex items-center gap-2 bg-[#FFD200] text-black border-3 border-black px-4 py-2 font-comic text-sm uppercase cursor-pointer comic-shadow-sm">
                  <UploadCloud size={16} /> CHOOSE FILE
                  <input type="file" accept=".pdf,.txt,.md" onChange={handleFileUpload} className="hidden" />
                </label>
              </div>

              {/* Vector Search Tester */}
              <div className="bg-white border-3 border-black p-4 comic-shadow">
                <h3 className="font-comic text-lg text-black uppercase mb-2">🔍 SEMANTIC VECTOR SEARCH TESTER</h3>
                <div className="flex gap-2 mb-3">
                  <input
                    type="text"
                    value={ragQuery}
                    onChange={(e) => setRagQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSearchRAG()}
                    placeholder="Search indexed knowledge..."
                    className="flex-1 bg-white border-2 border-black font-bold text-xs px-3 py-2 outline-none focus:bg-yellow-50"
                  />
                  <button
                    onClick={handleSearchRAG}
                    className="comic-btn-hover bg-[#1358C8] text-white border-2 border-black px-4 py-2 font-comic text-sm uppercase"
                  >
                    SEARCH
                  </button>
                </div>

                {ragResults.length > 0 && (
                  <div className="space-y-2 mt-2">
                    {ragResults.map((r, idx) => (
                      <div key={idx} className="bg-[#E9ECF2] border-2 border-black p-3 text-xs font-bold">
                        <div className="font-action font-black text-[10px] text-[#1358C8]">
                          SCORE: {(r.score * 100).toFixed(1)}% | FILE: {r.filename} (CHUNK #{r.chunk_index})
                        </div>
                        <div className="mt-1">{r.content}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Document List Table */}
              <div className="bg-white border-3 border-black p-4 comic-shadow">
                <h3 className="font-comic text-lg text-black uppercase mb-3">INDEXED DOCUMENTS ({documents.length})</h3>
                <table className="w-full text-left font-body text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#FFD200] border-2 border-black font-comic text-sm">
                      <th className="p-2 border-r-2 border-black">FILENAME</th>
                      <th className="p-2 border-r-2 border-black">TYPE</th>
                      <th className="p-2 border-r-2 border-black">CHUNKS</th>
                      <th className="p-2 border-r-2 border-black">STATUS</th>
                      <th className="p-2 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((doc) => (
                      <tr key={doc.id} className="border-b-2 border-black font-bold">
                        <td className="p-2 border-r-2 border-black">{doc.filename}</td>
                        <td className="p-2 border-r-2 border-black uppercase">{doc.file_type}</td>
                        <td className="p-2 border-r-2 border-black">{doc.chunks_count} chunks</td>
                        <td className="p-2 border-r-2 border-black">
                          <span className="bg-green-300 text-black border border-black px-1.5 font-comic text-[10px]">INDEXED</span>
                        </td>
                        <td className="p-2 text-right">
                          <button onClick={() => handleDeleteDoc(doc.id)} className="text-red-600 hover:text-black">
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: MEMORY STORE */}
          {activeTab === 'memory' && (
            <div className="space-y-4">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow">
                <h1 className="font-comic text-2xl text-black tracking-wider uppercase">
                  🧠 LONG-TERM MEMORY STORE
                </h1>
                <p className="font-body text-xs font-bold text-black">
                  Manage persistent user facts, goals, and preferences across sessions.
                </p>
              </div>

              {/* Add Memory Form */}
              <div className="bg-white border-3 border-black p-3 comic-shadow flex gap-2 items-center">
                <select
                  value={newMemoryCategory}
                  onChange={(e) => setNewMemoryCategory(e.target.value)}
                  className="bg-white border-2 border-black font-bold text-xs p-2 outline-none"
                >
                  <option value="preference">PREFERENCE</option>
                  <option value="goal">GOAL</option>
                  <option value="fact">FACT</option>
                </select>
                <input
                  type="text"
                  value={newMemoryContent}
                  onChange={(e) => setNewMemoryContent(e.target.value)}
                  placeholder="Enter memory content..."
                  className="flex-1 bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                />
                <button
                  onClick={handleAddMemory}
                  className="comic-btn-hover bg-[#E22633] text-white border-2 border-black px-4 py-2 font-comic text-sm uppercase flex items-center gap-1"
                >
                  <Plus size={14} /> ADD
                </button>
              </div>

              {/* Memory Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {memories.map((m) => (
                  <div key={m.id} className="bg-white border-3 border-black p-3 comic-shadow flex justify-between items-start">
                    <div>
                      <span className="bg-[#FFD200] text-black border border-black px-1.5 font-comic text-[10px] uppercase">
                        {m.category}
                      </span>
                      <p className="font-body text-xs font-bold text-black mt-2 leading-relaxed">{m.content}</p>
                    </div>
                    <button onClick={() => handleDeleteMemory(m.id)} className="text-zinc-400 hover:text-red-600">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: TOOL ACTIVITY */}
          {activeTab === 'tools' && (
            <div className="space-y-4">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow">
                <h1 className="font-comic text-2xl text-black tracking-wider uppercase">
                  🛠️ TOOL REGISTRY & APPROVALS
                </h1>
                <p className="font-body text-xs font-bold text-black">
                  Security permissions and execution logs for system agent tools.
                </p>
              </div>

              {/* Registered Tools Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {tools.map((t) => (
                  <div key={t.name} className="bg-white border-3 border-black p-4 comic-shadow">
                    <div className="flex justify-between items-center">
                      <h3 className="font-comic text-lg text-black uppercase">{t.name}</h3>
                      <span
                        className={`border border-black px-2 py-0.5 font-comic text-xs uppercase ${
                          t.permission_level === 'HIGH' ? 'bg-red-500 text-white' : 'bg-green-400 text-black'
                        }`}
                      >
                        {t.permission_level} RISK
                      </span>
                    </div>
                    <p className="font-body text-xs font-bold text-zinc-700 mt-2">{t.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 6: PRIVACY CONTROL */}
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow">
                <h1 className="font-comic text-2xl text-black tracking-wider uppercase">
                  🛡️ PRIVACY & SECURITY CONTROL HUB
                </h1>
                <p className="font-body text-xs font-bold text-black">
                  Configure permission gates for desktop context, microphone audio, and RAG search.
                </p>
              </div>

              {/* Master Toggles Grid */}
              {privacy && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {[
                    { key: 'leo_active', title: 'Leo Active State', desc: 'Master switch. When OFF, all context endpoints return 403 Forbidden.' },
                    { key: 'screen_capture', title: 'Desktop Screen Capture', desc: 'Allow screenshot context collection on demand.' },
                    { key: 'microphone', title: 'Microphone Audio Input', desc: 'Voice dictation & audio recording permissions.' },
                    { key: 'rag', title: 'RAG Knowledge Indexing', desc: 'Enable semantic search indexing on local documents.' },
                    { key: 'web_search', title: 'Web Search Tool', desc: 'Allow online queries via DuckDuckGo search.' }
                  ].map((item) => {
                    const val = (privacy as any)[
                      item.key === 'screen_capture'
                        ? 'screen_capture_allowed'
                        : item.key === 'microphone'
                        ? 'microphone_allowed'
                        : item.key === 'rag'
                        ? 'rag_indexing_allowed'
                        : item.key === 'web_search'
                        ? 'web_search_allowed'
                        : 'leo_active'
                    ];
                    return (
                      <div key={item.key} className="bg-white border-3 border-black p-4 comic-shadow flex justify-between items-center">
                        <div>
                          <h3 className="font-comic text-base text-black uppercase">{item.title}</h3>
                          <p className="font-body text-xs font-bold text-zinc-600 mt-1">{item.desc}</p>
                        </div>
                        <button
                          onClick={() => handleTogglePrivacy(item.key, val)}
                          className={`comic-btn-hover px-3 py-1 font-comic text-xs border-2 border-black uppercase shrink-0 ${
                            val ? 'bg-green-500 text-white' : 'bg-red-500 text-white'
                          }`}
                        >
                          {val ? 'ENABLED' : 'DISABLED'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 7: SETTINGS */}
          {activeTab === 'settings' && (
            <div className="space-y-4">
              <div className="bg-[#FFD200] border-3 border-black p-3 comic-shadow">
                <h1 className="font-comic text-2xl text-black tracking-wider uppercase">
                  ⚙️ SYSTEM SETTINGS & CONFIGURATION
                </h1>
                <p className="font-body text-xs font-bold text-black">
                  Configure local Ollama provider URL, model selection, and hotkey preferences.
                </p>
              </div>

              <div className="bg-white border-3 border-black p-5 comic-shadow space-y-4 max-w-xl">
                <div>
                  <label className="font-comic text-sm text-black uppercase block mb-1">OLLAMA BASE URL</label>
                  <input
                    type="text"
                    value={settings?.ollama_base_url || 'http://localhost:11434'}
                    onChange={(e) => setSettings({ ...settings!, ollama_base_url: e.target.value })}
                    className="w-full bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                  />
                </div>

                <div>
                  <label className="font-comic text-sm text-black uppercase block mb-1">OLLAMA MODEL CHOICE</label>
                  <input
                    type="text"
                    value={settings?.ollama_model || 'llama3.2'}
                    onChange={(e) => setSettings({ ...settings!, ollama_model: e.target.value })}
                    className="w-full bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                  />
                </div>

                <div>
                  <label className="font-comic text-sm text-black uppercase block mb-1">GLOBAL DESKTOP HOTKEY</label>
                  <input
                    type="text"
                    value={settings?.global_shortcut || 'Ctrl+Space'}
                    readOnly
                    className="w-full bg-[#E9ECF2] border-2 border-black font-bold text-xs p-2 text-zinc-500"
                  />
                </div>

                <div className="border-t-2 border-black pt-3">
                  <h3 className="font-comic text-base text-black uppercase mb-1">📬 EMAIL & INBOX INTEGRATION (IMAP)</h3>
                  <p className="font-body text-xs text-zinc-600 mb-3">
                    Connect your email (Gmail, Outlook, Yahoo, or custom IMAP) so Leo can check actual unread messages in real-time.
                  </p>

                  <div className="space-y-3">
                    <div>
                      <label className="font-comic text-xs text-black uppercase block mb-1">IMAP SERVER (e.g. imap.gmail.com)</label>
                      <input
                        type="text"
                        placeholder="imap.gmail.com"
                        value={settings?.email_imap_server || ''}
                        onChange={(e) => setSettings({ ...settings!, email_imap_server: e.target.value })}
                        className="w-full bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="font-comic text-xs text-black uppercase block mb-1">PORT</label>
                        <input
                          type="text"
                          placeholder="993"
                          value={settings?.email_port || '993'}
                          onChange={(e) => setSettings({ ...settings!, email_port: e.target.value })}
                          className="w-full bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                        />
                      </div>
                      <div>
                        <label className="font-comic text-xs text-black uppercase block mb-1">EMAIL ADDRESS</label>
                        <input
                          type="text"
                          placeholder="your.email@gmail.com"
                          value={settings?.email_user || ''}
                          onChange={(e) => setSettings({ ...settings!, email_user: e.target.value })}
                          className="w-full bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="font-comic text-xs text-black uppercase block mb-1">APP PASSWORD / AUTH TOKEN</label>
                      <input
                        type="password"
                        placeholder="••••••••••••••••"
                        value={settings?.email_password || ''}
                        onChange={(e) => setSettings({ ...settings!, email_password: e.target.value })}
                        className="w-full bg-white border-2 border-black font-bold text-xs p-2 outline-none focus:bg-yellow-50"
                      />
                    </div>
                  </div>
                </div>

                <button
                  onClick={async () => {
                    if (!settings) return;
                    sfx.playThwip();
                    try {
                      await Promise.all([
                        api.updateSetting('ollama_base_url', settings.ollama_base_url || 'http://localhost:11434'),
                        api.updateSetting('ollama_model', settings.ollama_model || 'llama3.2'),
                        api.updateSetting('email_imap_server', settings.email_imap_server || ''),
                        api.updateSetting('email_port', settings.email_port || '993'),
                        api.updateSetting('email_user', settings.email_user || ''),
                        api.updateSetting('email_password', settings.email_password || '')
                      ]);
                      alert('Settings saved successfully!');
                    } catch (e: any) {
                      alert(`Failed to save settings: ${e.message}`);
                    }
                  }}
                  className="bg-[#E22633] text-white border-2 border-black px-4 py-2 font-action text-xs font-black uppercase tracking-wider comic-shadow hover:bg-[#9B131E]"
                >
                  SAVE ALL SETTINGS
                </button>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
