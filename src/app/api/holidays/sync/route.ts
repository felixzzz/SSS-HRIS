import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { getIndonesiaHolidaysForYear } from '@/lib/indonesia-holidays';

const syncSchema = z.object({
  year: z.number().int().min(2025).max(2030),
  includeCutiBersama: z.boolean().optional().default(true),
});

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const body = syncSchema.parse(await req.json());

    const items = getIndonesiaHolidaysForYear(body.year, body.includeCutiBersama);
    if (items.length === 0) {
      return jsonError(
        `Data tanggal merah resmi untuk tahun ${body.year} belum tersedia`,
        404
      );
    }

    const result = await prisma.holiday.createMany({
      data: items.map((h) => ({
        date: new Date(`${h.date}T00:00:00.000Z`),
        name: h.name,
      })),
      skipDuplicates: true,
    });

    return jsonOk({
      year: body.year,
      totalSource: items.length,
      added: result.count,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
