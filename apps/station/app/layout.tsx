import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'ES2 Transit — Station Portal',
  description: 'Station counter, gate check-in, and dispatch portal.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[var(--neutral-50)] text-[var(--neutral-900)] antialiased">
        {children}
      </body>
    </html>
  );
}
