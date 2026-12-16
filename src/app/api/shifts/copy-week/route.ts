import { NextRequest } from 'next/server';
import { z } from 'zod';
import { EmploymentStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';
import { shiftJakartaDateString } from '@/lib/shift';

const copyWeekSchema = z.object({
  sourceStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  targetStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  departmentId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const body = copyWeekSchema.parse(await req.json());

    if (body.sourceStartDate === body.targetStartDate) {
      return jsonError('Minggu sumber dan minggu tujuan tidak boleh sama', 400);
    }

    const employeeWhere: Record<string, unknown> = {
      employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION] },
    };

    if (session.role === 'MANAGER' && session.employeeId) {
      employeeWhere.OR = [
        { managerId: session.employeeId },
        { id: session.employeeId },
      ];
    }
    if (body.departmentId) {
      employeeWhere.departmentId = body.departmentId;
    }

    const employees = await prisma.employee.findMany({
      where: employeeWhere,
      select: { id: true },
    });
    const employeeIds = employees.map((e) => e.id);
    if (employeeIds.length === 0) {
      return jsonOk({ copiedCount: 0 });
    }

    const sourceStart = new Date(`${body.sourceStartDate}T00:00:00.000Z`);
    const sourceEndStr = shiftJakartaDateString(body.sourceStartDate, 6);
    const sourceEnd = new Date(`${sourceEndStr}T00:00:00.000Z`);

    const sourceAssignments = await prisma.shiftAssignment.findMany({
      where: {
        employeeId: { in: employeeIds },
        shiftDate: { gte: sourceStart, lte: sourceEnd },
      },
    });

    if (sourceAssignments.length === 0) {
      return jsonError('Tidak ada jadwal shift khusus pada minggu sumber untuk disalin', 404);
    }

    const diffMs =
      new Date(`${body.targetStartDate}T00:00:00.000Z`).getTime() - sourceStart.getTime();
    const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));

    const ops = sourceAssignments.map((src) => {
      const srcStr = src.shiftDate.toISOString().slice(0, 10);
      const targetStr = shiftJakartaDateString(srcStr, diffDays);
      const targetDate = new Date(`${targetStr}T00:00:00.000Z`);

      return prisma.shiftAssignment.upsert({
        where: {
          employeeId_shiftDate: {
            employeeId: src.employeeId,
            shiftDate: targetDate,
          },
        },
        create: {
          employeeId: src.employeeId,
          shiftDate: targetDate,
          workScheduleId: src.workScheduleId,
          isOff: src.isOff,
          notes: src.notes,
          createdById: session.userId,
        },
        update: {
          workScheduleId: src.workScheduleId,
          isOff: src.isOff,
          notes: src.notes,
          createdById: session.userId,
        },
      });
    });

    await prisma.$transaction(ops);

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'SHIFT_WEEK_COPIED',
      entityType: 'ShiftAssignment',
      entityId: body.targetStartDate,
      metadata: {
        sourceStartDate: body.sourceStartDate,
        targetStartDate: body.targetStartDate,
        copiedCount: ops.length,
      },
    });

    return jsonOk({ copiedCount: ops.length });
  } catch (err) {
    return handleApiError(err);
  }
}
