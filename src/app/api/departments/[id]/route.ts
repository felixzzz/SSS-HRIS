import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const updateDeptSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(20)
    .transform((v) => v.toUpperCase().trim())
    .optional(),
  name: z.string().min(2).max(100).trim().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const data = updateDeptSchema.parse(await req.json());

    const updated = await prisma.department.update({
      where: { id },
      data,
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'DEPARTMENT_UPDATED',
      entityType: 'Department',
      entityId: id,
    });

    return jsonOk(updated);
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

    const existing = await prisma.department.findUnique({
      where: { id },
      include: { _count: { select: { employees: true } } },
    });

    if (!existing) {
      return jsonError('Departemen tidak ditemukan', 404);
    }
    if (existing._count.employees > 0) {
      return jsonError(
        `Departemen "${existing.name}" masih memiliki ${existing._count.employees} karyawan. Pindahkan karyawan terlebih dahulu.`,
        409
      );
    }

    await prisma.department.delete({ where: { id } });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'DEPARTMENT_DELETED',
      entityType: 'Department',
      entityId: id,
      metadata: { name: existing.name },
    });

    return jsonOk({ id });
  } catch (err) {
    return handleApiError(err);
  }
}
