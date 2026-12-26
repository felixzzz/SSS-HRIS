import { NextRequest, NextResponse } from 'next/server';
import {
  AttendanceStatus,
  EmploymentStatus,
  LeaveType,
  OvertimeStatus,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { formatTimeID } from '@/lib/format';
import {
  getJakartaDateRangeStrings,
  getTodayJakartaDateString,
  isWorkDay,
} from '@/lib/shift';
import {
  DEFAULT_WORK_DAYS,
  getIndonesiaHolidaysForMonth,
} from '@/lib/indonesia-holidays';

export type CellKind =
  | 'ON_TIME'
  | 'LATE'
  | 'WFA'
  | 'LEAVE'
  | 'HOLIDAY'
  | 'OFF'
  | 'ABSENT'
  | 'FUTURE';

export interface ReportDayCell {
  date: string;
  kind: CellKind;
  logId: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  lateMinutes: number;
  workDurationMinutes: number;
  locationName: string | null;
  distanceMeters: number | null;
  notes: string | null;
  shiftName: string | null;
  shiftTime: string | null;
  leaveType: LeaveType | null;
  leaveReason: string | null;
  holidayName: string | null;
}

export interface ReportEmployeeSummary {
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  wfaDays: number;
  leaveDays: number;
  absentDays: number;
  totalLateMinutes: number;
  totalWorkMinutes: number;
}

function getMonthBounds(monthStr: string): {
  month: string;
  startDateStr: string;
  endDateStr: string;
  startDbDate: Date;
  endDbDate: Date;
} | null {
  const match = monthStr.match(/^(\d{4})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const monthNum = Number(match[2]);
  if (monthNum < 1 || monthNum > 12 || year < 2000 || year > 2100) return null;

  const daysInMonth = new Date(Date.UTC(year, monthNum, 0)).getUTCDate();
  const startDateStr = `${match[1]}-${match[2]}-01`;
  const endDateStr = `${match[1]}-${match[2]}-${String(daysInMonth).padStart(2, '0')}`;

  return {
    month: `${match[1]}-${match[2]}`,
    startDateStr,
    endDateStr,
    startDbDate: new Date(`${startDateStr}T00:00:00.000Z`),
    endDbDate: new Date(`${endDateStr}T00:00:00.000Z`),
  };
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const params = req.nextUrl.searchParams;
    const todayStr = getTodayJakartaDateString();
    const rawMonth = params.get('month') || todayStr.slice(0, 7);
    const bounds = getMonthBounds(rawMonth);

    if (!bounds) {
      return jsonError('Format bulan harus YYYY-MM', 400);
    }

    const departmentId = params.get('departmentId') || undefined;
    const search = params.get('q')?.trim() || '';
    const format = params.get('format');

    const andConditions: Record<string, unknown>[] = [
      {
        OR: [
          {
            employmentStatus: {
              in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION],
            },
          },
          {
            attendanceLogs: {
              some: {
                workDate: { gte: bounds.startDbDate, lte: bounds.endDbDate },
              },
            },
          },
        ],
      },
    ];

    if (session.role === 'MANAGER') {
      andConditions.push({
        OR: [
          { managerId: session.employeeId ?? '__none__' },
          { id: session.employeeId ?? '__none__' },
        ],
      });
    }

    if (departmentId) {
      andConditions.push({ departmentId });
    }

    if (search) {
      andConditions.push({
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { nik: { contains: search, mode: 'insensitive' } },
        ],
      });
    }

    const employeeWhere = { AND: andConditions };
    const dates = getJakartaDateRangeStrings(bounds.startDateStr, bounds.endDateStr);

    const [
      employees,
      defaultSchedule,
      logs,
      shiftAssignments,
      approvedLeaves,
      holidays,
    ] = await Promise.all([
      prisma.employee.findMany({
        where: employeeWhere,
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          nik: true,
          fullName: true,
          position: true,
          employmentStatus: true,
          department: { select: { id: true, name: true, code: true } },
          workSchedule: {
            select: {
              id: true,
              name: true,
              workDays: true,
              startTime: true,
              endTime: true,
              isOvernight: true,
            },
          },
        },
      }),
      prisma.workSchedule.findFirst({
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        select: {
          id: true,
          name: true,
          workDays: true,
          startTime: true,
          endTime: true,
          isOvernight: true,
        },
      }),
      prisma.attendanceLog.findMany({
        where: {
          workDate: { gte: bounds.startDbDate, lte: bounds.endDbDate },
          employee: employeeWhere,
        },
        select: {
          id: true,
          employeeId: true,
          workDate: true,
          checkInAt: true,
          checkOutAt: true,
          status: true,
          lateMinutes: true,
          workDurationMinutes: true,
          checkInDistanceMeters: true,
          notes: true,
          checkInLocation: { select: { name: true } },
          workSchedule: {
            select: { name: true, startTime: true, endTime: true },
          },
        },
      }),
      prisma.shiftAssignment.findMany({
        where: {
          shiftDate: { gte: bounds.startDbDate, lte: bounds.endDbDate },
          employee: employeeWhere,
        },
        select: {
          employeeId: true,
          shiftDate: true,
          isOff: true,
          workSchedule: {
            select: {
              id: true,
              name: true,
              workDays: true,
              startTime: true,
              endTime: true,
              isOvernight: true,
            },
          },
        },
      }),
      prisma.leaveRequest.findMany({
        where: {
          status: OvertimeStatus.APPROVED,
          startDate: { lte: bounds.endDbDate },
          endDate: { gte: bounds.startDbDate },
          employee: employeeWhere,
        },
        select: {
          employeeId: true,
          type: true,
          startDate: true,
          endDate: true,
          reason: true,
        },
      }),
      prisma.holiday.findMany({
        where: {
          date: { gte: bounds.startDbDate, lte: bounds.endDbDate },
        },
        select: { date: true, name: true },
      }),
    ]);

    const holidayMap = new Map<string, string>();
    // Seed with official Indonesia national holidays for the requested month as fallback
    for (const ih of getIndonesiaHolidaysForMonth(bounds.month, true)) {
      holidayMap.set(ih.date, ih.name);
    }
    // DB entries (custom or synced holidays) take precedence
    for (const h of holidays) {
      holidayMap.set(h.date.toISOString().slice(0, 10), h.name);
    }

    const logMap = new Map<string, (typeof logs)[number]>();
    for (const l of logs) {
      logMap.set(`${l.employeeId}__${l.workDate.toISOString().slice(0, 10)}`, l);
    }

    const shiftMap = new Map<string, (typeof shiftAssignments)[number]>();
    for (const s of shiftAssignments) {
      shiftMap.set(`${s.employeeId}__${s.shiftDate.toISOString().slice(0, 10)}`, s);
    }

    const leavesByEmp = new Map<string, (typeof approvedLeaves)[number][]>();
    for (const lv of approvedLeaves) {
      const list = leavesByEmp.get(lv.employeeId) ?? [];
      list.push(lv);
      leavesByEmp.set(lv.employeeId, list);
    }

    const rows = employees.map((emp) => {
      const empLeaves = leavesByEmp.get(emp.id) ?? [];
      const fallbackSchedule = emp.workSchedule ?? defaultSchedule;

      const summary: ReportEmployeeSummary = {
        presentDays: 0,
        onTimeDays: 0,
        lateDays: 0,
        wfaDays: 0,
        leaveDays: 0,
        absentDays: 0,
        totalLateMinutes: 0,
        totalWorkMinutes: 0,
      };

      const days: ReportDayCell[] = dates.map((dateStr) => {
        const log = logMap.get(`${emp.id}__${dateStr}`);
        const shiftOverride = shiftMap.get(`${emp.id}__${dateStr}`);
        const holidayName = holidayMap.get(dateStr) ?? null;

        const effectiveShift =
          shiftOverride?.workSchedule ?? fallbackSchedule ?? null;
        const shiftName = log?.workSchedule?.name ?? effectiveShift?.name ?? null;
        const shiftTime = log?.workSchedule
          ? `${log.workSchedule.startTime}–${log.workSchedule.endTime}`
          : effectiveShift
            ? `${effectiveShift.startTime}–${effectiveShift.endTime}`
            : null;

        if (log) {
          let kind: CellKind = 'ON_TIME';
          if (log.status === AttendanceStatus.LATE) {
            kind = 'LATE';
            summary.presentDays += 1;
            summary.lateDays += 1;
            summary.totalLateMinutes += log.lateMinutes;
          } else if (log.status === AttendanceStatus.WFA) {
            kind = 'WFA';
            summary.presentDays += 1;
            summary.wfaDays += 1;
          } else if (log.status === AttendanceStatus.ABSENT) {
            kind = 'ABSENT';
            summary.absentDays += 1;
          } else {
            kind = 'ON_TIME';
            summary.presentDays += 1;
            summary.onTimeDays += 1;
          }
          summary.totalWorkMinutes += log.workDurationMinutes;

          return {
            date: dateStr,
            kind,
            logId: log.id,
            checkInTime: formatTimeID(log.checkInAt).replace('.', ':'),
            checkOutTime: log.checkOutAt
              ? formatTimeID(log.checkOutAt).replace('.', ':')
              : null,
            lateMinutes: log.lateMinutes,
            workDurationMinutes: log.workDurationMinutes,
            locationName: log.checkInLocation?.name ?? (log.status === 'WFA' ? 'WFA' : null),
            distanceMeters: log.checkInDistanceMeters,
            notes: log.notes,
            shiftName,
            shiftTime,
            leaveType: null,
            leaveReason: null,
            holidayName,
          };
        }

        if (holidayName) {
          return {
            date: dateStr,
            kind: 'HOLIDAY',
            logId: null,
            checkInTime: null,
            checkOutTime: null,
            lateMinutes: 0,
            workDurationMinutes: 0,
            locationName: null,
            distanceMeters: null,
            notes: null,
            shiftName,
            shiftTime,
            leaveType: null,
            leaveReason: null,
            holidayName,
          };
        }

        const matchedLeave = empLeaves.find((lv) => {
          const s = lv.startDate.toISOString().slice(0, 10);
          const e = lv.endDate.toISOString().slice(0, 10);
          return dateStr >= s && dateStr <= e;
        });

        if (matchedLeave) {
          summary.leaveDays += 1;
          return {
            date: dateStr,
            kind: 'LEAVE',
            logId: null,
            checkInTime: null,
            checkOutTime: null,
            lateMinutes: 0,
            workDurationMinutes: 0,
            locationName: null,
            distanceMeters: null,
            notes: null,
            shiftName,
            shiftTime,
            leaveType: matchedLeave.type,
            leaveReason: matchedLeave.reason,
            holidayName: null,
          };
        }

        let isScheduledWorkDay = false;
        if (shiftOverride) {
          isScheduledWorkDay = !shiftOverride.isOff;
        } else {
          const workDaysStr = fallbackSchedule?.workDays || DEFAULT_WORK_DAYS;
          isScheduledWorkDay = isWorkDay(
            workDaysStr,
            new Date(`${dateStr}T12:00:00+07:00`)
          );
        }

        if (!isScheduledWorkDay) {
          return {
            date: dateStr,
            kind: 'OFF',
            logId: null,
            checkInTime: null,
            checkOutTime: null,
            lateMinutes: 0,
            workDurationMinutes: 0,
            locationName: null,
            distanceMeters: null,
            notes: null,
            shiftName: null,
            shiftTime: null,
            leaveType: null,
            leaveReason: null,
            holidayName: null,
          };
        }

        if (dateStr < todayStr) {
          summary.absentDays += 1;
          return {
            date: dateStr,
            kind: 'ABSENT',
            logId: null,
            checkInTime: null,
            checkOutTime: null,
            lateMinutes: 0,
            workDurationMinutes: 0,
            locationName: null,
            distanceMeters: null,
            notes: null,
            shiftName,
            shiftTime,
            leaveType: null,
            leaveReason: null,
            holidayName: null,
          };
        }

        return {
          date: dateStr,
          kind: 'FUTURE',
          logId: null,
          checkInTime: null,
          checkOutTime: null,
          lateMinutes: 0,
          workDurationMinutes: 0,
          locationName: null,
          distanceMeters: null,
          notes: null,
          shiftName,
          shiftTime,
          leaveType: null,
          leaveReason: null,
          holidayName: null,
        };
      });

      return {
        employee: {
          id: emp.id,
          nik: emp.nik,
          fullName: emp.fullName,
          position: emp.position,
          employmentStatus: emp.employmentStatus,
          department: emp.department,
        },
        summary,
        days,
      };
    });

    if (format === 'csv') {
      const esc = (v: string | number | null | undefined) =>
        `"${String(v ?? '').replace(/"/g, '""')}"`;

      const header = [
        'Bulan',
        'NIK',
        'Nama Karyawan',
        'Departemen',
        'Jabatan',
        'Total Hadir',
        'Tepat Waktu',
        'Terlambat (Hari)',
        'WFA',
        'Cuti/Izin/Sakit',
        'Alpha',
        'Total Menit Telat',
        'Total Jam Kerja',
      ].join(',');

      const csvRows = rows.map((r) =>
        [
          esc(bounds.month),
          esc(r.employee.nik),
          esc(r.employee.fullName),
          esc(r.employee.department.name),
          esc(r.employee.position),
          r.summary.presentDays,
          r.summary.onTimeDays,
          r.summary.lateDays,
          r.summary.wfaDays,
          r.summary.leaveDays,
          r.summary.absentDays,
          r.summary.totalLateMinutes,
          (r.summary.totalWorkMinutes / 60).toFixed(1),
        ].join(',')
      );

      return new NextResponse([header, ...csvRows].join('\n'), {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="laporan-absensi-bulanan-${bounds.month}.csv"`,
        },
      });
    }

    return jsonOk({
      month: bounds.month,
      today: todayStr,
      dates,
      holidays: Array.from(holidayMap.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, name]) => ({ date, name })),
      rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
