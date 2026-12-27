import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const locationSchema = z.object({
  name: z.string().min(2).max(120).trim(),
  address: z.string().min(3).max(255).trim(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  radiusMeters: z.number().int().min(20).max(10000).default(100),
  isActive: z.boolean().optional().default(true),
});

export async function GET() {
  try {
    await requireAuth();
    const locations = await prisma.workLocation.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { employees: true } } },
    });
    const res = jsonOk(locations);
    res.headers.set('Cache-Control', 'private, max-age=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const data = locationSchema.parse(await req.json());
    const location = await prisma.workLocation.create({ data });
    return jsonOk(location, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
