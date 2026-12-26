import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

const createPeriodSchema = z.object({
  name: z.string().min(3).max(80).trim(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export async function GET() {
  try {
    await requireAuth(['ADMIN']);
    const [periods, itemStats] = await Promise.all([
      prisma.payrollPeriod.findMany({
        orderBy: { startDate: 'desc' },
      }),
      prisma.payrollItem.groupBy({
        by: ['periodId'],
        _count: { _all: true },
        _sum: { netSalary: true },
      }),
    ]);

    const statsMap = new Map(itemStats.map((s) => [s.periodId, s]));

    const formatted = periods.map((p) => {
      const stat = statsMap.get(p.id);
      return {
        id: p.id,
        name: p.name,
        startDate: p.startDate,
        endDate: p.endDate,
        status: p.status,
        finalizedAt: p.finalizedAt,
        paidAt: p.paidAt,
        employeeCount: stat?._count._all ?? 0,
        totalNetPayroll: stat?._sum.netSalary ?? 0,
      };
    });

    return jsonOk(formatted);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(['ADMIN']);
    const body = createPeriodSchema.parse(await req.json());
    const period = await prisma.payrollPeriod.create({
      data: {
        name: body.name,
        startDate: new Date(`${body.startDate}T00:00:00.000Z`),
        endDate: new Date(`${body.endDate}T00:00:00.000Z`),
      },
    });
    return jsonOk(period, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
