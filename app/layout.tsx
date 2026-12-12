import type { Metadata } from 'next';
import { Fraunces, Manrope, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const fraunces = Fraunces({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-fraunces',
  display: 'swap',
});

const manrope = Manrope({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-manrope',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PocketPilot — Student Expense Tracker & Budget Planner',
  description:
    'PocketPilot helps college students track daily expenses, control pocket money, monitor budgets, scan receipts, and build smarter financial habits.',
  openGraph: {
    title: 'PocketPilot — Student Expense Tracker & Budget Planner',
    description:
      'Know where every rupee goes before the month runs out. Track expenses, manage budgets, and reach savings goals built for college students.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PocketPilot — Student Expense Tracker',
    description:
      'Track daily expenses, control pocket money, and build smarter student financial habits.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`dark ${fraunces.variable} ${manrope.variable} ${ibmPlexMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className="min-h-screen bg-[#F6F6F3] text-[#111317] dark:bg-[#0A0B0D] dark:text-[#F4F5F7] selection:bg-teal-500/20 selection:text-teal-700 dark:selection:text-teal-200 antialiased"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
