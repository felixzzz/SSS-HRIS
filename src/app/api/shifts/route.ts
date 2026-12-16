import { NextRequest } from 'next/server';
import { z } from 'zod';
import { EmploymentStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';
import {
  getJakartaDateRangeStrings,
  getJakartaDayOfWeek,
  getTodayJakartaDateString,
  shiftJakartaDateString,
} from '@/lib/shift';

const assignmentItemSchema = z.object({
  employeeId: z.string().min(1),
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format tanggal YYYY-MM-DD'),
  workScheduleId: z.string().nullable().optional(),
  isOff: z.boolean().default(false),
  notes: z.string().max(200).nullable().optional(),
});

const upsertShiftsSchema = z.object({
  assignments: z.array(assignmentItemSchema).min(1).max(500),
});

const deleteShiftSchema = z.object({
  employeeId: z.string().min(1),
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

function getDefaultWeekRange(): { startDate: string; endDate: string } {
  const today = getTodayJakartaDateString();
  const dow = getJakartaDayOfWeek(new Date(`${today}T12:00:00+07:00`)); // 1=Mon..7=Sun
  const startDate = shiftJakartaDateString(today, -(dow - 1));
  const endDate = shiftJakartaDateString(startDate, 6);
  return { startDate, endDate };
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth();
    const params = req.nextUrl.searchParams;
    const defaults = getDefaultWeekRange();

    const startDate = params.get('startDate') || defaults.startDate;
    const endDate = params.get('endDate') || defaults.endDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      return jsonError('Format tanggal harus YYYY-MM-DD', 400);
    }

    const dates = getJakartaDateRangeStrings(startDate, endDate);
    if (dates.length === 0 || dates.length > 45) {
      return jsonError('Rentang tanggal maksimal 45 hari', 400);
    }

    const mineOnly = params.get('mine') === 'true' || session.role === 'EMPLOYEE';
    const departmentId = params.get('departmentId') || undefined;
    const q = params.get('q')?.trim() || '';

    const employeeWhere: Record<string, unknown> = {
      employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION] },
    };

    if (mineOnly) {
      if (!session.employeeId) {
        return jsonError('Akun ini belum terhubung ke data karyawan', 400);
      }
      employeeWhere.id = session.employeeId;
    } else if (session.role === 'MANAGER' && session.employeeId) {
      employeeWhere.OR = [
        { managerId: session.employeeId },
        { id: session.employeeId },
      ];
    }

    if (!mineOnly && departmentId) {
      employeeWhere.departmentId = departmentId;
    }

    if (!mineOnly && q) {
      employeeWhere.AND = [
        {
          OR: [
            { fullName: { contains: q, mode: 'insensitive' } },
            { nik: { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const startDbDate = new Date(`${startDate}T00:00:00.000Z`);
    const endDbDate = new Date(`${endDate}T00:00:00.000Z`);

    const [schedules, employees] = await Promise.all([
      prisma.workSchedule.findMany({
        orderBy: [{ isDefault: 'desc' }, { startTime: 'asc' }],
      }),
      prisma.employee.findMany({
        where: employeeWhere,
        orderBy: { fullName: 'asc' },
        select: {
          id: true,
          nik: true,
          fullName: true,
          position: true,
          workScheduleId: true,
          department: { select: { id: true, name: true, code: true } },
        },
      }),
    ]);

    const employeeIds = employees.map((e) => e.id);
    const assignments =
      employeeIds.length > 0
        ? await prisma.shiftAssignment.findMany({
            where: {
              employeeId: { in: employeeIds },
              shiftDate: { gte: startDbDate, lte: endDbDate },
            },
            include: {
              workSchedule: true,
            },
          })
        : [];

    return jsonOk({
      startDate,
      endDate,
      dates,
      schedules,
      employees,
      assignments: assignments.map((a) => ({
        id: a.id,
        employeeId: a.employeeId,
        workScheduleId: a.workScheduleId,
        shiftDate: a.shiftDate.toISOString().slice(0, 10),
        isOff: a.isOff,
        notes: a.notes,
        workSchedule: a.workSchedule,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const body = upsertShiftsSchema.parse(await req.json());

    const uniqueEmpIds = Array.from(new Set(body.assignments.map((a) => a.employeeId)));

    if (session.role === 'MANAGER') {
      if (!session.employeeId) {
        return jsonError('Akun manager tidak terhubung ke data karyawan', 403);
      }
      const allowedCount = await prisma.employee.count({
        where: {
          id: { in: uniqueEmpIds },
          OR: [
            { managerId: session.employeeId },
            { id: session.employeeId },
          ],
        },
      });
      if (allowedCount !== uniqueEmpIds.length) {
        return jsonError(
          'Manager hanya dapat mengatur shift untuk bawahan atau dirinya sendiri',
          403
        );
      }
    }

    const results = await prisma.$transaction(
      body.assignments.map((item) => {
        const shiftDate = new Date(`${item.shiftDate}T00:00:00.000Z`);
        const workScheduleId = item.isOff ? null : (item.workScheduleId ?? null);
        return prisma.shiftAssignment.upsert({
          where: {
            employeeId_shiftDate: {
              employeeId: item.employeeId,
              shiftDate,
            },
          },
          create: {
            employeeId: item.employeeId,
            shiftDate,
            workScheduleId,
            isOff: item.isOff,
            notes: item.notes ?? null,
            createdById: session.userId,
          },
          update: {
            workScheduleId,
            isOff: item.isOff,
            notes: item.notes ?? null,
            createdById: session.userId,
          },
        });
      })
    );

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'SHIFT_ROSTER_UPDATED',
      entityType: 'ShiftAssignment',
      entityId: results[0]?.id ?? 'bulk',
      metadata: { count: results.length },
    });

    return jsonOk({ updatedCount: results.length });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const body = deleteShiftSchema.parse(await req.json());

    if (session.role === 'MANAGER') {
      if (!session.employeeId) {
        return jsonError('Akun manager tidak terhubung ke data karyawan', 403);
      }
      const allowed = await prisma.employee.findFirst({
        where: {
          id: body.employeeId,
          OR: [
            { managerId: session.employeeId },
            { id: session.employeeId },
          ],
        },
        select: { id: true },
      });
      if (!allowed) {
        return jsonError('Anda tidak berhak mengubah shift karyawan ini', 403);
      }
    }

    const shiftDate = new Date(`${body.shiftDate}T00:00:00.000Z`);
    await prisma.shiftAssignment.deleteMany({
      where: {
        employeeId: body.employeeId,
        shiftDate,
      },
    });

    return jsonOk({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
