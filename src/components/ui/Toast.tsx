"use client";

import { AnimatePresence, motion } from "motion/react";
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { tr } from "@/lib/i18n";

interface ToastAction {
  label: string;
  onClick: () => void;
}
interface ToastItem {
  id: number;
  message: string;
  action?: ToastAction;
  persistent?: boolean;
}
interface ToastApi {
  show: (message: string, opts?: { action?: ToastAction; persistent?: boolean }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Petites notifications discrètes affichées au-dessus de la barre de navigation. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const show = useCallback<ToastApi["show"]>(
    (message, opts) => {
      const id = nextId.current++;
      setToasts((t) => [...t, { id, message, ...opts }]);
      if (!opts?.persistent) setTimeout(() => dismiss(id), 3200);
    },
    [dismiss],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
        style={{ bottom: "calc(var(--nav-height) + var(--safe-bottom) + 12px)" }}
        aria-live="polite"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              // Seuls les boutons de la notification captent le toucher : le reste laisse passer
              // les touchers vers les boutons situés dessous.
              className="pointer-events-none flex w-full max-w-sm [&_button]:pointer-events-auto items-center gap-3 rounded-2xl bg-ink px-4 py-3 text-sm text-ivory shadow-xl"
            >
              <span className="flex-1">{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  className="rounded-full bg-blush px-3 py-1 text-xs font-semibold text-ink"
                  onClick={() => {
                    t.action!.onClick();
                    dismiss(t.id);
                  }}
                >
                  {t.action.label}
                </button>
              )}
              {t.persistent && (
                <button type="button" className="text-xs text-taupe" onClick={() => dismiss(t.id)}>
                  {tr("Plus tard")}
                </button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast doit être utilisé dans <ToastProvider>");
  return ctx;
}
