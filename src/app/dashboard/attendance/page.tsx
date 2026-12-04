import { requireDashboardSession } from '@/lib/dashboard-auth';
import { AppShell } from '@/components/AppShell';
import { AttendanceMonitorClient } from '@/components/dashboard/AttendanceMonitorClient';

export default async function AttendancePage() {
  const session = await requireDashboardSession();
  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <AttendanceMonitorClient isAdmin={session.role === 'ADMIN'} />
    </AppShell>
  );
}
