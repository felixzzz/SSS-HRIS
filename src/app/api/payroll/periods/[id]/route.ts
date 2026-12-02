import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth(['ADMIN']);
    const { id } = await context.params;

    const period = await prisma.payrollPeriod.findUnique({
      where: { id },
      include: {
        items: {
          orderBy: { employee: { fullName: 'asc' } },
          include: {
            employee: {
              select: {
                id: true,
                nik: true,
                fullName: true,
                position: true,
                bankName: true,
                bankAccountNumber: true,
                bankAccountHolder: true,
                department: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!period) {
      return jsonError('Periode payroll tidak ditemukan', 404);
    }

    return jsonOk(period);
  } catch (err) {
    return handleApiError(err);
  }
}
