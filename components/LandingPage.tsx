'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  ArrowRight,
  Compass,
  ShieldCheck,
  PieChart,
  Target,
  ScanLine,
  TrendingUp,
  Bell,
  Check,
  X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { usePocketPilot } from './PocketPilotProvider';
import { AuthModal } from './AuthModal';
import { CategoryIcon } from './CategoryIcon';
import deskAmbientImg from '@/src/assets/images/student_desk_ambient_1797059444913.jpg';

const PREVIEW_TRANSACTIONS = [
  {
    title: 'Hostel Mess & Laundry Add-on',
    category: 'Accommodation',
    date: '02 Dec',
    method: 'Net Banking',
    amount: '₹1,800',
  },
  {
    title: 'Data Structures Reference Book',
    category: 'Education',
    date: '04 Dec',
    method: 'Debit Card',
    amount: '₹640',
  },
  {
    title: 'Metro Card Monthly Top-Up',
    category: 'Transportation',
    date: '05 Dec',
    method: 'UPI',
    amount: '₹500',
  },
  {
    title: 'Campus Canteen Lunch & Coffee',
    category: 'Food and Drinks',
    date: 'Today',
    method: 'UPI',
    amount: '₹165',
  },
];

const PREVIEW_BARS = [
  { day: 'Mon', val: 38, amt: '₹210' },
  { day: 'Tue', val: 62, amt: '₹340' },
  { day: 'Wed', val: 29, amt: '₹165' },
  { day: 'Thu', val: 84, amt: '₹495' },
  { day: 'Fri', val: 54, amt: '₹310' },
  { day: 'Sat', val: 92, amt: '₹540' },
  { day: 'Sun', val: 46, amt: '₹265' },
];

export function LandingPage() {
  const { enterDemoMode, loginWithGoogle, pushToast } = usePocketPilot();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [infoModal, setInfoModal] = useState<'privacy' | 'contact' | null>(null);
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const openAuth = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleQuickGoogleLogin = async () => {
    setGoogleBusy(true);
    try {
      await loginWithGoogle();
    } catch (err: unknown) {
      pushToast({
        title: 'Google Sign-In Unavailable',
        description:
          err instanceof Error
            ? err.message
            : 'Please try signing in via the login dialog.',
        variant: 'warning',
      });
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactEmail.trim() || !contactMessage.trim()) return;
    pushToast({
      title: 'Message Sent',
      description: 'Thanks for reaching out to the PocketPilot team.',
      variant: 'success',
    });
    setContactEmail('');
    setContactMessage('');
    setInfoModal(null);
  };

  return (
    <div className="min-h-screen bg-[#080E1A] text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#080E1A]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            PocketPilot
          </a>

          {/* Zone 2: 4 concise single-line text links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <a
              href="#features"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#analytics"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#budgets"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Budgets
            </a>
            <a
              href="#about"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => openAuth('register')}
              className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-slate-800/70">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.14),transparent_52%),radial-gradient(ellipse_at_bottom_left,rgba(56,189,248,0.08),transparent_50%)]"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
            <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              {/* Left Narrative Column */}
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-teal-400 tracking-wide mb-4">
                  Built for Indian College Students · INR Ready · Private Cloud Sync
                </p>

                <h1
                  className="font-display font-extrabold tracking-tight text-white leading-[1.08]"
                  style={{
                    fontSize: 'clamp(2.35rem, 4.4vw, 3.85rem)',
                    textWrap: 'balance',
                  }}
                >
                  Your Money. Your Rules. Your Future.
                </h1>

                <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                  PocketPilot helps students track expenses, control spending,
                  and build smarter financial habits — one rupee at a time.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => openAuth('register')}
                    className="px-6 py-3.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    Get Started
                    <ArrowRight className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    disabled={googleBusy}
                    onClick={() => void handleQuickGoogleLogin()}
                    className="px-5 py-3.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-semibold text-sm flex items-center gap-2.5 transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    <span
                      aria-hidden="true"
                      className="h-5 w-5 rounded-full bg-slate-900 text-white text-[11px] font-extrabold flex items-center justify-center leading-none"
                    >
                      G
                    </span>
                    {googleBusy ? 'Connecting...' : 'Continue with Google'}
                  </button>

                  <button
                    type="button"
                    onClick={enterDemoMode}
                    className="px-5 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Compass className="h-4 w-4 text-teal-400" />
                    Explore Demo
                  </button>
                </div>

                <div className="mt-8 pt-6 border-t border-slate-800/90 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="text-slate-300 hover:text-teal-400 underline underline-offset-4 transition-colors"
                  >
                    Already have an account? Sign in
                  </button>
                  <span aria-hidden="true">·</span>
                  <span>Daily Budget Coins &amp; Bank Payouts</span>
                  <span aria-hidden="true">·</span>
                  <span>Real-time Firebase Sync</span>
                </div>
              </div>

              {/* Right Live Interactive Product Preview */}
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="lg:col-span-6 flex"
              >
                <div className="w-full rounded-2xl bg-[#0F172A] border border-slate-800 p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-4 border-b border-slate-800">
                      <div>
                        <p className="text-xs text-slate-400">
                          Interactive Preview · Monthly Overview
                        </p>
                        <p className="text-base font-bold text-white mt-0.5">
                          Ananya Sharma&apos;s Semester Ledger
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={enterDemoMode}
                        className="text-xs font-semibold text-teal-400 hover:text-teal-300 transition-colors whitespace-nowrap"
                      >
                        Try Live →
                      </button>
                    </div>

                    {/* 3 Clean Summary Metrics */}
                    <div className="grid grid-cols-3 gap-4 py-5 border-b border-slate-800">
                      <div>
                        <p className="text-xs text-slate-400">Pocket Money</p>
                        <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-white mt-1">
                          ₹12,000
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Spent</p>
                        <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-cyan-400 mt-1">
                          ₹6,812
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-400">Remaining</p>
                        <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                          ₹5,188
                        </p>
                      </div>
                    </div>

                    {/* Budget Utilization Bar */}
                    <div className="py-5 border-b border-slate-800">
                      <div className="flex items-center justify-between text-xs mb-2">
                        <span className="font-medium text-slate-300">
                          Monthly Spending Limit Utilization
                        </span>
                        <span className="font-mono tabular-nums text-amber-400 font-semibold">
                          80.1% · ₹6,812 / ₹8,500
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div className="h-full w-[80%] rounded-full bg-gradient-to-r from-teal-400 via-cyan-400 to-amber-400" />
                      </div>
                      <p className="text-xs text-slate-400 mt-2">
                        ₹1,688 safe allowance remaining · Alert threshold active at 70%, 90%, 100%
                      </p>
                    </div>

                    {/* Compact Transaction List */}
                    <div className="pt-4 space-y-3">
                      <p className="text-xs font-medium text-slate-400">
                        Recent Student Transactions
                      </p>
                      {PREVIEW_TRANSACTIONS.map((tx) => (
                        <div
                          key={tx.title}
                          className="flex items-center justify-between gap-3 py-1"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CategoryIcon category={tx.category} size="sm" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-slate-100 truncate">
                                {tx.title}
                              </p>
                              <p className="text-xs text-slate-400 truncate">
                                {tx.category} · {tx.date} · {tx.method}
                              </p>
                            </div>
                          </div>
                          <span className="text-sm font-mono tabular-nums font-semibold text-slate-100 shrink-0">
                            -{tx.amount}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* Full-Width Quantitative Strip Below Hero */}
        <section className="border-b border-slate-800/70 bg-[#0B1222]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">
                9 Categories
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Tailored to campus meals, transit, books, and hostel life
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-teal-400">
                70 / 90 / 100%
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Customizable overspending alerts before your allowance runs dry
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-white">
                0–100 Score
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Transparent educational budgeting health score updated live
              </p>
            </div>
            <div>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                OCR + AI Coach
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Scan cafe receipts and uncover monthly saving opportunities
              </p>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Key Features */}
        <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
          <div className="max-w-2xl mb-12">
            <p className="text-xs font-medium text-teal-400">Core Capabilities</p>
            <h2
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white mt-2"
              style={{ textWrap: 'balance' }}
            >
              Every tool a student needs to stretch pocket money further.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Wide Card 1 */}
            <div className="md:col-span-2 rounded-2xl bg-[#0F172A] border border-slate-800 p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-mono text-slate-400">01</span>
                  <ScanLine className="h-5 w-5 text-teal-400" />
                </div>
                <h3 className="text-xl font-bold text-white">
                  Instant Expense Logging &amp; Receipt Scanning
                </h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed max-w-xl">
                  Record UPI payments, cash chai breaks, or hostel bills in seconds — or snap a receipt photo to extract the merchant, date, amount, and category automatically for your review.
                </p>
              </div>
              <div className="mt-6 pt-5 border-t border-slate-800 grid sm:grid-cols-3 gap-4 text-xs text-slate-300">
                <div>
                  <p className="font-semibold text-white">Search &amp; Filter</p>
                  <p className="text-slate-400 mt-0.5">Filter by category, date range, and amount</p>
                </div>
                <div>
                  <p className="font-semibold text-white">Income Tracking</p>
                  <p className="text-slate-400 mt-0.5">Log allowances, scholarships &amp; freelance gigs</p>
                </div>
                <div>
                  <p className="font-semibold text-white">Review Before Save</p>
                  <p className="text-slate-400 mt-0.5">Confirm every OCR field with full control</p>
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="rounded-2xl bg-[#0F172A] border border-slate-800 p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-mono text-slate-400">02</span>
                  <Bell className="h-5 w-5 text-amber-400" />
                </div>
                <h3 className="text-xl font-bold text-white">
                  Proactive Budget Guardrails
                </h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                  Set monthly and per-category caps. PocketPilot warns you at 70%, alerts you at 90%, and flags daily spikes immediately.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-800 space-y-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-300">Food &amp; Drinks</span>
                  <span className="font-mono tabular-nums text-teal-400">₹1,195 / ₹1,800</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full w-[66%] bg-teal-400 rounded-full" />
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-slate-300">Shopping</span>
                  <span className="font-mono tabular-nums text-rose-400">₹1,299 / ₹1,200</span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full w-full bg-rose-500 rounded-full" />
                </div>
              </div>
            </div>

            {/* Card 3: Analytics Preview */}
            <div
              id="analytics"
              className="rounded-2xl bg-[#0F172A] border border-slate-800 p-7 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-mono text-slate-400">03</span>
                  <PieChart className="h-5 w-5 text-cyan-400" />
                </div>
                <h3 className="text-xl font-bold text-white">
                  Weekly &amp; Monthly Analytics
                </h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                  Spot expensive days, compare month-over-month shifts, and inspect every rupee by category.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-slate-800">
                <div className="flex items-end justify-between gap-2 h-24">
                  {PREVIEW_BARS.map((bar) => (
                    <div
                      key={bar.day}
                      className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end"
                    >
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-teal-600/80 to-cyan-400/90"
                        style={{ height: `${bar.val}%` }}
                        title={`${bar.day}: ${bar.amt}`}
                      />
                      <span className="text-[11px] text-slate-400 font-mono">
                        {bar.day}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Wide Card 4: Savings Goals & Forecast */}
            <div className="md:col-span-2 rounded-2xl bg-[#0F172A] border border-slate-800 p-7 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="text-xs font-mono text-slate-400">04</span>
                  <div className="flex items-center gap-2 text-emerald-400">
                    <Target className="h-5 w-5" />
                    <TrendingUp className="h-5 w-5" />
                  </div>
                </div>
                <h3 className="text-xl font-bold text-white">
                  Savings Goals, Month-End Forecast &amp; AI Saving Tips
                </h3>
                <p className="text-sm text-slate-400 mt-2 leading-relaxed max-w-xl">
                  Save intentionally for a laptop, headphones, or semester trip while our statistical forecast projects your month-end balance and highlights realistic weekly savings.
                </p>
              </div>

              <div className="mt-6 pt-5 border-t border-slate-800 grid sm:grid-cols-2 gap-5">
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-white">
                      Noise-Cancelling Headphones
                    </span>
                    <span className="font-mono tabular-nums text-emerald-400">
                      64% · ₹5,400 / ₹8,500
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full w-[64%] rounded-full bg-emerald-400" />
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-medium text-white">
                      Student Emergency Cushion
                    </span>
                    <span className="font-mono tabular-nums text-teal-400">
                      78% · ₹7,800 / ₹10,000
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full w-[78%] rounded-full bg-teal-400" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Student Benefits + Editorial Visual Split */}
        <section
          id="budgets"
          className="border-y border-slate-800/70 bg-[#0B1222]"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 grid lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-800 min-h-[300px]">
              <Image
                src={deskAmbientImg}
                alt="College student study desk at night with notebook, coffee, and laptop"
                fill
                referrerPolicy="no-referrer"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#080E1A]/90 via-[#080E1A]/35 to-transparent" />
              <div className="absolute bottom-6 left-6 right-6">
                <p className="text-xs font-medium text-teal-300">
                  Designed for Campus Life
                </p>
                <p className="text-lg font-bold text-white mt-1">
                  Stop wondering where your monthly allowance vanished on day 18.
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div>
                <p className="text-xs font-medium text-teal-400">
                  Why Students Switch to PocketPilot
                </p>
                <h2 className="font-display text-3xl font-bold tracking-tight text-white mt-2">
                  Built around real student cashflow, not complex accounting.
                </h2>
              </div>

              <ul className="space-y-4">
                {[
                  {
                    title: 'Private Per-Student Accounts',
                    desc: 'Your records live in isolated Firebase Firestore collections accessible only by your authenticated account.',
                  },
                  {
                    title: 'Statistical Month-End Projections',
                    desc: 'Blends weekday and weekend spending rates so you know early if your budget will run short.',
                  },
                  {
                    title: 'Honest AI & Offline Rule Engine',
                    desc: 'Uses real Gemini analysis on your actual numbers — and switches transparently to deterministic rules whenever offline.',
                  },
                ].map((item) => (
                  <li key={item.title} className="flex items-start gap-3">
                    <div className="h-6 w-6 rounded-lg bg-teal-500/15 text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                      <Check className="h-3.5 w-3.5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {item.title}
                      </p>
                      <p className="text-sm text-slate-400 mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="pt-2 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => openAuth('register')}
                  className="px-5 py-3 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition-colors"
                >
                  Create Free Student Account
                </button>
                <button
                  type="button"
                  onClick={enterDemoMode}
                  className="px-5 py-3 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-200 font-semibold text-sm transition-colors"
                >
                  Launch Interactive Demo
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer id="about" className="bg-[#080E1A] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="font-display text-lg font-bold text-white">
              PocketPilot
            </p>
            <p className="text-xs text-slate-400 mt-1 max-w-md">
              Student expense tracking, budget alerts, and savings goal planning built to make college money management effortless.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-400">
            <a href="#top" className="hover:text-white transition-colors">
              About
            </a>
            <a href="#features" className="hover:text-white transition-colors">
              Features
            </a>
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="hover:text-white transition-colors"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('contact')}
              className="hover:text-white transition-colors"
            >
              Contact
            </button>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8 pt-6 border-t border-slate-800/70 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>© {new Date().getFullYear()} PocketPilot. All rights reserved.</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-500" />
            Educational personal finance tool · User-scoped Firebase data security
          </span>
        </div>
      </footer>

      {/* Auth Modal */}
      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
      />

      {/* Privacy / Contact Footer Modal */}
      <AnimatePresence>
        {infoModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md rounded-2xl bg-[#0F172A] border border-slate-800 p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-white">
                  {infoModal === 'privacy'
                    ? 'Privacy & Data Ownership'
                    : 'Contact PocketPilot'}
                </h3>
                <button
                  type="button"
                  onClick={() => setInfoModal(null)}
                  className="text-slate-400 hover:text-white p-1"
                  aria-label="Close modal"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {infoModal === 'privacy' ? (
                <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
                  <p>
                    Every transaction, budget, savings goal, and notification is scoped strictly to your authenticated Firebase user ID via Firestore security rules.
                  </p>
                  <p>
                    PocketPilot never asks for bank passwords or card PINs. Receipt scans are processed on-demand on our server and are not retained after extraction.
                  </p>
                  <p className="text-xs text-slate-400 pt-2">
                    Demo Mode runs entirely inside your browser session and can be reset or cleared at any time.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Your Email
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@college.edu"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Message
                    </label>
                    <textarea
                      rows={3}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Questions, campus feedback, or feature suggestions..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-900 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 resize-none"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm transition-colors"
                  >
                    Send Message
                  </button>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
