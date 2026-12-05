import { prisma } from './prisma';

const WINDOW_MINUTES = 15;
export const MAX_FAILED_LOGINS = 5;

function key(email: string, ip: string) {
  return `${email.toLowerCase().trim()}|${ip}`;
}

/**
 * DB-backed login throttle (works across serverless instances, unlike
 * in-memory counters). Failed attempts are stored in AuditLog.
 */
export async function isLoginBlocked(email: string, ip: string): Promise<boolean> {
  const since = new Date(Date.now() - WINDOW_MINUTES * 60 * 1000);
  const failures = await prisma.auditLog.count({
    where: {
      action: 'LOGIN_FAILED',
      entityType: 'Login',
      entityId: key(email, ip),
      createdAt: { gte: since },
    },
  });
  return failures >= MAX_FAILED_LOGINS;
}

export async function recordFailedLogin(email: string, ip: string): Promise<void> {
  await prisma.auditLog.create({
    data: {
      action: 'LOGIN_FAILED',
      entityType: 'Login',
      entityId: key(email, ip),
    },
  });
}

export async function clearFailedLogins(email: string, ip: string): Promise<void> {
  await prisma.auditLog.deleteMany({
    where: { action: 'LOGIN_FAILED', entityType: 'Login', entityId: key(email, ip) },
  });
}
