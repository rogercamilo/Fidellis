import type { ReactNode } from 'react';
import { AppShell } from '../components/AppShell';
import { ScreenTracker } from '../components/ScreenTracker';

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <ScreenTracker />
      <AppShell>{children}</AppShell>
    </>
  );
}
