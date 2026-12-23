import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'ES2 Transit — Admin Back Office',
  description: 'Fleet, routes, finance, and operations administration.',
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
