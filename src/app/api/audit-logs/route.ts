import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const PAGE_SIZE = 50;

export async function GET(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const page = Math.max(1, Number(req.nextUrl.searchParams.get('page') ?? 1));
    const where = {
      action: { not: 'LOGIN_FAILED' },
    };

    const [total, rows] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        relationLoadStrategy: 'join',
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { actor: { select: { email: true, role: true } } },
      }),
    ]);

    return jsonOk({
      page,
      pageSize: PAGE_SIZE,
      total,
      totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      rows,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
