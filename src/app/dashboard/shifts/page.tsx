import { AppShell } from '@/components/AppShell';
import { ShiftRosterClient } from '@/components/dashboard/ShiftRosterClient';
import { requireDashboardSession } from '@/lib/dashboard-auth';

export default async function ShiftsPage() {
  const session = await requireDashboardSession();

  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <ShiftRosterClient userRole={session.role} />
    </AppShell>
  );
}
