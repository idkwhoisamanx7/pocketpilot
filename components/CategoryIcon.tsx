'use client';

import {
  Utensils,
  Bus,
  GraduationCap,
  ShoppingBag,
  Film,
  Home,
  Smartphone,
  HeartPulse,
  MoreHorizontal,
  Wallet,
  Users,
  Award,
  Briefcase,
  CircleDollarSign,
} from 'lucide-react';
import { getCategoryMeta } from '@/lib/finance-engine';

interface CategoryIconProps {
  category: string;
  type?: 'expense' | 'income';
  size?: 'sm' | 'md' | 'lg';
}

export function CategoryIcon({
  category,
  type = 'expense',
  size = 'md',
}: CategoryIconProps) {
  const dim =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const iconDim =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-5 w-5' : 'h-4 w-4';

  if (type === 'income') {
    const Icon =
      category === 'Monthly Pocket Money'
        ? Wallet
        : category === 'Family Support'
          ? Users
          : category === 'Scholarship'
            ? Award
            : category === 'Part-Time Earnings'
              ? Briefcase
              : CircleDollarSign;

    return (
      <div
        className={`${dim} rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0`}
      >
        <Icon className={iconDim} strokeWidth={1.9} />
      </div>
    );
  }

  const meta = getCategoryMeta(category);
  const Icon =
    category === 'Food and Drinks'
      ? Utensils
      : category === 'Transportation'
        ? Bus
        : category === 'Education'
          ? GraduationCap
          : category === 'Shopping'
            ? ShoppingBag
            : category === 'Entertainment'
              ? Film
              : category === 'Accommodation'
                ? Home
                : category === 'Mobile and Internet'
                  ? Smartphone
                  : category === 'Health'
                    ? HeartPulse
                    : MoreHorizontal;

  return (
    <div
      className={`${dim} rounded-lg ${meta.bgTint} ${meta.textTint} flex items-center justify-center shrink-0`}
    >
      <Icon className={iconDim} strokeWidth={1.9} />
    </div>
  );
}
