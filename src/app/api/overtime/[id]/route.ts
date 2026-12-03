import { NextRequest } from 'next/server';
import { z } from 'zod';
import { OvertimeStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { parseTimeToMinutes } from '@/lib/geofence';
import { recordAuditLog } from '@/lib/audit';

const updateOvertimeSchema = z.object({
  overtimeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  reason: z.string().min(5, 'Alasan lembur minimal 5 karakter').max(300).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await context.params;
    const body = updateOvertimeSchema.parse(await req.json());

    const existing = await prisma.overtimeRequest.findUnique({
      where: { id },
      include: { employee: true },
    });

    if (!existing) {
      return jsonError('Pengajuan lembur tidak ditemukan', 404);
    }

    const isOwner = existing.employeeId === session.employeeId;
    const isAdmin = session.role === 'ADMIN';
    const isManagerOfEmployee =
      session.role === 'MANAGER' && existing.employee.managerId === session.employeeId;

    if (!isOwner && !isAdmin && !isManagerOfEmployee) {
      return jsonError('Anda tidak memiliki akses untuk mengubah lembur ini', 403);
    }

    if (existing.status !== OvertimeStatus.PENDING && !isAdmin) {
      return jsonError('Hanya pengajuan berstatus PENDING yang dapat diubah', 409);
    }

    const startTime = body.startTime ?? existing.startTime;
    const endTime = body.endTime ?? existing.endTime;

    const startMins = parseTimeToMinutes(startTime);
    const endMins = parseTimeToMinutes(endTime);
    let durationMinutes = endMins - startMins;
    if (durationMinutes <= 0) {
      durationMinutes += 24 * 60;
    }
    if (durationMinutes < 30 || durationMinutes > 720) {
      return jsonError('Durasi lembur harus antara 30 menit hingga 12 jam', 400);
    }

    const updated = await prisma.overtimeRequest.update({
      where: { id },
      data: {
        ...(body.overtimeDate
          ? { overtimeDate: new Date(`${body.overtimeDate}T00:00:00.000Z`) }
          : {}),
        startTime,
        endTime,
        durationMinutes,
        ...(body.reason !== undefined ? { reason: body.reason } : {}),
      },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'OVERTIME_UPDATED',
      entityType: 'OvertimeRequest',
      entityId: updated.id,
      metadata: { durationMinutes },
    });

    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
