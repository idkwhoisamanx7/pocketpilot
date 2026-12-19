'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import {
  Save,
  Upload,
  Sun,
  Moon,
  Lock,
  LogOut,
  RotateCcw,
  Bell,
  AlertCircle,
  Download,
  FileText,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { usePocketPilot } from '../PocketPilotProvider';
import { CURRENCY_CONFIG, type CurrencyCode } from '@/lib/types';
import {
  ANIMAL_AVATARS,
  resolveAvatarSource,
} from '@/lib/animal-avatars';
import { exportReportAsPdf, exportReportAsPng } from '@/lib/export-report';

export function SettingsView() {
  const {
    profile,
    transactions,
    budgets,
    goals,
    isDemoMode,
    updateUserProfile,
    changePassword,
    resetDemoData,
    logout,
    pushToast,
  } = usePocketPilot();

  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [monthlyIncome, setMonthlyIncome] = useState(
    String(profile?.monthly_income || 0)
  );
  const [monthlyBudget, setMonthlyBudget] = useState(
    String(profile?.monthly_budget || 0)
  );
  const [savingsTarget, setSavingsTarget] = useState(
    String(profile?.savings_target || 0)
  );
  const [dailyLimit, setDailyLimit] = useState(
    String(profile?.alert_thresholds?.dailyLimit ?? 500)
  );
  const [currency, setCurrency] = useState<CurrencyCode>(
    profile?.currency || 'INR'
  );
  const [notificationsEnabled, setNotificationsEnabled] = useState(
    profile?.notifications_enabled ?? true
  );
  const [savingProfile, setSavingProfile] = useState(false);

  // Password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [savingPwd, setSavingPwd] = useState(false);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'png' | null>(null);

  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  if (!profile) return null;

  const isDark = profile.theme === 'dark';

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      pushToast({
        title: 'Unsupported File',
        description: 'Upload a JPEG, PNG, or WebP photo.',
        variant: 'warning',
      });
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      pushToast({
        title: 'Image Too Large',
        description: 'Please choose a profile picture under 1.5 MB.',
        variant: 'warning',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl) {
        await updateUserProfile({ avatar_url: dataUrl });
        pushToast({ title: 'Profile Picture Updated', variant: 'success' });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateUserProfile({
        full_name: fullName.trim() || profile.full_name,
        monthly_income: Math.max(0, Number(monthlyIncome) || 0),
        monthly_budget: Math.max(0, Number(monthlyBudget) || 0),
        savings_target: Math.max(0, Number(savingsTarget) || 0),
        currency,
        notifications_enabled: notificationsEnabled,
        alert_thresholds: {
          ...profile.alert_thresholds,
          dailyLimit: Math.max(0, Number(dailyLimit) || 0),
        },
      });
      pushToast({
        title: 'Settings Saved',
        description: 'Your profile and financial preferences have been updated.',
        variant: 'success',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    if (newPwd.length < 8 || !/\d/.test(newPwd) || !/[A-Za-z]/.test(newPwd)) {
      setPwdError(
        'New password must be at least 8 characters and include both letters and numbers.'
      );
      return;
    }
    if (newPwd !== confirmPwd) {
      setPwdError('New passwords do not match.');
      return;
    }

    setSavingPwd(true);
    try {
      await changePassword(currentPwd, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmPwd('');
    } catch (err: unknown) {
      setPwdError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setSavingPwd(false);
    }
  };

  const handleExport = async (format: 'pdf' | 'png') => {
    if (exportingFormat) return;
    setExportingFormat(format);
    try {
      const payload = { profile, transactions, budgets, goals };
      if (format === 'pdf') {
        const result = await exportReportAsPdf(payload);
        pushToast({
          title: 'PDF Report Exported',
          description: `Saved ${result.transactions} transaction${result.transactions === 1 ? '' : 's'} across ${result.pages} page${result.pages === 1 ? '' : 's'}.`,
          variant: 'success',
        });
      } else {
        const result = await exportReportAsPng(payload);
        pushToast({
          title: 'PNG Report Exported',
          description: result.truncated
            ? `Saved the latest ${result.transactions} transactions. Export as PDF to include every record.`
            : `Saved ${result.transactions} transaction${result.transactions === 1 ? '' : 's'} and budget summary as PNG.`,
          variant: result.truncated ? 'warning' : 'success',
        });
      }
    } catch (err: unknown) {
      pushToast({
        title: `Could Not Export ${format.toUpperCase()}`,
        description:
          err instanceof Error
            ? err.message
            : 'Please try again in a moment.',
        variant: 'danger',
      });
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      {/* Profile & Financial Preferences */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-6"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-4">
            <div className="h-16 w-16 rounded-full overflow-hidden bg-slate-100 dark:bg-slate-800 relative shrink-0 border-2 border-slate-200 dark:border-slate-700">
              {(() => {
                const avatar = resolveAvatarSource(
                  profile.avatar_url,
                  profile.id || profile.email
                );
                if (avatar.kind === 'url') {
                  return (
                    <Image
                      src={avatar.src}
                      alt={profile.full_name}
                      fill
                      referrerPolicy="no-referrer"
                      className="object-cover"
                    />
                  );
                }
                return (
                  <Image
                    src={avatar.option.image}
                    alt={`${avatar.option.label} avatar`}
                    fill
                    className={`object-cover ${avatar.option.imgClassName || ''}`}
                  />
                );
              })()}
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {profile.full_name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {profile.email}
                {isDemoMode && ' · Demo Account'}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                >
                  <Upload className="h-3 w-3" />
                  Change Photo
                </button>
                <div className="flex items-center gap-1.5">
                  {ANIMAL_AVATARS.map((opt) => {
                    const current = resolveAvatarSource(
                      profile.avatar_url,
                      profile.id || profile.email
                    );
                    const isActive =
                      current.kind === 'animal' && current.option.id === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void updateUserProfile({ avatar_url: opt.id })}
                        title={`Use ${opt.label} avatar`}
                        aria-label={`Choose ${opt.label} avatar`}
                        className={`relative h-8 w-8 rounded-full overflow-hidden border transition-all ${
                          isActive
                            ? 'border-teal-500 ring-2 ring-teal-500/45 scale-105'
                            : 'border-slate-200 dark:border-slate-700 opacity-80 hover:opacity-100 hover:scale-105'
                        }`}
                      >
                        <Image
                          src={opt.image}
                          alt={`${opt.label} avatar`}
                          fill
                          className={`object-cover ${opt.imgClassName || ''}`}
                        />
                      </button>
                    );
                  })}
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Preferred Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            >
              {(Object.keys(CURRENCY_CONFIG) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {CURRENCY_CONFIG[code].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Default Monthly Pocket Money ({CURRENCY_CONFIG[currency].symbol})
            </label>
            <input
              type="number"
              min="0"
              value={monthlyIncome}
              onChange={(e) => setMonthlyIncome(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Updates this month&apos;s dashboard balance; extra income is added on top.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Monthly Spending Limit ({CURRENCY_CONFIG[currency].symbol})
            </label>
            <input
              type="number"
              min="0"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Monthly Savings Target ({CURRENCY_CONFIG[currency].symbol})
            </label>
            <input
              type="number"
              min="0"
              value={savingsTarget}
              onChange={(e) => setSavingsTarget(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Daily Expense Limit ({CURRENCY_CONFIG[currency].symbol})
            </label>
            <input
              type="number"
              min="0"
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              Used for daily overspend alerts and your Daily Rewards target.
            </p>
          </div>

          <div className="sm:col-span-2 flex items-center justify-between p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4 text-teal-500" />
              <div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Budget Overspending Alerts
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Notify at {profile.alert_thresholds.warning}% /{' '}
                  {profile.alert_thresholds.critical}% /{' '}
                  {profile.alert_thresholds.exceeded}% · Daily limit{' '}
                  {CURRENCY_CONFIG[currency].symbol}
                  {profile.alert_thresholds.dailyLimit ?? 0}
                </p>
              </div>
            </div>
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="h-4 w-4 rounded text-teal-500 focus:ring-teal-500"
              aria-label="Enable budget alerts"
            />
          </div>
        </div>
      </form>

      {/* Appearance Theme Selection */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Interface Theme
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between PocketPilot&apos;s dark navy workspace and crisp daylight mode.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => void updateUserProfile({ theme: 'dark' })}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              isDark
                ? 'bg-slate-800 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            Dark Navy
          </button>
          <button
            type="button"
            onClick={() => void updateUserProfile({ theme: 'light' })}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
              !isDark
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            Daylight
          </button>
        </div>
      </div>

      {/* Export Transaction History & Budget Data */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Download className="h-4 w-4 text-teal-500" />
            Export Financial Data
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Download all {transactions.length} transaction
            {transactions.length === 1 ? '' : 's'}, {budgets.length} category
            budget{budgets.length === 1 ? '' : 's'}
            {goals.length > 0
              ? `, and ${goals.length} savings goal${goals.length === 1 ? '' : 's'}`
              : ''}{' '}
            as a report file.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleExport('pdf')}
            disabled={exportingFormat !== null}
            className="px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {exportingFormat === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileText className="h-3.5 w-3.5" />
            )}
            {exportingFormat === 'pdf' ? 'Generating PDF...' : 'Export PDF'}
          </button>
          <button
            type="button"
            onClick={() => void handleExport('png')}
            disabled={exportingFormat !== null}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {exportingFormat === 'png' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImageIcon className="h-3.5 w-3.5" />
            )}
            {exportingFormat === 'png' ? 'Generating PNG...' : 'Export PNG'}
          </button>
        </div>
      </div>

      {/* Password Management */}
      <form
        onSubmit={handlePasswordSubmit}
        className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Lock className="h-4 w-4 text-teal-500" />
            Password &amp; Account Security
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isDemoMode
              ? 'Demo accounts do not use a personal password. Register a student account to manage credentials.'
              : 'Update your Firebase Authentication password securely.'}
          </p>
        </div>

        {pwdError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{pwdError}</span>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <input
            type="password"
            value={currentPwd}
            onChange={(e) => setCurrentPwd(e.target.value)}
            placeholder="Current password"
            disabled={isDemoMode}
            className="px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white disabled:opacity-50"
            required
          />
          <input
            type="password"
            value={newPwd}
            onChange={(e) => setNewPwd(e.target.value)}
            placeholder="New password (8+ chars)"
            disabled={isDemoMode}
            className="px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white disabled:opacity-50"
            required
          />
          <input
            type="password"
            value={confirmPwd}
            onChange={(e) => setConfirmPwd(e.target.value)}
            placeholder="Confirm new password"
            disabled={isDemoMode}
            className="px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white disabled:opacity-50"
            required
          />
        </div>

        <button
          type="submit"
          disabled={isDemoMode || savingPwd}
          className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors disabled:opacity-50"
        >
          {savingPwd ? 'Updating Password...' : 'Update Password'}
        </button>
      </form>

      {/* Session & Demo Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Session Actions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isDemoMode
              ? 'Reset sample transactions or exit back to the public landing page.'
              : 'Sign out of your active Firebase session on this device.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {isDemoMode && (
            <button
              type="button"
              onClick={resetDemoData}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="h-3.5 w-3.5" />
            {isDemoMode ? 'Exit Demo Mode' : 'Sign Out'}
          </button>
        </div>
      </div>
    </div>
  );
}
