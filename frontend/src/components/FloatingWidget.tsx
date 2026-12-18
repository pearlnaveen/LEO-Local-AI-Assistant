import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { Message, PrivacyStatus } from '../types';
import { startListening, speakText, cancelSpeech } from '../services/voice';
import { sfx } from '../services/sound';
import {
  Sparkles,
  Power,
  Maximize2,
  X,
  Send,
  ShieldAlert,
  CheckCircle,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Camera,
  Zap,
  Radio
} from 'lucide-react';

export const FloatingWidget: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: '1',
      role: 'assistant',
      content: "Yo! **LEO** online and ready for action! Spider-Sense is calm, systems primed. What's the mission today? 🕸️"
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [privacy, setPrivacy] = useState<PrivacyStatus | null>(null);
  const [activeContext, setActiveContext] = useState<any>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [leoSense, setLeoSense] = useState<'CALM' | 'TINGLING'>('CALM');
  const [fxBurst, setFxBurst] = useState<{ id: number; word: string; x: number; y: number; color: string } | null>(null);

  const stopListeningRef = useRef<(() => void) | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchPrivacyState();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 's')) {
        cancelSpeech();
      } else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        handleToggleVoiceDictation();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    if ((window as any).electronAPI?.onHotkeyTriggered) {
      (window as any).electronAPI.onHotkeyTriggered((_: any, data: any) => {
        if (data?.action === 'stop-speech') {
          cancelSpeech();
        } else if (data?.action === 'toggle-mic') {
          handleToggleVoiceDictation();
        }
      });
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, isListening]);

  const fetchPrivacyState = async () => {
    try {
      const status = await api.getPrivacyStatus();
      setPrivacy(status);
    } catch (e) {
      console.error('Failed to fetch privacy status:', e);
    }
  };

  const handleToggleLeoState = async () => {
    if (!privacy) return;
    const newState = !privacy.leo_active;
    try {
      await api.togglePrivacy('leo_active', newState);
      setPrivacy({ ...privacy, leo_active: newState });
    } catch (e) {
      console.error('Toggle error:', e);
    }
  };

  const handleToggleSound = () => {
    const active = sfx.toggleSound();
    setSoundEnabled(active);
    if (active) sfx.playThwip();
  };

  const triggerComicBurst = (wordOverride?: string) => {
    const words = ['THWIP!', 'POW!', 'BAM!', 'ZAP!', 'WHAM!'];
    const colors = ['#E22633', '#1358C8', '#FFD200', '#FFAE00'];
    const word = wordOverride || words[Math.floor(Math.random() * words.length)];
    const color = colors[Math.floor(Math.random() * colors.length)];
    
    setFxBurst({
      id: Date.now(),
      word,
      x: Math.random() * 200 + 50,
      y: Math.random() * 150 + 100,
      color
    });

    sfx.playPow();
    setTimeout(() => setFxBurst(null), 850);
  };

  const handleToggleVoiceDictation = () => {
    cancelSpeech();
    if (isListening) {
      if (stopListeningRef.current) stopListeningRef.current();
      setIsListening(false);
      return;
    }

    if (!privacy?.microphone_allowed && privacy?.leo_active) {
      api.togglePrivacy('microphone', true).catch(() => {});
    }

    setIsListening(true);
    sfx.playSense();
    const stopFn = startListening(
      (transcript) => {
        setInput(transcript);
      },
      (err) => {
        console.error('Dictation error:', err);
        setIsListening(false);
      },
      () => {
        setIsListening(false);
      }
    );
    stopListeningRef.current = stopFn;
  };

  const handleSend = async (customMessage?: string, contextOverride?: any) => {
    cancelSpeech(); // Instant stop ongoing speech
    sfx.playThwip();

    const text = customMessage || input;
    if (!text.trim()) return;

    if (isListening && stopListeningRef.current) {
      stopListeningRef.current();
      setIsListening(false);
    }

    const activeState = privacy ? privacy.leo_active : true;
    if (!activeState) {
      setMessages((prev) => [
        ...prev,
        { id: Date.now().toString(), role: 'user', content: text },
        { id: (Date.now() + 1).toString(), role: 'assistant', content: '⚠️ **Leo is currently OFF.** Switch Leo ON to process commands.' }
      ]);
      setInput('');
      return;
    }

    const userMsg: Message = { id: Date.now().toString(), role: 'user', content: text };
    const assistantId = (Date.now() + 1).toString();
    const assistantMsgPlaceholder: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
      tool_outputs: []
    };

    setMessages((prev) => [...prev, userMsg, assistantMsgPlaceholder]);
    if (!customMessage) setInput('');
    setLoading(true);
    setLeoSense('TINGLING');
    sfx.playSense();

    try {
      const ctxToPass = contextOverride || activeContext;
      await api.streamMessage(
        text,
        (token) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + token } : m))
          );
        },
        (data) => {
          const finalContent = data.response || 'Done.';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === assistantId
                ? { ...m, content: finalContent, tool_outputs: data.tool_outputs }
                : m
            )
          );
          setActiveContext(null);
          if (autoSpeak) {
            speakText(finalContent);
          }
        },
        async (err) => {
          // Fallback to standard request if streaming encounters an error
          try {
            const res = await api.sendMessage(text, ctxToPass);
            const responseText = res.response || res.error || 'Done.';
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: responseText, tool_outputs: res.tool_outputs }
                  : m
              )
            );
            setActiveContext(null);
            if (autoSpeak) speakText(responseText);
          } catch (fallbackErr: any) {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId
                  ? { ...m, content: `❌ Error: ${fallbackErr.message || err.message}` }
                  : m
              )
            );
          }
        },
        ctxToPass
      );
    } catch (err: any) {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, content: `❌ Error: ${err.message}` } : m
        )
      );
    } finally {
      setLoading(false);
      setTimeout(() => setLeoSense('CALM'), 1500);
    }
  };

  const handleCapture = async (type: 'screenshot' | 'selection' | 'window') => {
    try {
      setLoading(true);
      sfx.playThwip();
      const res = await api.captureContext(type);
      setActiveContext(res.context);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'system',
          content: `📌 Attached **Desktop Screenshot** context. Type your question or press THWIP!`
        }
      ]);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        { id: Date.now().toString(), role: 'system', content: `⚠️ ${e.message}` }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmTool = async (token: string, action: 'approve' | 'reject') => {
    try {
      await api.confirmTool(token, action);
      sfx.playThwip();
      setMessages((prev) =>
        prev.map((msg) => ({
          ...msg,
          tool_outputs: msg.tool_outputs?.map((to) =>
            to.approval_token === token ? { ...to, status: action === 'approve' ? 'approved' : 'rejected' } : to
          )
        }))
      );
    } catch (e: any) {
      console.error('Confirmation error:', e);
    }
  };

  const openDashboard = () => {
    if ((window as any).electronAPI) {
      (window as any).electronAPI.toggleWidgetMode('dashboard');
    } else {
      window.location.search = '?view=dashboard';
    }
  };

  const isLeoActive = privacy?.leo_active ?? true;

  return (
    <div className="web-mesh-bg text-black h-screen max-h-screen w-screen max-w-full overflow-hidden flex flex-col justify-between p-2 font-body selection:bg-yellow-300 box-border">
      
      {/* Visual Comic Burst Floating Layer */}
      {fxBurst && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          <div
            className="absolute animate-comic-pop select-none flex items-center justify-center"
            style={{ left: `${fxBurst.x}px`, top: `${fxBurst.y}px` }}
          >
            <div className="relative flex items-center justify-center">
              <div className="comic-starburst w-32 h-32 bg-black flex items-center justify-center p-2">
                <div
                  className="comic-starburst w-28 h-28 flex items-center justify-center"
                  style={{ backgroundColor: fxBurst.color }}
                >
                  <span className="font-comic text-2xl text-white tracking-widest filter drop-shadow-[2px_2px_0px_#000] transform -rotate-6">
                    {fxBurst.word}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="w-full mx-auto flex flex-col gap-2 h-full flex-1">

        {/* Marvel-Style Comic Header Ribbon */}
        <div className="drag-region bg-[#FFD200] border-4 border-black comic-shadow flex items-center justify-between px-3 py-1 font-action text-xs font-black uppercase tracking-wider">
          <div className="flex items-center gap-2">
            <span className="bg-black text-white px-2 py-0.5 transform -skew-x-12">MARVEL GROUP</span>
            <span className="hidden sm:inline font-comic text-sm tracking-widest text-black">THE AMAZING LEO #1</span>
            <span className="text-[#E22633] font-black">&bull; 25¢ ORIG.</span>
          </div>

          <div className="no-drag flex items-center gap-2">
            {/* LEO-SENSE Live Alert Beacon */}
            <div
              onClick={() => sfx.playSense()}
              className={`flex items-center gap-1 px-2 py-0.5 bg-black text-[#FFD200] border border-black cursor-pointer rounded ${leoSense === 'TINGLING' ? 'tingle-active' : ''}`}
            >
              <Zap size={13} className="text-[#FFD200]" />
              <span className="text-[10px] font-comic tracking-widest uppercase">
                LEO-SENSE: {leoSense}
              </span>
            </div>

            {/* Sound FX Toggle */}
            <button
              onClick={handleToggleSound}
              className="p-1 bg-white border-2 border-black comic-shadow-sm hover:bg-yellow-100 transition"
              title="Toggle Comic Sound FX"
            >
              {soundEnabled ? <Volume2 size={13} color="#000" /> : <VolumeX size={13} color="#E22633" />}
            </button>

            {/* Master Active Toggle */}
            <button
              onClick={handleToggleLeoState}
              className="px-2 py-0.5 font-comic text-xs border-2 border-black comic-shadow-sm"
              style={{
                backgroundColor: isLeoActive ? '#10b981' : '#ef4444',
                color: '#fff'
              }}
              title="Toggle Leo Master State"
            >
              <Power size={11} className="inline mr-1" />
              {isLeoActive ? 'ON' : 'OFF'}
            </button>

            {/* Dashboard Expand */}
            <button
              onClick={openDashboard}
              className="p-1 bg-white border-2 border-black comic-shadow-sm hover:bg-yellow-100 text-black"
              title="Expand to Full Dashboard"
            >
              <Maximize2 size={13} />
            </button>
          </div>
        </div>

        {/* Main Comic Chat Panel Container */}
        <div className="bg-[#FDFCF7] border-4 border-black comic-shadow-lg flex flex-col flex-1 relative overflow-hidden rounded-sm">
          
          {/* Halftone Dot Texture Overlay */}
          <div className="benday-pattern absolute inset-0 pointer-events-none opacity-40 z-0" />

          {/* Spidey Red Sub-Header */}
          <div className="relative z-10 bg-[#E22633] border-b-4 border-black p-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-[#FFD200] border-3 border-black comic-shadow-sm flex items-center justify-center rounded-full relative overflow-hidden shrink-0">
                {/* Spider-Style LEO Mask SVG */}
                <svg className="w-9 h-9 text-[#E22633] filter drop-shadow-[2px_2px_0px_#000]" viewBox="0 0 100 100" fill="currentColor">
                  <path d="M50 8 C25 8 12 30 12 60 C12 85 36 96 50 96 C64 96 88 85 88 60 C88 30 75 8 50 8 Z" fill="#E22633" stroke="#000" strokeWidth="5" />
                  <path d="M50 8 L50 96 M12 60 Q50 65 88 60 M22 35 Q50 48 78 35 M22 80 Q50 78 78 80" stroke="#000" strokeWidth="2.5" fill="none" />
                  <path d="M26 40 C34 40 45 48 44 64 C35 63 24 55 26 40 Z" fill="#FFF" stroke="#000" strokeWidth="4" />
                  <path d="M74 40 C66 40 55 48 56 64 C65 63 76 55 74 40 Z" fill="#FFF" stroke="#000" strokeWidth="4" />
                </svg>
                <div className="absolute -bottom-1 text-[7px] font-action font-black bg-black text-white px-1">LEO</div>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-comic text-2xl text-white tracking-wider filter drop-shadow-[2px_2px_0px_#000] leading-none">
                    WEB-SLINGER COMM // LEO
                  </h1>
                  <span className="bg-[#FFD200] text-black border-2 border-black px-1 py-0.2 font-comic text-xs transform rotate-2">
                    VERIFIED AI
                  </span>
                </div>
                <p className="font-action text-[10px] text-yellow-200 font-bold uppercase tracking-wider mt-0.5">
                  TALKING TO: LEO (YOUR DESKTOP AI ASSISTANT)
                </p>
              </div>
            </div>

            {/* Quick Capture Button */}
            <button
              onClick={() => handleCapture('screenshot')}
              disabled={!isLeoActive}
              className="comic-btn-hover bg-[#FFD200] border-2 border-black p-2 comic-shadow-sm font-comic text-xs flex items-center gap-1"
              title="Capture Screenshot Context"
            >
              <Camera size={14} />
              <span className="hidden sm:inline">CAPTURE</span>
            </button>
          </div>

          {/* Attached Context Badge */}
          {activeContext && (
            <div className="bg-[#FFD200] border-b-2 border-black px-3 py-1 text-xs font-bold text-black flex items-center justify-between z-10">
              <span>📌 Attached Desktop Screenshot Context</span>
              <button onClick={() => setActiveContext(null)} className="text-black font-black hover:text-red-600"><X size={14} /></button>
            </div>
          )}

          {/* Message Stream */}
          <div className="relative z-10 flex-1 p-3 overflow-y-auto space-y-3">
            
            {/* Narrative Comic Caption Box */}
            <div className="bg-[#FFD200] border-3 border-black p-2.5 comic-shadow transform -rotate-1 relative benday-red-dots max-w-sm mx-auto">
              <div className="absolute -top-2.5 left-3 bg-black text-white px-2 py-0.5 font-action text-[8px] font-black uppercase tracking-widest border border-white">
                MEANWHILE, HIGH ABOVE THE DESKTOP...
              </div>
              <p className="font-body text-xs font-bold text-black pt-1 leading-snug">
                "Leo AI stands ready for your command! Ask a question, run system automation, or trigger speech cancellation anytime!"
              </p>
            </div>

            {messages.map((m) => {
              const isUser = m.role === 'user';
              const isSystem = m.role === 'system';

              if (isSystem) {
                return (
                  <div key={m.id} className="bg-yellow-100 border-2 border-black p-2 font-body text-xs font-bold text-black comic-shadow-sm">
                    {m.content}
                  </div>
                );
              }

              return (
                <div
                  key={m.id}
                  className={`flex flex-col gap-1 max-w-[88%] ${isUser ? 'ml-auto items-end' : 'items-start'}`}
                >
                  <div className={`flex items-center gap-1 font-comic text-xs ${isUser ? 'text-[#E22633] mr-1' : 'text-[#1358C8] ml-1'}`}>
                    <span>{isUser ? 'YOU (HERO IN TRAINING)' : 'LEO (YOUR FRIENDLY NEIGHBORHOOD AI)'}</span>
                  </div>

                  <div
                    className={`relative border-3 border-black font-body text-sm font-bold p-3 comic-shadow ${
                      isUser
                        ? 'bg-[#E22633] text-white speech-tail-right rounded-xl'
                        : 'bg-white text-black speech-tail-left rounded-xl'
                    }`}
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="whitespace-pre-wrap leading-relaxed flex-1">{m.content}</div>
                      {!isUser && (
                        <button
                          onClick={() => speakText(m.content)}
                          className="text-black hover:text-[#E22633] p-0.5"
                          title="Read Aloud (1.75x)"
                        >
                          <Volume2 size={14} />
                        </button>
                      )}
                    </div>

                    {/* Tool Badges */}
                    {m.tool_outputs && m.tool_outputs.length > 0 && (
                      <div className="mt-2 pt-2 border-t-2 border-dashed border-black/30">
                        {m.tool_outputs.map((to, idx) => (
                          <div key={idx} className="mt-1 text-xs">
                            {to.status === 'requires_approval' && (
                              <div className="bg-yellow-200 border-2 border-black p-2 font-bold text-black">
                                <div className="flex items-center gap-1 text-red-700">
                                  <ShieldAlert size={14} /> Approval Required
                                </div>
                                <div>{to.message}</div>
                                {to.approval_token && (
                                  <div className="flex gap-2 mt-2">
                                    <button onClick={() => handleConfirmTool(to.approval_token!, 'approve')} className="bg-green-600 text-white font-comic text-xs px-2 py-0.5 border border-black">Approve</button>
                                    <button onClick={() => handleConfirmTool(to.approval_token!, 'reject')} className="bg-red-600 text-white font-comic text-xs px-2 py-0.5 border border-black">Reject</button>
                                  </div>
                                )}
                              </div>
                            )}
                            {to.status === 'success' && (
                              <div className="text-green-800 font-bold flex items-center gap-1">
                                <CheckCircle size={12} /> Executed tool: <strong>{to.tool}</strong>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {loading && (
              <div className="flex items-center gap-2 bg-[#FFD200] border-2 border-black px-3 py-1.5 comic-shadow-sm max-w-xs transform rotate-1">
                <div className="flex gap-1">
                  <div className="w-2 h-2 bg-[#E22633] rounded-full animate-bounce" />
                  <div className="w-2 h-2 bg-[#1358C8] rounded-full animate-bounce" style={{ animationDelay: '0.15s' }} />
                  <div className="w-2 h-2 bg-black rounded-full animate-bounce" style={{ animationDelay: '0.3s' }} />
                </div>
                <span className="font-comic text-xs uppercase tracking-wider text-black">
                  LEO IS SLINGING A RESPONSE...
                </span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Dictation Active Indicator */}
          {isListening && (
            <div className="bg-[#FFD200] border-t-2 border-black px-3 py-1.5 flex items-center justify-between z-10">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-[#E22633] animate-ping" />
                <span className="font-comic text-xs text-black">LISTENING TO VOICE DICTATION...</span>
              </div>
              <button onClick={handleToggleVoiceDictation} className="text-black font-bold"><X size={14} /></button>
            </div>
          )}

          {/* Quick Chips Action Bar */}
          <div className="relative z-10 px-2 py-1.5 bg-[#E9ECF2] border-t-3 border-black flex items-center gap-1.5 overflow-x-auto text-xs">
            <span className="font-action font-black text-[9px] text-zinc-600 uppercase shrink-0">CHIPS:</span>
            <button
              onClick={() => handleSend('Play top songs on YouTube')}
              className="quick-chip px-2 py-0.5 bg-white hover:bg-yellow-200 border-2 border-black comic-shadow-sm font-comic tracking-wider text-black shrink-0"
            >
              ▶️ YOUTUBE MUSIC
            </button>
            <button
              onClick={() => handleSend('Open WhatsApp')}
              className="quick-chip px-2 py-0.5 bg-white hover:bg-yellow-200 border-2 border-black comic-shadow-sm font-comic tracking-wider text-black shrink-0"
            >
              💬 WHATSAPP
            </button>
            <button
              onClick={() => handleSend('Check my messages and unread mail')}
              className="quick-chip px-2 py-0.5 bg-white hover:bg-yellow-200 border-2 border-black comic-shadow-sm font-comic tracking-wider text-black shrink-0"
            >
              ✉️ CHECK MAIL
            </button>
          </div>

          {/* Bottom Comic Input Bar */}
          <div className="relative z-10 p-2 sm:p-3 bg-[#FFD200] border-t-4 border-black">
            <div className="flex items-center gap-1.5">
              
              {/* Comic Action Sound Burst Button */}
              <button
                type="button"
                onClick={() => triggerComicBurst()}
                className="comic-btn-hover bg-[#1358C8] text-white border-3 border-black p-2 comic-shadow-sm rounded font-comic text-xs tracking-wider uppercase shrink-0"
                title="Trigger Comic Sound Burst!"
              >
                💥 POW!
              </button>

              {/* Input Field */}
              <div className="relative flex-1">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder={isLeoActive ? "Type your question, kid... (Enter to THWIP!)" : "Leo is OFF (Idle)"}
                  disabled={!isLeoActive || loading}
                  className="w-full bg-white border-3 border-black focus:bg-yellow-50 text-black text-xs sm:text-sm font-bold px-3 py-2 comic-shadow-sm outline-none placeholder:text-zinc-500 font-body transition"
                  autoComplete="off"
                />
              </div>

              {/* Mic Dictation Toggle */}
              <button
                onClick={handleToggleVoiceDictation}
                disabled={!isLeoActive || loading}
                className={`comic-btn-hover p-2 border-3 border-black comic-shadow-sm rounded shrink-0 ${
                  isListening ? 'bg-red-500 text-white' : 'bg-white text-black'
                }`}
                title="Voice Dictation (STT)"
              >
                {isListening ? <MicOff size={15} /> : <Mic size={15} />}
              </button>

              {/* THWIP! Send Button */}
              <button
                onClick={() => handleSend()}
                disabled={!isLeoActive || loading || !input.trim()}
                className="comic-btn-hover bg-[#E22633] hover:bg-red-600 text-white font-comic text-lg tracking-wider px-3 py-1.5 border-3 border-black comic-shadow-sm flex items-center gap-1 shrink-0 uppercase"
              >
                <span>THWIP!</span>
                <Send size={13} className="transform rotate-45" />
              </button>

            </div>
          </div>

        </div>

        {/* Bottom Footer Comic Bar */}
        <div className="flex items-center justify-between text-[10px] font-action font-black text-zinc-400 px-1 py-0.5">
          <div>THE AMAZING LEO AI &bull; COMIC ASSISTANT</div>
          <div>1.75X VOICE SPEED &bull; STT/TTS ENABLED</div>
        </div>

      </div>
    </div>
  );
};
