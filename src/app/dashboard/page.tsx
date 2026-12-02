import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { AnalyticsOverviewClient } from '@/components/dashboard/AnalyticsOverviewClient';

export default async function DashboardPage() {
  const session = await requireDashboardSession();

  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <AnalyticsOverviewClient />
    </AppShell>
  );
}
