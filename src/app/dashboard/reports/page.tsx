import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { MonthlyReportClient } from '@/components/dashboard/MonthlyReportClient';

export default async function ReportsPage() {
  const session = await requireDashboardSession();

  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <MonthlyReportClient />
    </AppShell>
  );
}
