import { NextRequest } from 'next/server';
import { z } from 'zod';
import { PayrollStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const statusSchema = z.object({
  status: z.enum(['FINALIZED', 'PAID']),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const { status } = statusSchema.parse(await req.json());

    const period = await prisma.payrollPeriod.findUnique({ where: { id } });
    if (!period) {
      return jsonError('Periode payroll tidak ditemukan', 404);
    }

    const updated = await prisma.payrollPeriod.update({
      where: { id },
      data: {
        status: status === 'PAID' ? PayrollStatus.PAID : PayrollStatus.FINALIZED,
        ...(status === 'FINALIZED' ? { finalizedAt: new Date() } : {}),
        ...(status === 'PAID' ? { paidAt: new Date(), finalizedAt: period.finalizedAt ?? new Date() } : {}),
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: `PAYROLL_${status}`,
      entityType: 'PayrollPeriod',
      entityId: period.id,
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
