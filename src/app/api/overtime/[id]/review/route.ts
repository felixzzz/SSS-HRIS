import { NextRequest } from 'next/server';
import { z } from 'zod';
import { OvertimeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const reviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  reviewNotes: z.string().max(300).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const { id } = await context.params;
    const body = reviewSchema.parse(await req.json());

    const overtime = await prisma.overtimeRequest.findUnique({
      where: { id },
      include: { employee: true },
    });

    if (!overtime) {
      return jsonError('Pengajuan lembur tidak ditemukan', 404);
    }
    if (overtime.status !== OvertimeStatus.PENDING) {
      return jsonError('Pengajuan lembur sudah diproses sebelumnya', 409);
    }

    if (
      session.role === 'MANAGER' &&
      overtime.employee.managerId !== session.employeeId
    ) {
      return jsonError('Anda hanya dapat menyetujui lembur tim Anda sendiri', 403);
    }

    const updated = await prisma.overtimeRequest.update({
      where: { id },
      data: {
        status:
          body.decision === 'APPROVED'
            ? OvertimeStatus.APPROVED
            : OvertimeStatus.REJECTED,
        reviewedById: session.employeeId,
        reviewedAt: new Date(),
        reviewNotes: body.reviewNotes ?? null,
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: `OVERTIME_${body.decision}`,
      entityType: 'OvertimeRequest',
      entityId: updated.id,
      metadata: { employeeId: overtime.employeeId, durationMinutes: overtime.durationMinutes },
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
