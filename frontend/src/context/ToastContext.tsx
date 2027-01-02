import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  addToast: (title: string, variant?: ToastVariant, description?: string, durationMs?: number) => void;
  success: (title: string, description?: string) => void;
  error: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (title: string, variant: ToastVariant = 'info', description?: string, durationMs: number = 3800) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      if (durationMs > 0) {
        setTimeout(() => removeToast(id), durationMs);
      }
    },
    [removeToast]
  );

  const success = useCallback((title: string, description?: string) => addToast(title, 'success', description), [addToast]);
  const error = useCallback((title: string, description?: string) => addToast(title, 'error', description, 5000), [addToast]);
  const info = useCallback((title: string, description?: string) => addToast(title, 'info', description), [addToast]);
  const warning = useCallback((title: string, description?: string) => addToast(title, 'warning', description, 4500), [addToast]);

  const variantMeta: Record<ToastVariant, { icon: React.ComponentType<{ className?: string }>; ring: string; iconColor: string }> = {
    success: { icon: CheckCircle2, ring: 'border-emerald-500/45', iconColor: 'text-emerald-500' },
    error: { icon: AlertCircle, ring: 'border-rose-500/50', iconColor: 'text-rose-500' },
    warning: { icon: AlertTriangle, ring: 'border-amber-500/50', iconColor: 'text-amber-500' },
    info: { icon: Info, ring: 'border-cyan-500/45', iconColor: 'text-cyan-500' },
  };

  return (
    <ToastContext.Provider value={{ addToast, success, error, info, warning }}>
      {children}
      <div
        className="fixed bottom-5 left-5 z-[100] flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
        role="status"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const meta = variantMeta[toast.variant];
          const Icon = meta.icon;
          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl glass-panel border ${meta.ring} shadow-xl animate-card-expand`}
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-white leading-snug">{toast.title}</p>
                {toast.description && (
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{toast.description}</p>
                )}
              </div>
              <button
                onClick={() => removeToast(toast.id)}
                className="p-1 rounded-lg text-slate-400 hover:text-white transition-colors shrink-0"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextValue => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
};
