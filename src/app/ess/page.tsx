import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getJakartaWorkDate } from '@/lib/geofence';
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
          workLocation: true,
          workSchedule: true,
        },
      })
    : null;

  const today = getJakartaWorkDate(new Date());
  const [todayLog, activeLocations] = await Promise.all([
    employee
      ? prisma.attendanceLog.findUnique({
          where: {
            employeeId_workDate: {
              employeeId: employee.id,
              workDate: today,
            },
          },
        })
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
                workLocation:
                  employee.workLocation && employee.workLocation.isActive
                    ? {
                        id: employee.workLocation.id,
                        name: employee.workLocation.name,
                        latitude: employee.workLocation.latitude,
                        longitude: employee.workLocation.longitude,
                        radiusMeters: employee.workLocation.radiusMeters,
                      }
                    : null,
                workSchedule: employee.workSchedule
                  ? {
                      name: employee.workSchedule.name,
                      startTime: employee.workSchedule.startTime,
                      endTime: employee.workSchedule.endTime,
                      gracePeriodMinutes: employee.workSchedule.gracePeriodMinutes,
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
