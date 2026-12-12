'use client';

import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { PocketPilotProvider, usePocketPilot } from './PocketPilotProvider';
import { LandingPage } from './LandingPage';
import { AppShell } from './AppShell';
import { OnboardingModal } from './OnboardingModal';
import { TransactionModal } from './TransactionModal';
import { ToastViewport } from './ToastViewport';
import { OverviewView } from './views/OverviewView';
import { ExpensesView } from './views/ExpensesView';
import { IncomeView } from './views/IncomeView';
import { BudgetsView } from './views/BudgetsView';
import { ReportsView } from './views/ReportsView';
import { InsightsView } from './views/InsightsView';
import { GoalsView } from './views/GoalsView';
import { RewardsView } from './views/RewardsView';
import { SettingsView } from './views/SettingsView';
import type { Transaction } from '@/lib/types';

function PocketPilotWorkspace() {
  const { authLoading, isAuthenticated, activeTab } = usePocketPilot();

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txInitialType, setTxInitialType] = useState<'expense' | 'income'>(
    'expense'
  );
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [openScanner, setOpenScanner] = useState(false);

  const handleOpenAddExpense = (withScanner = false) => {
    setEditingTx(null);
    setTxInitialType('expense');
    setOpenScanner(withScanner);
    setTxModalOpen(true);
  };

  const handleOpenAddIncome = () => {
    setEditingTx(null);
    setTxInitialType('income');
    setOpenScanner(false);
    setTxModalOpen(true);
  };

  const handleEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxInitialType(tx.type);
    setOpenScanner(false);
    setTxModalOpen(true);
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#080E1A] flex flex-col items-center justify-center gap-3 text-slate-300">
        <Loader2 className="h-7 w-7 text-teal-400 animate-spin" />
        <p className="text-sm font-medium">Loading PocketPilot...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <>
        <LandingPage />
        <ToastViewport />
      </>
    );
  }

  return (
    <>
      <AppShell onOpenAddExpense={handleOpenAddExpense}>
        {activeTab === 'overview' && (
          <OverviewView
            onAddExpense={handleOpenAddExpense}
            onEditTransaction={handleEditTransaction}
          />
        )}
        {activeTab === 'expenses' && (
          <ExpensesView
            onAddExpense={handleOpenAddExpense}
            onEditTransaction={handleEditTransaction}
          />
        )}
        {activeTab === 'income' && (
          <IncomeView
            onAddIncome={handleOpenAddIncome}
            onEditTransaction={handleEditTransaction}
          />
        )}
        {activeTab === 'budgets' && <BudgetsView />}
        {activeTab === 'reports' && <ReportsView />}
        {activeTab === 'insights' && <InsightsView />}
        {activeTab === 'goals' && <GoalsView />}
        {activeTab === 'rewards' && <RewardsView />}
        {activeTab === 'settings' && <SettingsView />}
      </AppShell>

      <OnboardingModal />

      <TransactionModal
        open={txModalOpen}
        initialType={txInitialType}
        editingTransaction={editingTx}
        openReceiptScanner={openScanner}
        onClose={() => setTxModalOpen(false)}
      />

      <ToastViewport />
    </>
  );
}

export function PocketPilotApp() {
  return (
    <PocketPilotProvider>
      <PocketPilotWorkspace />
    </PocketPilotProvider>
  );
}
