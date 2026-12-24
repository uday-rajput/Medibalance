import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { setAuthInterceptors } from '../api/client.js';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-4), { id, message, type }]);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => dismiss(id), 5500);
    }
    return id;
  }, [dismiss]);

  const success = useCallback((message) => toast(message, 'success'), [toast]);
  const error = useCallback((message) => toast(message, 'error'), [toast]);
  const info = useCallback((message) => toast(message, 'info'), [toast]);

  useEffect(() => {
    setAuthInterceptors({ error: (err) => error(err.message) });
  }, [error]);

  const icons = {
    success: <CheckCircle2 className="h-5 w-5 text-teal-600" aria-hidden="true" />,
    error: <AlertCircle className="h-5 w-5 text-red-600" aria-hidden="true" />,
    info: <Info className="h-5 w-5 text-navy-600" aria-hidden="true" />,
  };

  return (
    <ToastContext.Provider value={{ toast, success, error, info }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-lg border bg-white p-3.5 shadow-lg ${
              t.type === 'error' ? 'border-red-200' : t.type === 'success' ? 'border-teal-200' : 'border-slate-200'
            }`}
          >
            {icons[t.type]}
            <p className="flex-1 text-sm text-slate-800">{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-slate-400 hover:text-slate-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast must be used inside ToastProvider');
  return value;
}
