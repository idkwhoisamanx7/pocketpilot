'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  updateProfile as updateFirebaseAuthProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import {
  createDemoBudgets,
  createDemoGoals,
  createDemoNotifications,
  createDemoProfile,
  createDemoTransactions,
  DEMO_USER_ID,
} from '@/lib/demo-data';
import {
  computeMonthlySummary,
  formatCurrency,
  toISODate,
} from '@/lib/finance-engine';
import type {
  AppNotification,
  AppTab,
  CategoryBudget,
  ExpenseCategory,
  NotificationSeverity,
  SavingsGoal,
  Transaction,
  UserProfile,
} from '@/lib/types';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'default' | 'success' | 'warning' | 'danger';
}

interface DemoStorageShape {
  profile: UserProfile;
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
  notifications: AppNotification[];
}

const DEMO_STORAGE_KEY = 'pocketpilot_demo_state_v1';

interface PocketPilotContextValue {
  authLoading: boolean;
  dataLoading: boolean;
  firebaseUser: User | null;
  isDemoMode: boolean;
  isAuthenticated: boolean;
  profile: UserProfile | null;
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
  notifications: AppNotification[];
  firestoreError: string | null;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  // Auth
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  enterDemoMode: () => void;
  resetDemoData: () => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  // Profile
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void>;
  // Transactions
  addTransaction: (
    tx: Omit<Transaction, 'id' | 'user_id' | 'created_at'>
  ) => Promise<void>;
  updateTransaction: (
    id: string,
    updates: Partial<Omit<Transaction, 'id' | 'user_id' | 'created_at'>>
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  // Budgets
  upsertCategoryBudget: (
    category: ExpenseCategory,
    budgetAmount: number,
    month: number,
    year: number
  ) => Promise<void>;
  deleteCategoryBudget: (id: string) => Promise<void>;
  // Savings Goals
  addSavingsGoal: (
    goal: Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>
  ) => Promise<void>;
  updateSavingsGoal: (
    id: string,
    updates: Partial<Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>>
  ) => Promise<void>;
  contributeToGoal: (id: string, delta: number) => Promise<void>;
  deleteSavingsGoal: (id: string) => Promise<void>;
  // Notifications
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  clearAllNotifications: () => Promise<void>;
  deleteNotification: (id: string) => Promise<void>;
}

const PocketPilotContext = createContext<PocketPilotContextValue | null>(null);

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function buildDefaultProfile(uid: string, fullName: string, email: string): UserProfile {
  return {
    id: uid,
    full_name: fullName || email.split('@')[0] || 'Student',
    email,
    monthly_income: 0,
    monthly_budget: 0,
    savings_target: 0,
    currency: 'INR',
    onboarding_completed: false,
    alert_thresholds: {
      warning: 70,
      critical: 90,
      exceeded: 100,
      dailyLimit: 500,
    },
    notifications_enabled: true,
    theme: 'dark',
    created_at: new Date().toISOString(),
  };
}

function mapFirebaseAuthError(code?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with letters and numbers.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in your Firebase Authentication console. Enable it in Firebase Console → Authentication → Sign-in method, or try Demo Mode.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase. Check your connection and try again.';
    default:
      return 'Authentication failed. Please try again or explore with the Demo Account.';
  }
}

export function PocketPilotProvider({ children }: { children: React.ReactNode }) {
  const [authLoading, setAuthLoading] = useState(true);
  const [dataLoading, setDataLoading] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = makeId('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Sync HTML dark class whenever theme changes
  useEffect(() => {
    const theme = profile?.theme || 'dark';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [profile?.theme]);

  // Persist demo state to localStorage when in demo mode
  useEffect(() => {
    if (!isDemoMode || !profile) return;
    try {
      const payload: DemoStorageShape = {
        profile,
        transactions,
        budgets,
        goals,
        notifications,
      };
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [isDemoMode, profile, transactions, budgets, goals, notifications]);

  // Firebase auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsDemoMode(false);
        setFirestoreError(null);
        setDataLoading(true);
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (snap.exists()) {
            const raw = snap.data() as Partial<UserProfile>;
            setProfile({
              ...buildDefaultProfile(
                user.uid,
                user.displayName || '',
                user.email || ''
              ),
              ...raw,
              id: user.uid,
              alert_thresholds: {
                warning: 70,
                critical: 90,
                exceeded: 100,
                dailyLimit: 500,
                ...(raw.alert_thresholds || {}),
              },
            });
          } else {
            const fresh = buildDefaultProfile(
              user.uid,
              user.displayName || '',
              user.email || ''
            );
            await setDoc(userRef, fresh);
            setProfile(fresh);
          }
        } catch (err) {
          console.error('Firestore profile load error:', err);
          setFirestoreError(
            'Could not sync with Firestore. Ensure Firestore is created in your Firebase project (unisphere-9590b) and apply the included firestore.rules.'
          );
          setProfile(
            buildDefaultProfile(
              user.uid,
              user.displayName || '',
              user.email || ''
            )
          );
        } finally {
          setDataLoading(false);
          setAuthLoading(false);
        }
      } else {
        setAuthLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  // Real-time Firestore collection listeners for authenticated Firebase users
  useEffect(() => {
    if (!firebaseUser || isDemoMode) return;
    const uid = firebaseUser.uid;

    const handleSnapError = (label: string) => (err: Error) => {
      console.error(`Firestore ${label} listener error:`, err);
      setFirestoreError(
        'Firestore permission or connection issue detected. Check your Firebase rules for project unisphere-9590b.'
      );
      setDataLoading(false);
    };

    const unsubTx = onSnapshot(
      query(collection(db, 'transactions'), where('user_id', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Transaction, 'id'>) }))
          .sort((a, b) => {
            if (b.transaction_date !== a.transaction_date) {
              return b.transaction_date.localeCompare(a.transaction_date);
            }
            return b.created_at.localeCompare(a.created_at);
          });
        setTransactions(list);
        setDataLoading(false);
      },
      handleSnapError('transactions')
    );

    const unsubBudgets = onSnapshot(
      query(collection(db, 'budgets'), where('user_id', '==', uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CategoryBudget, 'id'>),
        }));
        setBudgets(list);
      },
      handleSnapError('budgets')
    );

    const unsubGoals = onSnapshot(
      query(collection(db, 'savings_goals'), where('user_id', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) }))
          .sort((a, b) => a.target_date.localeCompare(b.target_date));
        setGoals(list);
      },
      handleSnapError('savings_goals')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('user_id', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AppNotification, 'id'>),
          }))
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        setNotifications(list);
      },
      handleSnapError('notifications')
    );

    return () => {
      unsubTx();
      unsubBudgets();
      unsubGoals();
      unsubNotifs();
    };
  }, [firebaseUser, isDemoMode]);

  const enterDemoMode = useCallback(() => {
    setFirestoreError(null);
    setIsDemoMode(true);
    setActiveTab('overview');
    try {
      const saved = window.localStorage.getItem(DEMO_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as DemoStorageShape;
        if (parsed?.profile && Array.isArray(parsed.transactions)) {
          setProfile(parsed.profile);
          setTransactions(parsed.transactions);
          setBudgets(parsed.budgets || []);
          setGoals(parsed.goals || []);
          setNotifications(parsed.notifications || []);
          pushToast({
            title: 'Demo Account Loaded',
            description: 'Exploring interactive student data for Ananya Sharma.',
            variant: 'default',
          });
          return;
        }
      }
    } catch {
      // Fallback to fresh demo seed
    }

    setProfile(createDemoProfile());
    setTransactions(createDemoTransactions());
    setBudgets(createDemoBudgets());
    setGoals(createDemoGoals());
    setNotifications(createDemoNotifications());
    pushToast({
      title: 'Demo Account Active',
      description: 'All charts, budgets, and actions are live and interactive.',
      variant: 'success',
    });
  }, [pushToast]);

  const resetDemoData = useCallback(() => {
    if (!isDemoMode) return;
    window.localStorage.removeItem(DEMO_STORAGE_KEY);
    setProfile(createDemoProfile());
    setTransactions(createDemoTransactions());
    setBudgets(createDemoBudgets());
    setGoals(createDemoGoals());
    setNotifications(createDemoNotifications());
    pushToast({
      title: 'Demo Data Reset',
      description: 'Restored original sample student transactions and goals.',
      variant: 'default',
    });
  }, [isDemoMode, pushToast]);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setIsDemoMode(false);
        setActiveTab('overview');
        pushToast({
          title: 'Welcome back',
          description: 'Signed in to your PocketPilot account.',
          variant: 'success',
        });
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        throw new Error(mapFirebaseAuthError(code));
      }
    },
    [pushToast]
  );

  const register = useCallback(
    async (fullName: string, email: string, password: string) => {
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password
        );
        await updateFirebaseAuthProfile(cred.user, {
          displayName: fullName.trim(),
        });
        const newProfile = buildDefaultProfile(
          cred.user.uid,
          fullName.trim(),
          email.trim()
        );
        setProfile(newProfile);
        setIsDemoMode(false);
        setActiveTab('overview');
        pushToast({
          title: 'Account Created',
          description: 'Complete your quick budget setup to personalize your dashboard.',
          variant: 'success',
        });
        void setDoc(doc(db, 'users', cred.user.uid), newProfile).catch((err) => {
          console.error('Firestore profile create error:', err);
          setFirestoreError(
            'Could not sync your profile to Firestore. Check your Firebase rules for project unisphere-9590b.'
          );
        });
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        throw new Error(mapFirebaseAuthError(code));
      }
    },
    [pushToast]
  );

  const logout = useCallback(async () => {
    if (isDemoMode) {
      setIsDemoMode(false);
      setProfile(null);
      setTransactions([]);
      setBudgets([]);
      setGoals([]);
      setNotifications([]);
      setActiveTab('overview');
      pushToast({
        title: 'Exited Demo Mode',
        description: 'Returned to the PocketPilot home page.',
        variant: 'default',
      });
      return;
    }
    await signOut(auth);
    setProfile(null);
    setTransactions([]);
    setBudgets([]);
    setGoals([]);
    setNotifications([]);
    setActiveTab('overview');
    pushToast({
      title: 'Signed Out',
      description: 'Your session has been securely closed.',
      variant: 'default',
    });
  }, [isDemoMode, pushToast]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      if (isDemoMode) {
        throw new Error('Password changes are disabled in Demo Mode. Sign up for a personal account to manage passwords.');
      }
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('You must be signed in to update your password.');
      }
      try {
        const cred = EmailAuthProvider.credential(
          firebaseUser.email,
          currentPassword
        );
        await reauthenticateWithCredential(firebaseUser, cred);
        await updatePassword(firebaseUser, newPassword);
        pushToast({
          title: 'Password Updated',
          description: 'Your account password has been changed securely.',
          variant: 'success',
        });
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error('Current password is incorrect.');
        }
        throw new Error(mapFirebaseAuthError(code));
      }
    },
    [firebaseUser, isDemoMode, pushToast]
  );

  const createNotificationInternal = useCallback(
    async (title: string, message: string, type: NotificationSeverity) => {
      if (!profile || !profile.notifications_enabled) return;
      const item: Omit<AppNotification, 'id'> = {
        user_id: isDemoMode ? DEMO_USER_ID : profile.id,
        title,
        message,
        type,
        is_read: false,
        created_at: new Date().toISOString(),
      };
      if (isDemoMode) {
        setNotifications((prev) => [{ id: makeId('notif'), ...item }, ...prev]);
      } else if (firebaseUser) {
        const notifRef = doc(collection(db, 'notifications'));
        const optimisticNotif: AppNotification = { id: notifRef.id, ...item };
        setNotifications((prev) => [
          optimisticNotif,
          ...prev.filter((n) => n.id !== notifRef.id),
        ]);
        void setDoc(notifRef, item).catch((err) => {
          console.error('Firestore notification write error:', err);
          setNotifications((prev) => prev.filter((n) => n.id !== notifRef.id));
        });
      }
    },
    [firebaseUser, isDemoMode, profile]
  );

  const evaluateAlertsForExpense = useCallback(
    async (
      addedTx: Transaction,
      nextTransactions: Transaction[],
      currentProfile: UserProfile
    ) => {
      if (!currentProfile.notifications_enabled || addedTx.type !== 'expense') {
        return;
      }
      const now = new Date();
      const summary = computeMonthlySummary(nextTransactions, currentProfile, now);
      const cur = currentProfile.currency;
      const thresholds = currentProfile.alert_thresholds;

      // 1. Monthly budget check
      if (currentProfile.monthly_budget > 0) {
        const pct = summary.budgetUtilizationPct;
        if (pct >= thresholds.exceeded) {
          const msg = `Monthly spending reached ${formatCurrency(summary.totalExpenses, cur)} (${pct}% of your ${formatCurrency(currentProfile.monthly_budget, cur)} limit).`;
          void createNotificationInternal('Monthly budget exceeded', msg, 'danger');
          pushToast({ title: 'Monthly Budget Exceeded', description: msg, variant: 'danger' });
        } else if (pct >= thresholds.critical) {
          const msg = `You have used ${pct}% of your monthly budget. Only ${formatCurrency(Math.max(0, summary.remainingAllowance), cur)} left.`;
          void createNotificationInternal('Monthly budget nearly exhausted', msg, 'danger');
          pushToast({ title: 'Budget Alert (90%+)', description: msg, variant: 'warning' });
        } else if (pct >= thresholds.warning) {
          const msg = `You crossed ${thresholds.warning}% of your monthly budget (${formatCurrency(summary.totalExpenses, cur)} spent).`;
          void createNotificationInternal('Monthly budget warning', msg, 'warning');
          pushToast({ title: 'Budget Notice', description: msg, variant: 'warning' });
        }
      }

      // 2. Category budget check
      const catBudget = budgets.find(
        (b) =>
          b.category === addedTx.category &&
          b.month === now.getMonth() + 1 &&
          b.year === now.getFullYear() &&
          b.budget_amount > 0
      );
      if (catBudget) {
        const spentInCat =
          summary.categoryTotals.find((c) => c.category === addedTx.category)
            ?.amount || 0;
        const pct = Math.round((spentInCat / catBudget.budget_amount) * 100);
        if (pct >= thresholds.exceeded) {
          const msg = `${addedTx.category} spending (${formatCurrency(spentInCat, cur)}) exceeded its ${formatCurrency(catBudget.budget_amount, cur)} limit.`;
          void createNotificationInternal(`${addedTx.category} budget exceeded`, msg, 'danger');
          pushToast({ title: `${addedTx.category} Over Budget`, description: msg, variant: 'danger' });
        } else if (pct >= thresholds.critical) {
          const msg = `${addedTx.category} is at ${pct}% of its monthly limit.`;
          void createNotificationInternal(`${addedTx.category} nearing limit`, msg, 'warning');
        }
      }

      // 3. Daily limit check
      if (thresholds.dailyLimit > 0 && addedTx.transaction_date === toISODate(now)) {
        const todaySpent = nextTransactions
          .filter(
            (t) =>
              t.type === 'expense' && t.transaction_date === addedTx.transaction_date
          )
          .reduce((s, t) => s + t.amount, 0);
        if (todaySpent > thresholds.dailyLimit) {
          const msg = `Today's expenses reached ${formatCurrency(todaySpent, cur)}, above your ${formatCurrency(thresholds.dailyLimit, cur)} daily limit.`;
          void createNotificationInternal('Daily spending limit exceeded', msg, 'warning');
          pushToast({ title: 'Daily Spend Alert', description: msg, variant: 'warning' });
        }
      }
    },
    [budgets, createNotificationInternal, pushToast]
  );

  const updateUserProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!profile) return;
      const previousProfile = profile;
      const merged: UserProfile = {
        ...profile,
        ...updates,
        alert_thresholds: {
          ...profile.alert_thresholds,
          ...(updates.alert_thresholds || {}),
        },
      };
      setProfile(merged);

      if (!isDemoMode && firebaseUser) {
        void setDoc(doc(db, 'users', firebaseUser.uid), merged, { merge: true }).catch(
          (err) => {
            console.error('Firestore profile update error:', err);
            setProfile(previousProfile);
            setFirestoreError(
              'Could not save profile changes to Firestore. Check your connection or Firebase rules.'
            );
            pushToast({
              title: 'Sync Failed',
              description: 'Profile changes could not be saved to Firestore.',
              variant: 'danger',
            });
          }
        );
        if (updates.full_name && updates.full_name !== firebaseUser.displayName) {
          void updateFirebaseAuthProfile(firebaseUser, {
            displayName: updates.full_name,
          }).catch(() => {
            // Non-blocking Auth displayName sync
          });
        }
      }
    },
    [firebaseUser, isDemoMode, profile, pushToast]
  );

  const sortTransactions = useCallback((list: Transaction[]) => {
    return [...list].sort((a, b) => {
      if (b.transaction_date !== a.transaction_date) {
        return b.transaction_date.localeCompare(a.transaction_date);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, []);

  const addTransaction = useCallback(
    async (tx: Omit<Transaction, 'id' | 'user_id' | 'created_at'>) => {
      if (!profile) return;
      const uid = isDemoMode ? DEMO_USER_ID : profile.id;
      const payload: Omit<Transaction, 'id'> = {
        ...tx,
        user_id: uid,
        created_at: new Date().toISOString(),
      };

      if (isDemoMode) {
        const savedTx: Transaction = { id: makeId('tx'), ...payload };
        const nextList = sortTransactions([savedTx, ...transactions]);
        setTransactions(nextList);
        pushToast({
          title: tx.type === 'expense' ? 'Expense Recorded' : 'Income Added',
          description: `${tx.title} (${formatCurrency(tx.amount, profile.currency)})`,
          variant: 'success',
        });
        void evaluateAlertsForExpense(savedTx, nextList, profile);
      } else if (firebaseUser) {
        const txRef = doc(collection(db, 'transactions'));
        const savedTx: Transaction = { id: txRef.id, ...payload };
        const nextList = sortTransactions([
          savedTx,
          ...transactions.filter((item) => item.id !== txRef.id),
        ]);
        // Instant optimistic UI update
        setTransactions(nextList);
        pushToast({
          title: tx.type === 'expense' ? 'Expense Saved' : 'Income Saved',
          description: `${tx.title} (${formatCurrency(tx.amount, profile.currency)})`,
          variant: 'success',
        });
        // Non-blocking background alert check & Firestore sync
        void evaluateAlertsForExpense(savedTx, nextList, profile);
        void setDoc(txRef, payload).catch((err) => {
          console.error('Firestore transaction write error:', err);
          setTransactions((prev) => prev.filter((item) => item.id !== txRef.id));
          setFirestoreError(
            'Could not save transaction to Firestore. Ensure Firestore is enabled and rules are published for unisphere-9590b.'
          );
          pushToast({
            title: 'Could Not Sync Transaction',
            description: 'Reverted change because Firestore rejected the write.',
            variant: 'danger',
          });
        });
      }
    },
    [
      evaluateAlertsForExpense,
      firebaseUser,
      isDemoMode,
      profile,
      pushToast,
      sortTransactions,
      transactions,
    ]
  );

  const updateTransaction = useCallback(
    async (
      id: string,
      updates: Partial<Omit<Transaction, 'id' | 'user_id' | 'created_at'>>
    ) => {
      const previousList = transactions;
      setTransactions((prev) =>
        sortTransactions(prev.map((t) => (t.id === id ? { ...t, ...updates } : t)))
      );
      pushToast({
        title: 'Transaction Updated',
        variant: 'success',
      });
      if (!isDemoMode && firebaseUser) {
        void updateDoc(doc(db, 'transactions', id), updates).catch((err) => {
          console.error('Firestore transaction update error:', err);
          setTransactions(previousList);
          pushToast({
            title: 'Update Sync Failed',
            description: 'Could not save your transaction edits to Firestore.',
            variant: 'danger',
          });
        });
      }
    },
    [firebaseUser, isDemoMode, pushToast, sortTransactions, transactions]
  );

  const deleteTransaction = useCallback(
    async (id: string) => {
      const previousList = transactions;
      setTransactions((prev) => prev.filter((t) => t.id !== id));
      pushToast({
        title: 'Transaction Deleted',
        variant: 'default',
      });
      if (!isDemoMode && firebaseUser) {
        void deleteDoc(doc(db, 'transactions', id)).catch((err) => {
          console.error('Firestore transaction delete error:', err);
          setTransactions(previousList);
          pushToast({
            title: 'Delete Sync Failed',
            description: 'Could not delete the transaction from Firestore.',
            variant: 'danger',
          });
        });
      }
    },
    [firebaseUser, isDemoMode, pushToast, transactions]
  );

  const upsertCategoryBudget = useCallback(
    async (
      category: ExpenseCategory,
      budgetAmount: number,
      month: number,
      year: number
    ) => {
      if (!profile) return;
      const previousBudgets = budgets;
      const existing = budgets.find(
        (b) => b.category === category && b.month === month && b.year === year
      );
      if (existing) {
        setBudgets((prev) =>
          prev.map((b) =>
            b.id === existing.id ? { ...b, budget_amount: budgetAmount } : b
          )
        );
        if (!isDemoMode && firebaseUser) {
          void updateDoc(doc(db, 'budgets', existing.id), {
            budget_amount: budgetAmount,
          }).catch((err) => {
            console.error('Firestore budget update error:', err);
            setBudgets(previousBudgets);
            pushToast({
              title: 'Budget Sync Failed',
              description: 'Could not update budget in Firestore.',
              variant: 'danger',
            });
          });
        }
      } else {
        const payload: Omit<CategoryBudget, 'id'> = {
          user_id: isDemoMode ? DEMO_USER_ID : profile.id,
          category,
          budget_amount: budgetAmount,
          month,
          year,
        };
        if (isDemoMode) {
          setBudgets((prev) => [...prev, { id: makeId('budget'), ...payload }]);
        } else if (firebaseUser) {
          const budgetRef = doc(collection(db, 'budgets'));
          setBudgets((prev) => [
            ...prev.filter((b) => b.id !== budgetRef.id),
            { id: budgetRef.id, ...payload },
          ]);
          void setDoc(budgetRef, payload).catch((err) => {
            console.error('Firestore budget create error:', err);
            setBudgets(previousBudgets);
            pushToast({
              title: 'Budget Sync Failed',
              description: 'Could not save category budget to Firestore.',
              variant: 'danger',
            });
          });
        }
      }
      pushToast({
        title: 'Budget Saved',
        description: `${category} limit set to ${formatCurrency(budgetAmount, profile.currency)}.`,
        variant: 'success',
      });
    },
    [budgets, firebaseUser, isDemoMode, profile, pushToast]
  );

  const deleteCategoryBudget = useCallback(
    async (id: string) => {
      const previousBudgets = budgets;
      setBudgets((prev) => prev.filter((b) => b.id !== id));
      pushToast({ title: 'Category Budget Removed', variant: 'default' });
      if (!isDemoMode && firebaseUser) {
        void deleteDoc(doc(db, 'budgets', id)).catch((err) => {
          console.error('Firestore budget delete error:', err);
          setBudgets(previousBudgets);
          pushToast({
            title: 'Sync Failed',
            description: 'Could not remove budget from Firestore.',
            variant: 'danger',
          });
        });
      }
    },
    [budgets, firebaseUser, isDemoMode, pushToast]
  );

  const addSavingsGoal = useCallback(
    async (goal: Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>) => {
      if (!profile) return;
      const payload: Omit<SavingsGoal, 'id'> = {
        ...goal,
        user_id: isDemoMode ? DEMO_USER_ID : profile.id,
        created_at: new Date().toISOString(),
      };
      if (isDemoMode) {
        setGoals((prev) => [...prev, { id: makeId('goal'), ...payload }]);
      } else if (firebaseUser) {
        const goalRef = doc(collection(db, 'savings_goals'));
        setGoals((prev) => [
          ...prev.filter((g) => g.id !== goalRef.id),
          { id: goalRef.id, ...payload },
        ]);
        void setDoc(goalRef, payload).catch((err) => {
          console.error('Firestore goal create error:', err);
          setGoals((prev) => prev.filter((g) => g.id !== goalRef.id));
          pushToast({
            title: 'Goal Sync Failed',
            description: 'Could not save savings goal to Firestore.',
            variant: 'danger',
          });
        });
      }
      pushToast({
        title: 'Savings Goal Created',
        description: `${goal.title} — Target ${formatCurrency(goal.target_amount, profile.currency)}`,
        variant: 'success',
      });
    },
    [firebaseUser, isDemoMode, profile, pushToast]
  );

  const updateSavingsGoal = useCallback(
    async (
      id: string,
      updates: Partial<Omit<SavingsGoal, 'id' | 'user_id' | 'created_at'>>
    ) => {
      const previousGoals = goals;
      setGoals((prev) =>
        prev.map((g) => (g.id === id ? { ...g, ...updates } : g))
      );
      pushToast({ title: 'Savings Goal Updated', variant: 'success' });
      if (!isDemoMode && firebaseUser) {
        void updateDoc(doc(db, 'savings_goals', id), updates).catch((err) => {
          console.error('Firestore goal update error:', err);
          setGoals(previousGoals);
          pushToast({
            title: 'Goal Sync Failed',
            description: 'Could not update savings goal in Firestore.',
            variant: 'danger',
          });
        });
      }
    },
    [firebaseUser, goals, isDemoMode, pushToast]
  );

  const contributeToGoal = useCallback(
    async (id: string, delta: number) => {
      const target = goals.find((g) => g.id === id);
      if (!target || !profile) return;
      const previousGoals = goals;
      const nextAmt = Math.max(0, target.current_amount + delta);
      setGoals((prev) =>
        prev.map((g) => (g.id === id ? { ...g, current_amount: nextAmt } : g))
      );
      const reached =
        nextAmt >= target.target_amount &&
        target.current_amount < target.target_amount;
      if (reached) {
        void createNotificationInternal(
          `Goal achieved: ${target.title}`,
          `You reached your ${formatCurrency(target.target_amount, profile.currency)} target!`,
          'success'
        );
      }
      pushToast({
        title: reached ? 'Goal Completed!' : 'Contribution Added',
        description: `${formatCurrency(delta, profile.currency)} added to ${target.title}.`,
        variant: 'success',
      });
      if (!isDemoMode && firebaseUser) {
        void updateDoc(doc(db, 'savings_goals', id), {
          current_amount: nextAmt,
        }).catch((err) => {
          console.error('Firestore goal contribute error:', err);
          setGoals(previousGoals);
          pushToast({
            title: 'Contribution Sync Failed',
            description: 'Could not update goal contribution in Firestore.',
            variant: 'danger',
          });
        });
      }
    },
    [createNotificationInternal, firebaseUser, goals, isDemoMode, profile, pushToast]
  );

  const deleteSavingsGoal = useCallback(
    async (id: string) => {
      const previousGoals = goals;
      setGoals((prev) => prev.filter((g) => g.id !== id));
      pushToast({ title: 'Savings Goal Deleted', variant: 'default' });
      if (!isDemoMode && firebaseUser) {
        void deleteDoc(doc(db, 'savings_goals', id)).catch((err) => {
          console.error('Firestore goal delete error:', err);
          setGoals(previousGoals);
          pushToast({
            title: 'Sync Failed',
            description: 'Could not delete savings goal from Firestore.',
            variant: 'danger',
          });
        });
      }
    },
    [firebaseUser, goals, isDemoMode, pushToast]
  );

  const markNotificationRead = useCallback(
    async (id: string) => {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      if (!isDemoMode && firebaseUser) {
        void updateDoc(doc(db, 'notifications', id), { is_read: true }).catch(
          (err) => console.error('Firestore notification read error:', err)
        );
      }
    },
    [firebaseUser, isDemoMode]
  );

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.is_read);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    if (!isDemoMode && firebaseUser && unread.length > 0) {
      const batch = writeBatch(db);
      unread.forEach((n) =>
        batch.update(doc(db, 'notifications', n.id), { is_read: true })
      );
      void batch.commit().catch((err) =>
        console.error('Firestore mark-all-read error:', err)
      );
    }
  }, [firebaseUser, isDemoMode, notifications]);

  const deleteNotification = useCallback(
    async (id: string) => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      if (!isDemoMode && firebaseUser) {
        void deleteDoc(doc(db, 'notifications', id)).catch((err) =>
          console.error('Firestore delete notification error:', err)
        );
      }
    },
    [firebaseUser, isDemoMode]
  );

  const clearAllNotifications = useCallback(async () => {
    const existing = notifications;
    setNotifications([]);
    pushToast({ title: 'Notifications Cleared', variant: 'default' });
    if (!isDemoMode && firebaseUser && existing.length > 0) {
      const batch = writeBatch(db);
      existing.forEach((n) => batch.delete(doc(db, 'notifications', n.id)));
      void batch.commit().catch((err) =>
        console.error('Firestore clear notifications error:', err)
      );
    }
  }, [firebaseUser, isDemoMode, notifications, pushToast]);

  const value = useMemo<PocketPilotContextValue>(
    () => ({
      authLoading,
      dataLoading,
      firebaseUser,
      isDemoMode,
      isAuthenticated: Boolean(firebaseUser || isDemoMode),
      profile,
      transactions,
      budgets,
      goals,
      notifications,
      firestoreError,
      activeTab,
      setActiveTab,
      toasts,
      pushToast,
      dismissToast,
      login,
      register,
      logout,
      enterDemoMode,
      resetDemoData,
      changePassword,
      updateUserProfile,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      upsertCategoryBudget,
      deleteCategoryBudget,
      addSavingsGoal,
      updateSavingsGoal,
      contributeToGoal,
      deleteSavingsGoal,
      markNotificationRead,
      markAllNotificationsRead,
      clearAllNotifications,
      deleteNotification,
    }),
    [
      authLoading,
      dataLoading,
      firebaseUser,
      isDemoMode,
      profile,
      transactions,
      budgets,
      goals,
      notifications,
      firestoreError,
      activeTab,
      toasts,
      pushToast,
      dismissToast,
      login,
      register,
      logout,
      enterDemoMode,
      resetDemoData,
      changePassword,
      updateUserProfile,
      addTransaction,
      updateTransaction,
      deleteTransaction,
      upsertCategoryBudget,
      deleteCategoryBudget,
      addSavingsGoal,
      updateSavingsGoal,
      contributeToGoal,
      deleteSavingsGoal,
      markNotificationRead,
      markAllNotificationsRead,
      clearAllNotifications,
      deleteNotification,
    ]
  );

  return (
    <PocketPilotContext.Provider value={value}>
      {children}
    </PocketPilotContext.Provider>
  );
}

export function usePocketPilot() {
  const ctx = useContext(PocketPilotContext);
  if (!ctx) {
    throw new Error('usePocketPilot must be used within PocketPilotProvider');
  }
  return ctx;
}
