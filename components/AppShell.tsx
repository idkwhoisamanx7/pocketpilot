'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import {
  LayoutDashboard,
  Receipt,
  Wallet,
  SlidersHorizontal,
  Target,
  Settings,
  Bell,
  Plus,
  ChevronLeft,
  ChevronRight,
  LogOut,
  CheckCheck,
  Trash2,
  Sun,
  Moon,
  AlertTriangle,
  ScanLine,
  Menu,
  X,
  Coins,
  UserRound,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { usePocketPilot } from './PocketPilotProvider';
import { AuthModal } from './AuthModal';
import { AdminDetailsModal } from './AdminDetailsModal';
import { NightStarsBackground } from './NightStarsBackground';
import type { AppTab } from '@/lib/types';
import { resolveAvatarSource } from '@/lib/animal-avatars';

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'expenses', label: 'Expenses', icon: Receipt },
  { id: 'income', label: 'Pocket Money', icon: Wallet },
  { id: 'budgets', label: 'Budgets', icon: SlidersHorizontal },
  { id: 'goals', label: 'Savings Goals', icon: Target },
  { id: 'rewards', label: 'Rewards', icon: Coins },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const MOBILE_PRIMARY_TABS: AppTab[] = [
  'overview',
  'expenses',
  'income',
  'budgets',
  'goals',
];

interface AppShellProps {
  children: React.ReactNode;
  onOpenAddExpense: (withScanner?: boolean) => void;
}

export function AppShell({ children, onOpenAddExpense }: AppShellProps) {
  const {
    profile,
    isDemoMode,
    activeTab,
    setActiveTab,
    notifications,
    markNotificationRead,
    markAllNotificationsRead,
    clearAllNotifications,
    deleteNotification,
    logout,
    updateUserProfile,
    firestoreError,
    availableCoins,
  } = usePocketPilot();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const isDark = (profile?.theme || 'dark') === 'dark';

  const toggleTheme = () => {
    void updateUserProfile({ theme: isDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#080E1A] text-slate-900 dark:text-slate-100">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#0B1222] transition-all duration-200 sticky top-0 h-screen ${
          collapsed ? 'w-[76px]' : 'w-[252px]'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
          {!collapsed ? (
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
            >
              PocketPilot
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className="mx-auto font-display text-base font-extrabold text-teal-500"
              aria-label="PocketPilot Dashboard"
            >
              PP
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="h-8 w-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                title={collapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                } ${collapsed ? 'justify-center px-2' : ''}`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800/80 space-y-2">
          {!collapsed && isDemoMode && (
            <div className="p-3 rounded-xl bg-teal-500/10 border border-teal-500/20">
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                Demo Account Active
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Sample data saved locally.
              </p>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="mt-2 w-full py-1.5 px-2.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors"
              >
                Create Real Account
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setAdminModalOpen(true)}
            title={collapsed ? 'Admin Details' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-300 hover:bg-teal-500/10 transition-colors ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            <UserRound className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Admin Details</span>}
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            title={collapsed ? 'Sign Out' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/8 transition-colors ${
              collapsed ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>{isDemoMode ? 'Exit Demo' : 'Sign Out'}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200 dark:border-slate-800/90 bg-white/90 dark:bg-[#080E1A]/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden h-9 w-9 rounded-lg flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <span className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white truncate block">
                PocketPilot
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('rewards')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/25 text-xs font-semibold text-amber-700 dark:text-amber-300 transition-colors whitespace-nowrap"
              title="View Daily Coin Rewards & Bank Redemption"
            >
              <Coins className="h-3.5 w-3.5 text-amber-500 shrink-0" />
              <span className="font-mono tabular-nums">
                {availableCoins.toLocaleString('en-IN')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAddExpense(true)}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <ScanLine className="h-3.5 w-3.5 text-teal-500" />
              Scan Receipt
            </button>

            <button
              type="button"
              onClick={() => onOpenAddExpense(false)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Add Expense
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notification Center Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative h-9 w-9 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Open notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-rose-500 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden z-50"
                  >
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          Notifications
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void markAllNotificationsRead()}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Mark all as read"
                            aria-label="Mark all notifications as read"
                          >
                            <CheckCheck className="h-4 w-4" />
                          </button>
                        )}
                        {notifications.length > 0 && (
                          <button
                            type="button"
                            onClick={() => void clearAllNotifications()}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Clear all"
                            aria-label="Clear all notifications"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                          No budget alerts or notifications yet. You&apos;re all caught up.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n.id}
                            onClick={() => {
                              if (!n.is_read) void markNotificationRead(n.id);
                            }}
                            className={`p-3.5 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                              !n.is_read
                                ? 'bg-teal-500/[0.04]'
                                : 'opacity-75'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                  {n.title}
                                </p>
                                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 leading-relaxed">
                                  {n.message}
                                </p>
                                <p className="text-[11px] text-slate-400 mt-1">
                                  {new Date(n.created_at).toLocaleString('en-IN', {
                                    day: 'numeric',
                                    month: 'short',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                  {' · '}
                                  {n.is_read ? 'Read' : 'Unread'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void deleteNotification(n.id);
                                }}
                                className="text-slate-400 hover:text-rose-500 p-1 shrink-0"
                                aria-label="Remove notification"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* User Profile Button */}
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
              aria-label="Open profile and settings"
            >
              <div className="h-9 w-9 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 relative ring-1 ring-slate-200 dark:ring-slate-700/80">
                {(() => {
                  const avatar = resolveAvatarSource(
                    profile?.avatar_url,
                    profile?.id || profile?.email
                  );
                  if (avatar.kind === 'url') {
                    return (
                      <Image
                        src={avatar.src}
                        alt={profile?.full_name || 'Student Avatar'}
                        fill
                        referrerPolicy="no-referrer"
                        className="object-cover"
                      />
                    );
                  }
                  return (
                    <Image
                      src={avatar.option.image}
                      alt={`${avatar.option.label} avatar for ${profile?.full_name || 'Student'}`}
                      fill
                      className={`object-cover ${avatar.option.imgClassName || ''}`}
                    />
                  );
                })()}
              </div>
              <div className="hidden xl:block text-left max-w-[130px]">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {profile?.full_name || 'Student'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isDemoMode ? 'Demo Account' : profile?.email}
                </p>
              </div>
            </button>
          </div>
        </header>

        {/* Firestore warning banner if project rules block access */}
        {firestoreError && (
          <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{firestoreError}</span>
          </div>
        )}

        {/* Main Scrollable Viewport */}
        <main className="relative flex-1 w-full overflow-hidden bg-white dark:bg-[#02040a] p-4 sm:p-6 pb-24 lg:pb-8 transition-colors duration-200">
          {isDark && <NightStarsBackground />}
          <div className="relative z-10 max-w-[1440px] w-full mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Floating Add Expense Button */}
      <button
        type="button"
        onClick={() => onOpenAddExpense(false)}
        className="sm:hidden fixed right-4 bottom-20 z-30 h-12 w-12 rounded-2xl bg-teal-500 hover:bg-teal-400 text-slate-950 shadow-xl flex items-center justify-center transition-transform active:scale-95"
        aria-label="Add Expense"
      >
        <Plus className="h-5 w-5" strokeWidth={2.5} />
      </button>

      {/* Compact Mobile Bottom Navigation (56px height <= 15% mobile viewport cap) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white/95 dark:bg-[#0B1222]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5">
        {MOBILE_PRIMARY_TABS.map((tabId) => {
          const item = NAV_ITEMS.find((n) => n.id === tabId)!;
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Slide-Over Sidebar Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.18 }}
              className="relative w-64 max-w-[80vw] bg-white dark:bg-[#0B1222] border-r border-slate-200 dark:border-slate-800 h-full flex flex-col z-10"
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
                <span className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  PocketPilot
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 rounded-lg text-slate-500"
                  aria-label="Close navigation menu"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? 'bg-teal-500/12 text-teal-700 dark:text-teal-300 font-semibold'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAdminModalOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-teal-500/10 hover:text-teal-600 dark:hover:text-teal-300 transition-colors"
                >
                  <UserRound className="h-4 w-4" />
                  <span>Admin Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-500"
                >
                  <LogOut className="h-4 w-4" />
                  <span>{isDemoMode ? 'Exit Demo' : 'Sign Out'}</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <AuthModal
        open={authModalOpen}
        initialMode="register"
        onClose={() => setAuthModalOpen(false)}
      />
      <AdminDetailsModal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
      />
    </div>
  );
}
