import { PayrollStatus } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';

export async function GET() {
  try {
    const session = await requireAuth();
    if (!session.employeeId) {
      return jsonOk([]);
    }

    const payslips = await prisma.payrollItem.findMany({
      where: {
        employeeId: session.employeeId,
        period: {
          status: { in: [PayrollStatus.FINALIZED, PayrollStatus.PAID] },
        },
      },
      orderBy: { period: { startDate: 'desc' } },
      include: {
        period: true,
        employee: {
          select: {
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
    });

    return jsonOk(payslips);
  } catch (err) {
    return handleApiError(err);
  }
}
