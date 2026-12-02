import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { SettingsClient } from '@/components/dashboard/SettingsClient';

export default async function SettingsPage() {
  const session = await requireDashboardSession(true);
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <SettingsClient />
    </AppShell>
  );
}
