import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { PayrollClient } from '@/components/dashboard/PayrollClient';

export default async function PayrollPage() {
  const session = await requireDashboardSession(true);
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <PayrollClient />
    </AppShell>
  );
}
