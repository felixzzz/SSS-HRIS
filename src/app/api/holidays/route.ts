import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const holidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().min(2).max(100).trim(),
});

export async function GET() {
  try {
    await requireAuth();
    const holidays = await prisma.holiday.findMany({ orderBy: { date: 'asc' } });
    const res = jsonOk(holidays);
    res.headers.set('Cache-Control', 'private, max-age=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const body = holidaySchema.parse(await req.json());
    const created = await prisma.holiday.create({
      data: { date: new Date(`${body.date}T00:00:00.000Z`), name: body.name },
    });
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
