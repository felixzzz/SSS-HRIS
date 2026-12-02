import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { OvertimeReviewClient } from '@/components/dashboard/OvertimeReviewClient';

export default async function OvertimePage() {
  const session = await requireDashboardSession();
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <OvertimeReviewClient />
    </AppShell>
  );
}
