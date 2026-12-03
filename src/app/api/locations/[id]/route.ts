import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const updateLocationSchema = z.object({
  name: z.string().min(2).max(120).trim().optional(),
  address: z.string().min(3).max(255).trim().optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  radiusMeters: z.number().int().min(20).max(10000).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const data = updateLocationSchema.parse(await req.json());
    const location = await prisma.workLocation.update({
      where: { id },
      data,
    });
    return jsonOk(location);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;

    const existing = await prisma.workLocation.findUnique({ where: { id } });
    if (!existing) {
      return jsonError('Lokasi tidak ditemukan', 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.employee.updateMany({
        where: { workLocationId: id },
        data: { workLocationId: null },
      });
      await tx.attendanceLog.updateMany({
        where: { checkInLocationId: id },
        data: { checkInLocationId: null },
      });
      await tx.workLocation.delete({ where: { id } });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'LOCATION_DELETED',
      entityType: 'WorkLocation',
      entityId: id,
      metadata: { name: existing.name },
    });

    return jsonOk({ id });
  } catch (err) {
    return handleApiError(err);
  }
}
