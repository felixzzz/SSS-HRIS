import { NextRequest } from 'next/server';
import { z } from 'zod';
import { LatePenaltyType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

import { isOvernightShift } from '@/lib/shift';

const updateScheduleSchema = z.object({
  name: z.string().min(2).max(120).trim().optional(),
  workDays: z.string().regex(/^[1-7](,[1-7])*$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  isOvernight: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  gracePeriodMinutes: z.number().int().min(0).max(120).optional(),
  latePenaltyType: z.nativeEnum(LatePenaltyType).optional(),
  latePenaltyAmount: z.number().int().min(0).optional(),
  isDefault: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const parsed = updateScheduleSchema.parse(await req.json());

    const schedule = await prisma.$transaction(async (tx) => {
      const existing = await tx.workSchedule.findUnique({ where: { id } });
      const nextStart = parsed.startTime ?? existing?.startTime ?? '08:00';
      const nextEnd = parsed.endTime ?? existing?.endTime ?? '17:00';
      const data = {
        ...parsed,
        ...(parsed.isOvernight !== undefined
          ? { isOvernight: parsed.isOvernight }
          : parsed.startTime !== undefined || parsed.endTime !== undefined
            ? { isOvernight: isOvernightShift(nextStart, nextEnd) }
            : {}),
      };

      if (data.isDefault) {
        await tx.workSchedule.updateMany({
          where: { isDefault: true, id: { not: id } },
          data: { isDefault: false },
        });
      }
      return tx.workSchedule.update({
        where: { id },
        data,
      });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'SCHEDULE_UPDATED',
      entityType: 'WorkSchedule',
      entityId: id,
    });

    return jsonOk(schedule);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;

    const total = await prisma.workSchedule.count();
    if (total <= 1) {
      return jsonError('Minimal harus ada 1 jadwal kerja aktif.', 409);
    }

    const existing = await prisma.workSchedule.findUnique({ where: { id } });
    if (!existing) {
      return jsonError('Jadwal kerja tidak ditemukan', 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.employee.updateMany({
        where: { workScheduleId: id },
        data: { workScheduleId: null },
      });
      await tx.workSchedule.delete({ where: { id } });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'SCHEDULE_DELETED',
      entityType: 'WorkSchedule',
      entityId: id,
      metadata: { name: existing.name },
    });

    return jsonOk({ id });
  } catch (err) {
    return handleApiError(err);
  }
}
