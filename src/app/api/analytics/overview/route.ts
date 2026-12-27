import { AttendanceStatus, EmploymentStatus, OvertimeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';
import { getJakartaWorkDate } from '@/lib/geofence';

export async function GET() {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const today = getJakartaWorkDate(new Date());
    const sevenDaysAgo = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);

    const empScope =
      session.role === 'MANAGER' && session.employeeId
        ? {
            OR: [{ managerId: session.employeeId }, { id: session.employeeId }],
            employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION] },
            user: { isActive: true },
          }
        : {
            employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION] },
            user: { isActive: true },
          };

    const managerScope =
      session.role === 'MANAGER' && session.employeeId
        ? { employee: { managerId: session.employeeId } }
        : {};

    const [
      totalEmployees,
      todayLogs,
      trendLogs,
      pendingOvertimes,
      pendingCorrections,
      pendingLeaves,
      todayApprovedLeaves,
      todayHoliday,
      departments,
      latestPayroll,
    ] = await Promise.all([
      prisma.employee.count({ where: empScope }),
      prisma.attendanceLog.findMany({
        relationLoadStrategy: 'join',
        where: {
          workDate: today,
          employee: empScope,
        },
        select: {
          employeeId: true,
          status: true,
          employee: { select: { departmentId: true } },
        },
      }),
      prisma.attendanceLog.findMany({
        where: {
          workDate: { gte: sevenDaysAgo, lte: today },
          employee: empScope,
        },
        select: { workDate: true, status: true },
      }),
      prisma.overtimeRequest.count({
        where: {
          status: OvertimeStatus.PENDING,
          ...managerScope,
        },
      }),
      prisma.attendanceCorrection.count({
        where: {
          status: OvertimeStatus.PENDING,
          ...managerScope,
        },
      }),
      prisma.leaveRequest.count({
        where: {
          status: OvertimeStatus.PENDING,
          ...managerScope,
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: OvertimeStatus.APPROVED,
          startDate: { lte: today },
          endDate: { gte: today },
          employee: empScope,
        },
        select: { employeeId: true },
      }),
      prisma.holiday.findUnique({ where: { date: today } }),
      prisma.department.findMany({
        relationLoadStrategy: 'join',
        include: {
          employees: {
            where: empScope,
            select: { id: true },
          },
        },
        orderBy: { name: 'asc' },
      }),
      prisma.payrollPeriod.findFirst({
        relationLoadStrategy: 'join',
        orderBy: { startDate: 'desc' },
        include: { items: { select: { netSalary: true } } },
      }),
    ]);

    const onTimeToday = todayLogs.filter((l) => l.status === AttendanceStatus.ON_TIME).length;
    const lateToday = todayLogs.filter((l) => l.status === AttendanceStatus.LATE).length;
    const wfaToday = todayLogs.filter((l) => l.status === AttendanceStatus.WFA).length;
    const presentToday = todayLogs.length;

    const checkedInIds = new Set(todayLogs.map((l) => l.employeeId));
    const leaveIds = new Set(
      todayApprovedLeaves
        .map((l) => l.employeeId)
        .filter((id) => !checkedInIds.has(id))
    );
    const onLeaveToday = leaveIds.size;
    const isHolidayToday = Boolean(todayHoliday);
    const absentToday = isHolidayToday
      ? 0
      : Math.max(0, totalEmployees - presentToday - onLeaveToday);

    // Build 7-day trend
    const trendMap = new Map<
      string,
      { date: string; onTime: number; late: number; wfa: number }
    >();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      trendMap.set(key, { date: key, onTime: 0, late: 0, wfa: 0 });
    }
    for (const log of trendLogs) {
      const key = log.workDate.toISOString().slice(0, 10);
      const entry = trendMap.get(key);
      if (entry) {
        if (log.status === AttendanceStatus.ON_TIME) entry.onTime += 1;
        else if (log.status === AttendanceStatus.LATE) entry.late += 1;
        else if (log.status === AttendanceStatus.WFA) entry.wfa += 1;
      }
    }

    const departmentBreakdown = departments
      .filter((d) => d.employees.length > 0)
      .map((d) => {
        const present = todayLogs.filter((l) => l.employee.departmentId === d.id).length;
        return {
          id: d.id,
          name: d.name,
          total: d.employees.length,
          presentToday: present,
        };
      });

    return jsonOk({
      totalEmployees,
      presentToday,
      onTimeToday,
      lateToday,
      wfaToday,
      onLeaveToday,
      isHolidayToday,
      holidayName: todayHoliday?.name ?? null,
      absentToday,
      attendanceRate:
        totalEmployees > 0 ? Math.round((presentToday / totalEmployees) * 100) : 0,
      pendingOvertimes,
      pendingCorrections,
      pendingLeaves,
      trend: Array.from(trendMap.values()),
      departmentBreakdown,
      latestPayroll: latestPayroll
        ? {
            id: latestPayroll.id,
            name: latestPayroll.name,
            status: latestPayroll.status,
            totalNet: latestPayroll.items.reduce((acc, i) => acc + i.netSalary, 0),
          }
        : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
