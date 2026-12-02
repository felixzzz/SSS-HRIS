import { NextRequest } from 'next/server';
import { z } from 'zod';
import { LatePenaltyType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const updateScheduleSchema = z.object({
  name: z.string().min(2).max(120).trim().optional(),
  workDays: z.string().regex(/^[1-7](,[1-7])*$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  gracePeriodMinutes: z.number().int().min(0).max(120).optional(),
  latePenaltyType: z.nativeEnum(LatePenaltyType).optional(),
  latePenaltyAmount: z.number().int().min(0).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const data = updateScheduleSchema.parse(await req.json());
    const schedule = await prisma.workSchedule.update({
      where: { id },
      data,
    });
    return jsonOk(schedule);
  } catch (err) {
    return handleApiError(err);
  }
}
