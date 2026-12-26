import { WorkSchedule } from '@prisma/client';
import { prisma } from './prisma';
import { getJakartaDateString, getJakartaWorkDate } from './geofence';
import {
  isOvernightShift,
  shiftJakartaDateString,
  shouldUseYesterdayOvernightShift,
} from './shift';

export interface ResolvedShift {
  workDateStr: string;
  workDate: Date;
  isOff: boolean;
  source: 'ASSIGNMENT' | 'EMPLOYEE_DEFAULT' | 'COMPANY_DEFAULT' | 'NONE';
  schedule: WorkSchedule | null;
}

function resolveFromPrefetched(
  dateStr: string,
  assignment: (Awaited<ReturnType<typeof prisma.shiftAssignment.findUnique>> & {
    workSchedule: WorkSchedule | null;
  }) | null,
  employeeWorkSchedule: WorkSchedule | null,
  companyDefaultSchedule: WorkSchedule | null
): ResolvedShift {
  const workDate = new Date(`${dateStr}T00:00:00.000Z`);

  if (assignment) {
    if (assignment.isOff) {
      return {
        workDateStr: dateStr,
        workDate,
        isOff: true,
        source: 'ASSIGNMENT',
        schedule: null,
      };
    }
    if (assignment.workSchedule) {
      return {
        workDateStr: dateStr,
        workDate,
        isOff: false,
        source: 'ASSIGNMENT',
        schedule: assignment.workSchedule,
      };
    }
  }

  if (employeeWorkSchedule) {
    return {
      workDateStr: dateStr,
      workDate,
      isOff: false,
      source: 'EMPLOYEE_DEFAULT',
      schedule: employeeWorkSchedule,
    };
  }

  if (companyDefaultSchedule) {
    return {
      workDateStr: dateStr,
      workDate,
      isOff: false,
      source: 'COMPANY_DEFAULT',
      schedule: companyDefaultSchedule,
    };
  }

  return {
    workDateStr: dateStr,
    workDate,
    isOff: false,
    source: 'NONE',
    schedule: null,
  };
}

export async function resolveShiftForDate(
  employeeId: string,
  dateStr: string,
  employeeWorkSchedule: WorkSchedule | null,
  companyDefaultSchedule: WorkSchedule | null
): Promise<ResolvedShift> {
  const workDate = new Date(`${dateStr}T00:00:00.000Z`);
  const assignment = await prisma.shiftAssignment.findUnique({
    where: {
      employeeId_shiftDate: {
        employeeId,
        shiftDate: workDate,
      },
    },
    include: { workSchedule: true },
  });

  return resolveFromPrefetched(
    dateStr,
    assignment,
    employeeWorkSchedule,
    companyDefaultSchedule
  );
}

/**
 * Resolves the effective shift and workDate for a Check-In happening at `now`,
 * accounting for both ShiftAssignment overrides and overnight shifts from yesterday.
 */
export async function resolveCheckInShift(
  employeeId: string,
  now: Date,
  employeeWorkSchedule: WorkSchedule | null,
  prefetched?: {
    companyDefault?: WorkSchedule | null;
    assignments?: (Awaited<ReturnType<typeof prisma.shiftAssignment.findUnique>> & {
      workSchedule: WorkSchedule | null;
    })[];
  }
): Promise<ResolvedShift> {
  const todayStr = getJakartaDateString(now);
  const yesterdayStr = shiftJakartaDateString(todayStr, -1);
  const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
  const yesterdayDate = new Date(`${yesterdayStr}T00:00:00.000Z`);

  const [companyDefault, assignments] = await Promise.all([
    prefetched && 'companyDefault' in prefetched
      ? Promise.resolve(prefetched.companyDefault ?? null)
      : prisma.workSchedule.findFirst({
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        }),
    prefetched?.assignments
      ? Promise.resolve(prefetched.assignments)
      : prisma.shiftAssignment.findMany({
          where: {
            employeeId,
            shiftDate: { in: [yesterdayDate, todayDate] },
          },
          include: { workSchedule: true },
        }),
  ]);

  const assignmentByDate = new Map(
    assignments.map((a) => [a.shiftDate.toISOString().slice(0, 10), a])
  );

  const yesterdayShift = resolveFromPrefetched(
    yesterdayStr,
    assignmentByDate.get(yesterdayStr) ?? null,
    employeeWorkSchedule,
    companyDefault
  );

  if (!yesterdayShift.isOff && yesterdayShift.schedule) {
    const yesterdaySchedule = yesterdayShift.schedule;
    const overnight =
      yesterdaySchedule.isOvernight ||
      isOvernightShift(yesterdaySchedule.startTime, yesterdaySchedule.endTime);

    if (overnight) {
      const yesterdayLog = await prisma.attendanceLog.findUnique({
        where: {
          employeeId_workDate: {
            employeeId,
            workDate: getJakartaWorkDate(new Date(`${yesterdayStr}T12:00:00+07:00`)),
          },
        },
        select: { id: true },
      });

      if (shouldUseYesterdayOvernightShift(now, yesterdaySchedule, Boolean(yesterdayLog))) {
        return yesterdayShift;
      }
    }
  }

  return resolveFromPrefetched(
    todayStr,
    assignmentByDate.get(todayStr) ?? null,
    employeeWorkSchedule,
    companyDefault
  );
}
