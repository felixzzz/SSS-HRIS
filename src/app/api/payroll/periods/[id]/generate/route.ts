import { NextRequest } from 'next/server';
import {
  AttendanceStatus,
  EmploymentStatus,
  LatePenaltyType,
  OvertimeStatus,
  PayrollStatus,
} from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { calculateEmployeePayroll } from '@/lib/payroll';
import { recordAuditLog } from '@/lib/audit';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;

    const period = await prisma.payrollPeriod.findUnique({ where: { id } });
    if (!period) {
      return jsonError('Periode payroll tidak ditemukan', 404);
    }
    if (period.status !== PayrollStatus.DRAFT) {
      return jsonError('Hanya periode berstatus DRAFT yang dapat di-generate ulang', 409);
    }

    const defaultSchedule =
      (await prisma.workSchedule.findFirst({ where: { isDefault: true } })) ??
      (await prisma.workSchedule.findFirst());

    const employees = await prisma.employee.findMany({
      where: {
        employmentStatus: { in: [EmploymentStatus.ACTIVE, EmploymentStatus.PROBATION] },
        user: { isActive: true },
      },
      include: { workSchedule: true },
    });

    const [attendanceLogs, overtimeRequests] = await Promise.all([
      prisma.attendanceLog.findMany({
        where: {
          workDate: { gte: period.startDate, lte: period.endDate },
          status: { not: AttendanceStatus.ABSENT },
        },
      }),
      prisma.overtimeRequest.findMany({
        where: {
          overtimeDate: { gte: period.startDate, lte: period.endDate },
          status: OvertimeStatus.APPROVED,
        },
      }),
    ]);

    const items = await prisma.$transaction(async (tx) => {
      await tx.payrollItem.deleteMany({ where: { periodId: period.id } });

      const createdItems = [];
      for (const emp of employees) {
        const empLogs = attendanceLogs.filter((l) => l.employeeId === emp.id);
        const empOvertimes = overtimeRequests.filter((o) => o.employeeId === emp.id);

        const presentDaysCount = empLogs.length;
        const lateDaysCount = empLogs.filter((l) => l.status === AttendanceStatus.LATE).length;
        const totalLateMinutes = empLogs.reduce((acc, l) => acc + l.lateMinutes, 0);
        const approvedOvertimeMinutes = empOvertimes.reduce(
          (acc, o) => acc + o.durationMinutes,
          0
        );

        const schedule = emp.workSchedule ?? defaultSchedule;
        const latePenaltyType = schedule?.latePenaltyType ?? LatePenaltyType.NONE;
        const latePenaltyAmount = schedule?.latePenaltyAmount ?? 0;

        const calc = calculateEmployeePayroll({
          presentDaysCount,
          lateDaysCount,
          approvedOvertimeMinutes,
          baseSalary: emp.baseSalary,
          fixedAllowance: emp.fixedAllowance,
          dailyMealAllowance: emp.dailyMealAllowance,
          dailyTransportAllowance: emp.dailyTransportAllowance,
          overtimeHourlyRate: emp.overtimeHourlyRate,
          latePenaltyType,
          latePenaltyAmount,
        });

        const item = await tx.payrollItem.create({
          data: {
            periodId: period.id,
            employeeId: emp.id,
            presentDaysCount,
            lateDaysCount,
            totalLateMinutes,
            approvedOvertimeMinutes,
            baseSalary: emp.baseSalary,
            fixedAllowance: emp.fixedAllowance,
            dailyAllowanceTotal: calc.dailyAllowanceTotal,
            overtimePay: calc.overtimePay,
            lateDeduction: calc.lateDeduction,
            netSalary: calc.netSalary,
          },
        });
        createdItems.push(item);
      }
      return createdItems;
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'PAYROLL_GENERATED',
      entityType: 'PayrollPeriod',
      entityId: period.id,
      metadata: { count: items.length },
    });

    return jsonOk({ periodId: period.id, generatedCount: items.length });
  } catch (err) {
    return handleApiError(err);
  }
}
