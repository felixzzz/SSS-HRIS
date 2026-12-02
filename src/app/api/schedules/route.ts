import { NextRequest } from 'next/server';
import { z } from 'zod';
import { LatePenaltyType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const scheduleSchema = z.object({
  name: z.string().min(2).max(120).trim(),
  workDays: z.string().regex(/^[1-7](,[1-7])*$/, 'Format hari kerja: 1,2,3,4,5'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:mm'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Format HH:mm'),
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
    return jsonOk(schedules);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const data = scheduleSchema.parse(await req.json());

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
