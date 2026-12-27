import { NextRequest } from 'next/server';
import { z } from 'zod';
import { LatePenaltyType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

import { isOvernightShift } from '@/lib/shift';

const scheduleSchema = z.object({
  name: z.string().min(2).max(120).trim(),
  workDays: z.string().regex(/^[1-7](,[1-7])*$/, 'Format hari kerja: 1,2,3,4,5,6'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:mm'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:mm'),
  isOvernight: z.boolean().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#2563eb'),
  gracePeriodMinutes: z.number().int().min(0).max(120),
  latePenaltyType: z.nativeEnum(LatePenaltyType),
  latePenaltyAmount: z.number().int().min(0),
  isDefault: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    await requireAuth();
    const schedules = await prisma.workSchedule.findMany({
      orderBy: { createdAt: 'asc' },
      include: { _count: { select: { employees: true } } },
    });
    const res = jsonOk(schedules);
    res.headers.set('Cache-Control', 'private, max-age=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const parsed = scheduleSchema.parse(await req.json());
    const data = {
      ...parsed,
      isOvernight: parsed.isOvernight ?? isOvernightShift(parsed.startTime, parsed.endTime),
    };

    if (data.isDefault) {
      await prisma.workSchedule.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    const schedule = await prisma.workSchedule.create({ data });
    return jsonOk(schedule, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
