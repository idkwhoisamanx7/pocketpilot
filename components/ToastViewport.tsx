'use client';

import { X, CheckCircle2, AlertTriangle, AlertOctagon, Info } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePocketPilot } from './PocketPilotProvider';

export function ToastViewport() {
  const { toasts, dismissToast } = usePocketPilot();

  return (
    <div
      className="fixed bottom-20 md:bottom-6 right-4 z-50 flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const Icon =
            toast.variant === 'success'
              ? CheckCircle2
              : toast.variant === 'warning'
                ? AlertTriangle
                : toast.variant === 'danger'
                  ? AlertOctagon
                  : Info;

          const iconColor =
            toast.variant === 'success'
              ? 'text-emerald-500'
              : toast.variant === 'warning'
                ? 'text-amber-500'
                : toast.variant === 'danger'
                  ? 'text-rose-500'
                  : 'text-teal-500';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.16 }}
              className="pointer-events-auto rounded-xl bg-white dark:bg-[#111B2E] border border-slate-200 dark:border-slate-700/80 shadow-xl px-4 py-3 flex items-start gap-3"
            >
              <Icon className={`h-4 w-4 shrink-0 mt-0.5 ${iconColor}`} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {toast.title}
                </p>
                {toast.description && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
