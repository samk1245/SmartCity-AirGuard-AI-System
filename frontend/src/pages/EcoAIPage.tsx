import React, { useState } from 'react';
import { Bot, User, Send, Check, Copy, Brain } from 'lucide-react';
import { playCyberClick } from '../utils/audioSystem';
import { queryRealEnvironmentalAssistant } from '../utils/ecoAssistant';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface EcoAIPageProps {
  selectedCity?: string;
  currentAqi?: number;
}

export const EcoAIPage: React.FC<EcoAIPageProps> = ({
  selectedCity = 'Delhi',
  currentAqi = 152,
}) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: `ECO AI Environmental Copilot is connected to live database telemetry, ML forecasts, anomaly detection, and CPCB health guidance.\n\nCurrent scope: ${selectedCity} (Latest AQI: ${currentAqi}). Ask about forecasts, anomalies, city comparisons, or zone insights.`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const sampleQuestions = [
    'Why is pollution increasing today?',
    'Which city has the cleanest air?',
    "What will tomorrow's AQI forecast be?",
    'Is it safe to exercise outdoors?',
    'Compare traffic and industrial zones',
  ];

  const handleSend = async (queryToSend?: string) => {
    const q = (queryToSend || input).trim();
    if (!q) return;

    playCyberClick();

    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text: q,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const answer = await queryRealEnvironmentalAssistant(q, selectedCity, currentAqi);
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: answer,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: 'Unable to query telemetry endpoints at this moment.',
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="p-6 rounded-3xl glass-panel border border-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full accent-cyan-pill text-xs font-semibold uppercase tracking-wider">
            <Brain className="w-3.5 h-3.5" />
            <span>Data-Grounded Environmental Copilot</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            ECO AI Assistant
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
            Queries live station observations, ML quantile forecasts, anomaly logs, zone comparisons, and CPCB health rules.
          </p>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-forest-900/70 border border-emerald-500/20 text-xs font-mono text-mint-400 self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Scope: {selectedCity}</span>
        </div>
      </div>

      <div className="rounded-3xl glass-card border border-emerald-500/20 overflow-hidden flex flex-col h-[620px]">
        <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs sm:text-sm">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-3 ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.sender === 'assistant' && (
                <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-4 h-4 text-emerald-500" />
                </div>
              )}

              <div
                className={`max-w-[85%] rounded-2xl p-4 relative group ${
                  m.sender === 'user'
                    ? 'btn-cinematic-emerald rounded-tr-none'
                    : 'bg-forest-900/80 border border-emerald-500/20 text-slate-100 rounded-tl-none'
                }`}
              >
                <p className="whitespace-pre-line leading-relaxed font-sans">{m.text}</p>
                <div className="mt-2 flex items-center justify-between text-[10px] opacity-75 font-mono">
                  <span>{m.timestamp}</span>
                  {m.sender === 'assistant' && (
                    <button
                      onClick={() => copyText(m.id, m.text)}
                      className="opacity-0 group-hover:opacity-100 hover:text-emerald-400 p-1 transition-opacity flex items-center gap-1"
                    >
                      {copiedId === m.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
              </div>

              {m.sender === 'user' && (
                <div className="w-8 h-8 rounded-xl bg-forest-900 border border-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-4 h-4 text-emerald-500" />
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex gap-3 items-center text-xs text-slate-400 font-mono">
              <Bot className="w-4 h-4 text-emerald-500 animate-pulse" />
              <span>Querying backend telemetry and ML models...</span>
            </div>
          )}
        </div>

        <div className="p-3 bg-forest-950/70 border-t border-emerald-500/15 overflow-x-auto flex gap-2">
          {sampleQuestions.map((sq) => (
            <button
              key={sq}
              onClick={() => handleSend(sq)}
              className="px-3 py-1.5 rounded-xl btn-cinematic-glass text-xs whitespace-nowrap"
            >
              {sq}
            </button>
          ))}
        </div>

        <div className="p-4 bg-forest-900/70 border-t border-emerald-500/20 flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={`Ask ECO AI about ${selectedCity} air quality, forecasts, or anomalies...`}
            className="flex-1 glass-input rounded-xl px-4 py-2.5 text-xs sm:text-sm"
          />
          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || loading}
            className="btn-cinematic-emerald px-5 py-2.5 rounded-xl text-xs sm:text-sm flex items-center gap-2 disabled:opacity-40"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </div>
      </div>
    </div>
  );
};
export default EcoAIPage;
