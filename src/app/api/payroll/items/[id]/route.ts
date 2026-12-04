import { NextRequest } from 'next/server';
import { z } from 'zod';
import { PayrollStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const adjustSchema = z.object({
  otherAdjustment: z.number().int(),
  adjustmentNotes: z.string().max(300).optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const body = adjustSchema.parse(await req.json());

    const item = await prisma.payrollItem.findUnique({
      where: { id },
      include: { period: true },
    });

    if (!item) {
      return jsonError('Item payroll tidak ditemukan', 404);
    }
    if (item.period.status !== PayrollStatus.DRAFT) {
      return jsonError(
        'Penyesuaian hanya dapat dilakukan saat periode berstatus DRAFT',
        409
      );
    }

    const gross =
      item.baseSalary +
      item.fixedAllowance +
      item.dailyAllowanceTotal +
      item.overtimePay +
      body.otherAdjustment;
    const netSalary = Math.max(0, gross - item.lateDeduction);

    const updated = await prisma.payrollItem.update({
      where: { id },
      data: {
        otherAdjustment: body.otherAdjustment,
        adjustmentNotes: body.adjustmentNotes ?? null,
        netSalary,
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'PAYROLL_ITEM_ADJUSTED',
      entityType: 'PayrollItem',
      entityId: id,
      metadata: {
        otherAdjustment: body.otherAdjustment,
        netSalary,
      },
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
