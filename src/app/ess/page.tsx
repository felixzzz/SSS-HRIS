import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getJakartaWorkDate } from '@/lib/geofence';
import { resolveCheckInShift } from '@/lib/shift-resolver';
import { AppShell } from '@/components/AppShell';
import { EssPortalClient } from '@/components/ess/EssPortalClient';

export default async function EssPage() {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }

  const employee = session.employeeId
    ? await prisma.employee.findUnique({
        where: { id: session.employeeId },
        include: {
          department: true,
          workLocations: {
            where: { isActive: true },
            orderBy: { name: 'asc' },
          },
          workSchedule: true,
        },
      })
    : null;

  const now = new Date();
  const today = getJakartaWorkDate(now);
  const yesterday = getJakartaWorkDate(new Date(now.getTime() - 24 * 60 * 60 * 1000));

  const [todayLog, resolvedShift, activeLocations] = await Promise.all([
    employee
      ? prisma.attendanceLog.findFirst({
          where: {
            employeeId: employee.id,
            OR: [{ workDate: today }, { workDate: yesterday, checkOutAt: null }],
          },
          orderBy: { workDate: 'desc' },
        })
      : Promise.resolve(null),
    employee
      ? resolveCheckInShift(employee.id, now, employee.workSchedule)
      : Promise.resolve(null),
    prisma.workLocation.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        latitude: true,
        longitude: true,
        radiusMeters: true,
      },
    }),
  ]);

  const effectiveSchedule = resolvedShift?.schedule ?? employee?.workSchedule ?? null;

  return (
    <AppShell
      user={{
        fullName: session.fullName,
        email: session.email,
        role: session.role,
      }}
    >
      <EssPortalClient
        employee={
          employee
            ? {
                id: employee.id,
                nik: employee.nik,
                fullName: employee.fullName,
                position: employee.position,
                allowWfa: employee.allowWfa,
                departmentName: employee.department.name,
                workLocations: employee.workLocations.map((loc) => ({
                  id: loc.id,
                  name: loc.name,
                  latitude: loc.latitude,
                  longitude: loc.longitude,
                  radiusMeters: loc.radiusMeters,
                })),
                isOffToday: resolvedShift?.isOff ?? false,
                workSchedule:
                  !resolvedShift?.isOff && effectiveSchedule
                    ? {
                        name: effectiveSchedule.name,
                        startTime: effectiveSchedule.startTime,
                        endTime: effectiveSchedule.endTime,
                        gracePeriodMinutes: effectiveSchedule.gracePeriodMinutes,
                        isOvernight: effectiveSchedule.isOvernight,
                      }
                    : null,
              }
            : null
        }
        initialTodayLog={
          todayLog
            ? {
                id: todayLog.id,
                checkInAt: todayLog.checkInAt.toISOString(),
                checkOutAt: todayLog.checkOutAt?.toISOString() ?? null,
                status: todayLog.status,
                lateMinutes: todayLog.lateMinutes,
                workDurationMinutes: todayLog.workDurationMinutes,
              }
            : null
        }
        activeLocations={activeLocations}
      />
    </AppShell>
  );
}
