'use client';

import React, { useEffect } from 'react';
import Image from 'next/image';
import { X, ExternalLink } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import adminPortrait from '@/src/assets/images/admin_e5f2d2b8.webp';

interface AdminDetailsModalProps {
  open: boolean;
  onClose: () => void;
}

const ADMIN_LINKEDIN_URL =
  'https://www.linkedin.com/in/aman-kumar-dubey-ba45bb359?utm_source=share_via&utm_content=profile&utm_medium=member_android';
const ADMIN_INSTAGRAM_URL =
  'https://www.instagram.com/am4n.dubeyy?bqrl=MWUzenRmaWJwcWV6Nw==';
const ADMIN_GITHUB_URL = 'https://github.com/idkwhoisamanx7';

export function AdminDetailsModal({ open, onClose }: AdminDetailsModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Admin Details - Aman Kumar Dubey"
        >
          {/* Translucent Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-sm"
          />

          {/* Translucent Frosted-Glass Dynamic Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            className="relative z-10 w-full max-w-sm rounded-3xl overflow-hidden bg-white/70 dark:bg-slate-900/60 backdrop-blur-2xl border border-white/60 dark:border-white/15 shadow-[0_24px_70px_-16px_rgba(2,6,23,0.45)] p-6 text-center"
          >
            {/* Subtle drifting ambient glow behind glass */}
            <motion.div
              aria-hidden="true"
              animate={{ x: [0, 18, -10, 0], y: [0, -12, 10, 0] }}
              transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -top-12 -left-10 h-36 w-36 rounded-full bg-teal-400/25 dark:bg-teal-400/20 blur-2xl"
            />
            <motion.div
              aria-hidden="true"
              animate={{ x: [0, -16, 12, 0], y: [0, 14, -8, 0] }}
              transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -bottom-14 -right-10 h-40 w-40 rounded-full bg-cyan-400/25 dark:bg-sky-500/20 blur-2xl"
            />

            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin details"
              className="absolute top-4 right-4 z-20 h-8 w-8 rounded-full flex items-center justify-center bg-white/50 dark:bg-white/10 hover:bg-white/80 dark:hover:bg-white/20 text-slate-600 dark:text-slate-200 transition-colors border border-white/50 dark:border-white/10"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative z-10 flex flex-col items-center">
              {/* Circular Admin Photo */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 280, damping: 20, delay: 0.06 }}
                whileHover={{ scale: 1.05 }}
                className="p-[3px] rounded-full bg-gradient-to-tr from-teal-400 via-cyan-400 to-sky-400 shadow-lg shadow-teal-500/20"
              >
                <div className="relative h-24 w-24 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800 border-2 border-white/80 dark:border-slate-900/80">
                  <Image
                    src={adminPortrait}
                    alt="Aman Kumar Dubey"
                    width={96}
                    height={96}
                    priority
                    unoptimized
                    className="h-full w-full object-cover object-top"
                  />
                </div>
              </motion.div>

              {/* Name & Role */}
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12, duration: 0.25 }}
                className="mt-4"
              >
                <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                  Aman Kumar Dubey
                </h2>
                <p className="text-xs font-medium text-teal-700 dark:text-teal-300 mt-0.5">
                  Creator &amp; Admin · PocketPilot
                </p>
              </motion.div>

              {/* About */}
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.18, duration: 0.25 }}
                className="mt-3 text-xs sm:text-[13px] leading-relaxed text-slate-700 dark:text-slate-200/90 px-1"
              >
                Building PocketPilot to help students track daily expenses,
                manage pocket money smarter, and build consistent saving habits.
              </motion.p>

              {/* Divider */}
              <div className="w-full h-px bg-slate-900/10 dark:bg-white/10 my-5" />

              {/* Social Links */}
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.24, duration: 0.25 }}
                className="w-full grid grid-cols-2 gap-2.5"
              >
                <motion.a
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  href={ADMIN_LINKEDIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-[#0A66C2]/90 hover:bg-[#0A66C2] text-white text-xs font-semibold shadow-sm transition-colors"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                  </svg>
                  <span>LinkedIn</span>
                  <ExternalLink className="h-3 w-3 opacity-80 shrink-0" />
                </motion.a>

                <motion.a
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  href={ADMIN_INSTAGRAM_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-gradient-to-tr from-[#F58529]/95 via-[#DD2A7B]/95 to-[#8134AF]/95 hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  >
                    <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                    <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                  </svg>
                  <span>Instagram</span>
                  <ExternalLink className="h-3 w-3 opacity-80 shrink-0" />
                </motion.a>
                <motion.a
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  href={ADMIN_GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="col-span-2 flex items-center justify-center gap-2 py-2.5 px-3 rounded-2xl bg-slate-900/90 hover:bg-slate-900 dark:bg-white/15 dark:hover:bg-white/25 text-white text-xs font-semibold shadow-sm border border-white/10 transition-colors"
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  >
                    <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33s1.71.11 2.5.33c1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z" />
                  </svg>
                  <span>GitHub (@idkwhoisamanx7)</span>
                  <ExternalLink className="h-3 w-3 opacity-80 shrink-0" />
                </motion.a>
              </motion.div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
