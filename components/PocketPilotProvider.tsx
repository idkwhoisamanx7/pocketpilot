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
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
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
  createDemoCoinRedemptions,
  createDemoGoals,
  createDemoNotifications,
  createDemoProfile,
  createDemoRewardClaims,
  createDemoTransactions,
  DEMO_USER_ID,
} from '@/lib/demo-data';
import { getDefaultAnimalAvatarId } from '@/lib/animal-avatars';
import {
  computeMonthlySummary,
  formatCurrency,
  toISODate,
} from '@/lib/finance-engine';
import {
  REWARD_RULES,
  type AppNotification,
  type AppTab,
  type CategoryBudget,
  type CoinRedemption,
  type ExpenseCategory,
  type NotificationSeverity,
  type PayoutMethod,
  type RewardClaim,
  type SavingsGoal,
  type Transaction,
  type UserProfile,
} from '@/lib/types';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: 'default' | 'success' | 'warning' | 'danger';
}

export interface RedeemCoinsInput {
  coins: number;
  payoutMethod: PayoutMethod;
  accountHolderName: string;
  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  upiId?: string;
  creditToIncome?: boolean;
}

interface DemoStorageShape {
  profile: UserProfile;
  transactions: Transaction[];
  budgets: CategoryBudget[];
  goals: SavingsGoal[];
  notifications: AppNotification[];
  rewardClaims?: RewardClaim[];
  coinRedemptions?: CoinRedemption[];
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
  rewardClaims: RewardClaim[];
  coinRedemptions: CoinRedemption[];
  totalCoinsEarned: number;
  totalCoinsRedeemed: number;
  availableCoins: number;
  currentStreak: number;
  firestoreError: string | null;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  // Auth
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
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
  addTransactionsBatch: (
    txs: Array<Omit<Transaction, 'id' | 'user_id' | 'created_at'>>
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
  // Rewards & Bank Redemptions
  claimDailyReward: (dateISO?: string) => Promise<RewardClaim>;
  redeemCoinsToBank: (input: RedeemCoinsInput) => Promise<CoinRedemption>;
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

function buildDefaultProfile(
  uid: string,
  fullName: string,
  email: string
): UserProfile {
  return {
    id: uid,
    full_name: fullName || email.split('@')[0] || 'Student',
    email,
    avatar_url: getDefaultAnimalAvatarId(uid || email),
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
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in popup was closed before completing. Please try again.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain': {
      const host =
        typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized yet. Add it in Firebase Console → project unisphere-9590b → Authentication → Settings → Authorized domains.`;
    }
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not yet enabled in Firebase Console → Authentication → Sign-in method (project unisphere-9590b), or try Demo Mode.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase. Check your connection and try again.';
    default:
      return 'Authentication failed. Please try again or explore with the Demo Account.';
  }
}

function computeCurrentStreak(claims: RewardClaim[]): number {
  if (claims.length === 0) return 0;
  const claimedSet = new Set(claims.map((c) => c.reward_date));
  const cursor = new Date();
  const todayIso = toISODate(cursor);
  if (!claimedSet.has(todayIso)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!claimedSet.has(toISODate(cursor))) {
      return 0;
    }
  }
  let streak = 0;
  while (claimedSet.has(toISODate(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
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
  const [rewardClaims, setRewardClaims] = useState<RewardClaim[]>([]);
  const [coinRedemptions, setCoinRedemptions] = useState<CoinRedemption[]>([]);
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
        rewardClaims,
        coinRedemptions,
      };
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota issues
    }
  }, [
    isDemoMode,
    profile,
    transactions,
    budgets,
    goals,
    notifications,
    rewardClaims,
    coinRedemptions,
  ]);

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

    const unsubClaims = onSnapshot(
      query(collection(db, 'reward_claims'), where('user_id', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<RewardClaim, 'id'>),
          }))
          .sort((a, b) => b.reward_date.localeCompare(a.reward_date));
        setRewardClaims(list);
      },
      (err) => {
        console.error('Firestore reward_claims listener error:', err);
      }
    );

    const unsubRedemptions = onSnapshot(
      query(collection(db, 'coin_redemptions'), where('user_id', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CoinRedemption, 'id'>),
          }))
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        setCoinRedemptions(list);
      },
      (err) => {
        console.error('Firestore coin_redemptions listener error:', err);
      }
    );

    return () => {
      unsubTx();
      unsubBudgets();
      unsubGoals();
      unsubNotifs();
      unsubClaims();
      unsubRedemptions();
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
          setRewardClaims(
            Array.isArray(parsed.rewardClaims)
              ? parsed.rewardClaims
              : createDemoRewardClaims()
          );
          setCoinRedemptions(
            Array.isArray(parsed.coinRedemptions)
              ? parsed.coinRedemptions
              : createDemoCoinRedemptions()
          );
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
    setRewardClaims(createDemoRewardClaims());
    setCoinRedemptions(createDemoCoinRedemptions());
    pushToast({
      title: 'Demo Account Active',
      description: 'All charts, budgets, rewards, and actions are live and interactive.',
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
    setRewardClaims(createDemoRewardClaims());
    setCoinRedemptions(createDemoCoinRedemptions());
    pushToast({
      title: 'Demo Data Reset',
      description: 'Restored original sample student transactions, rewards, and goals.',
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

  const loginWithGoogle = useCallback(async () => {
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      setIsDemoMode(false);
      setActiveTab('overview');
      pushToast({
        title: 'Signed in with Google',
        description: `Welcome${cred.user.displayName ? `, ${cred.user.displayName}` : ''}!`,
        variant: 'success',
      });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      throw new Error(mapFirebaseAuthError(code));
    }
  }, [pushToast]);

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
      setRewardClaims([]);
      setCoinRedemptions([]);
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
    setRewardClaims([]);
    setCoinRedemptions([]);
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

  const addTransactionsBatch = useCallback(
    async (txs: Array<Omit<Transaction, 'id' | 'user_id' | 'created_at'>>) => {
      if (!profile || txs.length === 0) return;
      const uid = isDemoMode ? DEMO_USER_ID : profile.id;
      const nowMs = Date.now();

      if (isDemoMode) {
        const savedItems: Transaction[] = txs.map((tx, idx) => ({
          id: makeId(`tx${idx}`),
          ...tx,
          user_id: uid,
          created_at: new Date(nowMs + idx).toISOString(),
        }));
        const nextList = sortTransactions([...savedItems, ...transactions]);
        setTransactions(nextList);
        const total = savedItems.reduce((sum, item) => sum + item.amount, 0);
        pushToast({
          title:
            savedItems.length === 1
              ? 'Expense Recorded'
              : `Saved ${savedItems.length} Separate Expenses`,
          description:
            savedItems.length === 1
              ? `${savedItems[0].title} (${formatCurrency(savedItems[0].amount, profile.currency)})`
              : `Total ${formatCurrency(total, profile.currency)} added as individual items`,
          variant: 'success',
        });
        const latestExpense = savedItems.find((item) => item.type === 'expense');
        if (latestExpense) {
          void evaluateAlertsForExpense(latestExpense, nextList, profile);
        }
      } else if (firebaseUser) {
        const entries = txs.map((tx, idx) => {
          const txRef = doc(collection(db, 'transactions'));
          const payload: Omit<Transaction, 'id'> = {
            ...tx,
            user_id: uid,
            created_at: new Date(nowMs + idx).toISOString(),
          };
          return { txRef, payload, savedTx: { id: txRef.id, ...payload } as Transaction };
        });
        const idSet = new Set(entries.map((e) => e.savedTx.id));
        const nextList = sortTransactions([
          ...entries.map((e) => e.savedTx),
          ...transactions.filter((item) => !idSet.has(item.id)),
        ]);
        setTransactions(nextList);
        const total = entries.reduce((sum, e) => sum + e.savedTx.amount, 0);
        pushToast({
          title:
            entries.length === 1
              ? 'Expense Saved'
              : `Saved ${entries.length} Separate Expenses`,
          description:
            entries.length === 1
              ? `${entries[0].savedTx.title} (${formatCurrency(entries[0].savedTx.amount, profile.currency)})`
              : `Total ${formatCurrency(total, profile.currency)} added as individual items`,
          variant: 'success',
        });
        const latestExpense = entries.find((e) => e.savedTx.type === 'expense')?.savedTx;
        if (latestExpense) {
          void evaluateAlertsForExpense(latestExpense, nextList, profile);
        }
        for (const { txRef, payload } of entries) {
          void setDoc(txRef, payload).catch((err) => {
            console.error('Firestore batch transaction write error:', err);
            setTransactions((prev) => prev.filter((item) => item.id !== txRef.id));
            setFirestoreError(
              'Could not save some transactions to Firestore. Ensure Firestore is enabled and rules are published for unisphere-9590b.'
            );
            pushToast({
              title: 'Could Not Sync Transaction',
              description: `Reverted "${payload.title}" because Firestore rejected the write.`,
              variant: 'danger',
            });
          });
        }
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

  const totalCoinsEarned = useMemo(
    () => rewardClaims.reduce((sum, c) => sum + c.coins_earned, 0),
    [rewardClaims]
  );

  const totalCoinsRedeemed = useMemo(
    () => coinRedemptions.reduce((sum, r) => sum + r.coins_redeemed, 0),
    [coinRedemptions]
  );

  const availableCoins = useMemo(
    () => Math.max(0, totalCoinsEarned - totalCoinsRedeemed),
    [totalCoinsEarned, totalCoinsRedeemed]
  );

  const currentStreak = useMemo(
    () => computeCurrentStreak(rewardClaims),
    [rewardClaims]
  );

  const claimDailyReward = useCallback(
    async (dateISO?: string): Promise<RewardClaim> => {
      if (!profile) {
        throw new Error('Please sign in to claim daily budget coins.');
      }
      const dailyTarget = profile.alert_thresholds.dailyLimit;
      if (!dailyTarget || dailyTarget <= 0) {
        throw new Error('Set a daily spending target above 0 before claiming coins.');
      }
      const todayISO = toISODate(new Date());
      const targetDate = dateISO || todayISO;
      if (targetDate > todayISO) {
        throw new Error('You cannot claim coins for a future date.');
      }
      if (rewardClaims.some((c) => c.reward_date === targetDate)) {
        throw new Error('Daily coins for this date have already been claimed.');
      }

      const spentAmount = transactions
        .filter((t) => t.type === 'expense' && t.transaction_date === targetDate)
        .reduce((sum, t) => sum + t.amount, 0);

      if (spentAmount > dailyTarget) {
        throw new Error(
          `Spending on ${targetDate} (${formatCurrency(spentAmount, profile.currency)}) exceeded your daily target (${formatCurrency(dailyTarget, profile.currency)}).`
        );
      }

      // Compute streak leading into targetDate
      const d = new Date(`${targetDate}T00:00:00`);
      d.setDate(d.getDate() - 1);
      const prevClaim = rewardClaims.find((c) => c.reward_date === toISODate(d));
      const streakDay = prevClaim ? prevClaim.streak_day + 1 : 1;
      const baseCoins = REWARD_RULES.BASE_DAILY_COINS;
      const streakBonus = Math.min(
        REWARD_RULES.MAX_STREAK_BONUS,
        (streakDay - 1) * REWARD_RULES.STREAK_BONUS_STEP
      );
      const coinsEarned = baseCoins + streakBonus;

      const uid = isDemoMode ? DEMO_USER_ID : profile.id;
      const claimId = `${uid}_${targetDate}`;
      const payload: Omit<RewardClaim, 'id'> = {
        user_id: uid,
        reward_date: targetDate,
        daily_target: dailyTarget,
        spent_amount: Math.round(spentAmount * 100) / 100,
        base_coins: baseCoins,
        streak_bonus: streakBonus,
        coins_earned: coinsEarned,
        streak_day: streakDay,
        claimed_at: new Date().toISOString(),
      };
      const claimRecord: RewardClaim = { id: claimId, ...payload };

      setRewardClaims((prev) =>
        [claimRecord, ...prev.filter((c) => c.id !== claimId)].sort((a, b) =>
          b.reward_date.localeCompare(a.reward_date)
        )
      );

      pushToast({
        title: `+${coinsEarned} Coins Earned!`,
        description:
          streakBonus > 0
            ? `Under your daily target (${streakDay}-day streak includes +${streakBonus} bonus coins).`
            : `Great discipline staying under ${formatCurrency(dailyTarget, profile.currency)}!`,
        variant: 'success',
      });

      void createNotificationInternal(
        `+${coinsEarned} PocketPilot Coins earned`,
        `You stayed under your ${formatCurrency(dailyTarget, profile.currency)} daily target on ${targetDate}.`,
        'success'
      );

      if (!isDemoMode && firebaseUser) {
        void setDoc(doc(db, 'reward_claims', claimId), payload).catch((err) => {
          console.error('Firestore reward_claims write error:', err);
          setRewardClaims((prev) => prev.filter((c) => c.id !== claimId));
          setFirestoreError(
            'Could not save reward claim to Firestore. Make sure the updated firestore.rules are published for project unisphere-9590b.'
          );
          pushToast({
            title: 'Reward Sync Failed',
            description: 'Firestore rejected the coin claim. Check your security rules.',
            variant: 'danger',
          });
        });
      }

      return claimRecord;
    },
    [
      createNotificationInternal,
      firebaseUser,
      isDemoMode,
      profile,
      pushToast,
      rewardClaims,
      transactions,
    ]
  );

  const redeemCoinsToBank = useCallback(
    async (input: RedeemCoinsInput): Promise<CoinRedemption> => {
      if (!profile) {
        throw new Error('Please sign in to redeem coins.');
      }
      const coins = Math.floor(input.coins);
      if (!Number.isFinite(coins) || coins < REWARD_RULES.MIN_REDEEM_COINS) {
        throw new Error(
          `You need at least ${REWARD_RULES.MIN_REDEEM_COINS} coins to redeem.`
        );
      }
      if (coins > availableCoins) {
        throw new Error(
          `Insufficient coin balance. You currently have ${availableCoins} coins available.`
        );
      }

      const holder = input.accountHolderName.trim();
      if (holder.length < 2 || holder.length > 80) {
        throw new Error('Please enter a valid account holder name.');
      }

      let bankName: string | undefined;
      let maskedAccount: string | undefined;
      let ifscCode: string | undefined;
      let upiId: string | undefined;

      if (input.payoutMethod === 'bank_transfer') {
        const cleanBank = (input.bankName || '').trim();
        const digits = (input.accountNumber || '').replace(/\D/g, '');
        const cleanIfsc = (input.ifscCode || '').trim().toUpperCase();

        if (cleanBank.length < 2 || cleanBank.length > 60) {
          throw new Error('Please enter a valid bank name.');
        }
        if (digits.length < 9 || digits.length > 18) {
          throw new Error('Bank account number must be 9 to 18 digits.');
        }
        if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
          throw new Error('Enter a valid 11-character IFSC code (e.g. SBIN0001234).');
        }
        bankName = cleanBank;
        maskedAccount = `••••${digits.slice(-4)}`;
        ifscCode = cleanIfsc;
      } else {
        const cleanUpi = (input.upiId || '').trim().toLowerCase();
        if (!/^[a-z0-9._-]{2,64}@[a-z0-9.-]{2,64}$/.test(cleanUpi)) {
          throw new Error('Enter a valid UPI ID (e.g. yourname@okaxis).');
        }
        upiId = cleanUpi;
      }

      const cashAmount =
        Math.round((coins / REWARD_RULES.COINS_PER_UNIT) * 100) / 100;
      const uid = isDemoMode ? DEMO_USER_ID : profile.id;
      const refNum = `PP-PAY-${Math.floor(100000 + Math.random() * 900000)}`;

      const payload: Omit<CoinRedemption, 'id'> = {
        user_id: uid,
        reference_id: refNum,
        coins_redeemed: coins,
        cash_amount: cashAmount,
        currency: profile.currency,
        payout_method: input.payoutMethod,
        account_holder_name: holder,
        ...(bankName ? { bank_name: bankName } : {}),
        ...(maskedAccount ? { masked_account: maskedAccount } : {}),
        ...(ifscCode ? { ifsc_code: ifscCode } : {}),
        ...(upiId ? { upi_id: upiId } : {}),
        status: 'processing',
        credited_to_income: Boolean(input.creditToIncome),
        created_at: new Date().toISOString(),
      };

      const destinationLabel =
        input.payoutMethod === 'bank_transfer'
          ? `${bankName} (${maskedAccount})`
          : upiId || 'UPI';

      let record: CoinRedemption;
      if (isDemoMode) {
        record = { id: makeId('redeem'), ...payload };
        setCoinRedemptions((prev) => [record, ...prev]);
      } else if (firebaseUser) {
        const redeemRef = doc(collection(db, 'coin_redemptions'));
        record = { id: redeemRef.id, ...payload };
        setCoinRedemptions((prev) => [
          record,
          ...prev.filter((r) => r.id !== redeemRef.id),
        ]);
        void setDoc(redeemRef, payload).catch((err) => {
          console.error('Firestore coin_redemptions write error:', err);
          setCoinRedemptions((prev) => prev.filter((r) => r.id !== redeemRef.id));
          setFirestoreError(
            'Could not save bank redemption to Firestore. Make sure the updated firestore.rules are published for project unisphere-9590b.'
          );
          pushToast({
            title: 'Redemption Sync Failed',
            description: 'Reverted redemption because Firestore rejected the write.',
            variant: 'danger',
          });
        });
      } else {
        throw new Error('Authentication required to redeem coins.');
      }

      if (input.creditToIncome) {
        void addTransaction({
          title: `PocketPilot Coin Reward Payout (${refNum})`,
          amount: cashAmount,
          type: 'income',
          category: 'Other Income',
          payment_method: input.payoutMethod === 'upi' ? 'UPI' : 'Net Banking',
          description: `Redeemed ${coins} coins to ${destinationLabel}`,
          transaction_date: toISODate(new Date()),
        });
      }

      pushToast({
        title: 'Bank Redemption Submitted',
        description: `${coins} coins (${formatCurrency(cashAmount, profile.currency)}) queued to ${destinationLabel}. Ref: ${refNum}`,
        variant: 'success',
      });

      void createNotificationInternal(
        `Coin payout requested (${refNum})`,
        `Redeemed ${coins} coins for ${formatCurrency(cashAmount, profile.currency)} to ${destinationLabel}.`,
        'success'
      );

      return record;
    },
    [
      addTransaction,
      availableCoins,
      createNotificationInternal,
      firebaseUser,
      isDemoMode,
      profile,
      pushToast,
    ]
  );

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
      rewardClaims,
      coinRedemptions,
      totalCoinsEarned,
      totalCoinsRedeemed,
      availableCoins,
      currentStreak,
      firestoreError,
      activeTab,
      setActiveTab,
      toasts,
      pushToast,
      dismissToast,
      login,
      loginWithGoogle,
      register,
      logout,
      enterDemoMode,
      resetDemoData,
      changePassword,
      updateUserProfile,
      addTransaction,
      addTransactionsBatch,
      updateTransaction,
      deleteTransaction,
      upsertCategoryBudget,
      deleteCategoryBudget,
      addSavingsGoal,
      updateSavingsGoal,
      contributeToGoal,
      deleteSavingsGoal,
      claimDailyReward,
      redeemCoinsToBank,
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
      rewardClaims,
      coinRedemptions,
      totalCoinsEarned,
      totalCoinsRedeemed,
      availableCoins,
      currentStreak,
      firestoreError,
      activeTab,
      toasts,
      pushToast,
      dismissToast,
      login,
      loginWithGoogle,
      register,
      logout,
      enterDemoMode,
      resetDemoData,
      changePassword,
      updateUserProfile,
      addTransaction,
      addTransactionsBatch,
      updateTransaction,
      deleteTransaction,
      upsertCategoryBudget,
      deleteCategoryBudget,
      addSavingsGoal,
      updateSavingsGoal,
      contributeToGoal,
      deleteSavingsGoal,
      claimDailyReward,
      redeemCoinsToBank,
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
