import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { AuditLogsClient } from '@/components/dashboard/AuditLogsClient';

export default async function AuditLogsPage() {
  const session = await requireDashboardSession(true);
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <AuditLogsClient />
    </AppShell>
  );
}
