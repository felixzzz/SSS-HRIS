import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const deptSchema = z.object({
  code: z.string().min(2).max(20).transform((v) => v.toUpperCase().trim()),
  name: z.string().min(2).max(100).trim(),
});

export async function GET() {
  try {
    await requireAuth();
    const departments = await prisma.department.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { employees: true } } },
    });
    const res = jsonOk(departments);
    res.headers.set('Cache-Control', 'private, max-age=60, stale-while-revalidate=300');
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const data = deptSchema.parse(await req.json());
    const dept = await prisma.department.create({ data });
    return jsonOk(dept, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
