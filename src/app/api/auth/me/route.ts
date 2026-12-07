import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

export async function GET() {
  try {
    const session = await requireAuth();
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: {
        id: true,
        email: true,
        role: true,
        employee: {
          include: {
            department: true,
            workLocations: { orderBy: { name: 'asc' } },
            workSchedule: true,
            manager: { select: { id: true, fullName: true, nik: true } },
          },
        },
      },
    });
    return jsonOk(user);
  } catch (err) {
    return handleApiError(err);
  }
}
