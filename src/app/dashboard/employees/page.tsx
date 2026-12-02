import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { EmployeesClient } from '@/components/dashboard/EmployeesClient';

export default async function EmployeesPage() {
  const session = await requireDashboardSession();
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <EmployeesClient isAdmin={session.role === 'ADMIN'} />
    </AppShell>
  );
}
