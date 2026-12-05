import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { LeaveReviewClient } from '@/components/dashboard/LeaveReviewClient';

export default async function LeaveDashboardPage() {
  const session = await requireDashboardSession();
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <LeaveReviewClient />
    </AppShell>
  );
}
