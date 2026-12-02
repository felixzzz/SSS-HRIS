import { redirect } from 'next/navigation';
import { getSession, SessionPayload } from './auth';

export async function requireDashboardSession(adminOnly = false): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }
  if (session.role === 'EMPLOYEE') {
    redirect('/ess');
  }
  if (adminOnly && session.role !== 'ADMIN') {
    redirect('/dashboard');
  }
  return session;
}
