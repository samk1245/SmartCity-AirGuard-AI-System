import React, { useState, useEffect, useRef } from 'react';
import { X, Send, Bot, User, Trash2, Copy, Check } from 'lucide-react';
import { queryRealEnvironmentalAssistant } from '../utils/ecoAssistant';
import { playCyberClick } from '../utils/audioSystem';

interface Message {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

interface EcoAIAssistantProps {
  selectedCity?: string;
  currentAqi?: number;
  currentCategory?: string;
  pm25?: number;
  pm10?: number;
  temperature?: number;
  humidity?: number;
  windSpeed?: number;
}

export const EcoAIAssistant: React.FC<EcoAIAssistantProps> = ({
  selectedCity = 'Delhi',
  currentAqi = 145,
  currentCategory = 'Moderate',
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: `ECO AI is ready for ${selectedCity} (AQI: ${currentAqi}, ${currentCategory}). Ask about live forecasts, spikes, cleanest cities, or health precautions.`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputText, setInputText] = useState<string>('');
  const [isTyping, setIsTyping] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const suggestedQuestions = [
    'Why is pollution high today?',
    'Which city has the cleanest air?',
    "What will tomorrow's AQI forecast be?",
    'Is it safe to exercise outdoors?',
  ];

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text) return;

    playCyberClick();
    const userMsg: Message = {
      id: Date.now().toString(),
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsTyping(true);

    try {
      const replyText = await queryRealEnvironmentalAssistant(text, selectedCity, currentAqi);
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: replyText,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: 'Unable to reach backend telemetry right now.',
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => {
            playCyberClick();
            setIsOpen(true);
          }}
          className="fixed bottom-6 right-6 z-40 px-4 py-3 rounded-full btn-cinematic-emerald shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center gap-2 font-bold"
          aria-label="Open ECO AI Environmental Assistant"
        >
          <Bot className="w-5 h-5" />
          <span className="text-xs font-bold uppercase tracking-wider hidden sm:inline">ECO AI</span>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-6 right-6 z-50 w-[calc(100vw-2rem)] max-w-[400px] h-[540px] rounded-3xl glass-panel border border-emerald-500/30 shadow-2xl flex flex-col overflow-hidden animate-card-expand">
          <div className="p-4 bg-forest-900/90 border-b border-emerald-500/20 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                <Bot className="w-4 h-4 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">ECO AI Copilot</h3>
                <p className="text-[10px] text-slate-400 font-mono">
                  {selectedCity} • AQI {currentAqi}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setMessages([messages[0]])}
                title="Clear Chat History"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setIsOpen(false)}
                title="Close"
                className="p-1.5 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-2 ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                {m.sender === 'assistant' && (
                  <div className="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] rounded-2xl p-3 relative group ${
                    m.sender === 'user'
                      ? 'btn-cinematic-emerald rounded-tr-none'
                      : 'bg-forest-900/80 border border-emerald-500/20 text-slate-100 rounded-tl-none'
                  }`}
                >
                  <p className="whitespace-pre-line leading-relaxed">{m.text}</p>
                  <div className="mt-1 flex items-center justify-between text-[9px] opacity-75 font-mono">
                    <span>{m.timestamp}</span>
                    {m.sender === 'assistant' && (
                      <button
                        onClick={() => handleCopy(m.id, m.text)}
                        className="opacity-0 group-hover:opacity-100 p-0.5"
                        title="Copy"
                      >
                        {copiedId === m.id ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      </button>
                    )}
                  </div>
                </div>

                {m.sender === 'user' && (
                  <div className="w-6 h-6 rounded-lg bg-forest-900 border border-emerald-500/20 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-3.5 h-3.5 text-emerald-500" />
                  </div>
                )}
              </div>
            ))}

            {isTyping && (
              <div className="flex gap-2 items-center text-[11px] text-slate-400 font-mono">
                <Bot className="w-3.5 h-3.5 text-emerald-500 animate-pulse" />
                <span>Querying telemetry...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="px-3 py-2 bg-forest-950/70 border-t border-emerald-500/15 overflow-x-auto flex gap-1.5">
            {suggestedQuestions.map((sq) => (
              <button
                key={sq}
                onClick={() => handleSendMessage(sq)}
                className="px-2.5 py-1 rounded-xl btn-cinematic-glass text-[10px] whitespace-nowrap"
              >
                {sq}
              </button>
            ))}
          </div>

          <div className="p-3 bg-forest-900/90 border-t border-emerald-500/20 flex items-center gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder={`Ask about ${selectedCity}...`}
              className="flex-1 glass-input rounded-xl px-3 py-2 text-xs"
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={!inputText.trim() || isTyping}
              className="p-2 rounded-xl btn-cinematic-emerald disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
export default EcoAIAssistant;
