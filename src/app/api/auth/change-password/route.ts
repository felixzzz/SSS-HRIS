import { NextRequest } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireAuth, verifyPassword } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Password lama wajib diisi'),
  newPassword: z.string().min(6, 'Password baru minimal 6 karakter'),
});

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const { currentPassword, newPassword } = changePasswordSchema.parse(
      await req.json()
    );

    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      return jsonError('Akun tidak ditemukan', 404);
    }

    const isValid = await verifyPassword(currentPassword, user.passwordHash);
    if (!isValid) {
      return jsonError('Password lama tidak sesuai', 400);
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash },
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: user.id,
    });

    return jsonOk({ updated: true });
  } catch (err) {
    return handleApiError(err);
  }
}
