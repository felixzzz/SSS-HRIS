import { NextRequest } from 'next/server';
import { z } from 'zod';
import { EmploymentStatus, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireAuth } from '@/lib/auth';
import { handleApiError, jsonError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const updateEmployeeSchema = z.object({
  role: z.nativeEnum(UserRole).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6, 'Password minimal 6 karakter').optional(),
  fullName: z.string().min(2).max(120).trim().optional(),
  phone: z.string().max(30).optional().nullable(),
  position: z.string().min(2).max(100).trim().optional(),
  employmentStatus: z.nativeEnum(EmploymentStatus).optional(),
  departmentId: z.string().min(1).optional(),
  workLocationIds: z.array(z.string()).optional(),
  workScheduleId: z.string().optional().nullable(),
  managerId: z.string().optional().nullable(),
  allowWfa: z.boolean().optional(),
  annualLeaveQuota: z.number().int().min(0).max(60).optional(),
  baseSalary: z.number().int().min(0).optional(),
  fixedAllowance: z.number().int().min(0).optional(),
  dailyMealAllowance: z.number().int().min(0).optional(),
  dailyTransportAllowance: z.number().int().min(0).optional(),
  overtimeHourlyRate: z.number().int().min(0).optional(),
  bankName: z.string().max(60).optional().nullable(),
  bankAccountNumber: z.string().max(40).optional().nullable(),
  bankAccountHolder: z.string().max(120).optional().nullable(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth(['ADMIN']);
    const { id } = await context.params;
    const data = updateEmployeeSchema.parse(await req.json());

    const existing = await prisma.employee.findUnique({
      where: { id },
      include: { user: { select: { role: true, isActive: true } } },
    });
    if (!existing) {
      return jsonError('Karyawan tidak ditemukan', 404);
    }

    const validWorkLocationIds =
      data.workLocationIds !== undefined
        ? (
            await prisma.workLocation.findMany({
              where: { id: { in: Array.from(new Set(data.workLocationIds)) } },
              select: { id: true },
            })
          ).map((l) => l.id)
        : undefined;

    const newPasswordHash = data.newPassword
      ? await hashPassword(data.newPassword)
      : undefined;

    const shouldUpdateUser =
      (data.role !== undefined && data.role !== existing.user.role) ||
      (data.isActive !== undefined && data.isActive !== existing.user.isActive) ||
      newPasswordHash !== undefined;

    const employeeData = {
      ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
      ...(data.phone !== undefined ? { phone: data.phone } : {}),
      ...(data.position !== undefined ? { position: data.position } : {}),
      ...(data.employmentStatus !== undefined
        ? { employmentStatus: data.employmentStatus }
        : {}),
      ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
      ...(validWorkLocationIds !== undefined
        ? {
            workLocations: {
              set: validWorkLocationIds.map((locId) => ({ id: locId })),
            },
          }
        : {}),
      ...(data.workScheduleId !== undefined
        ? { workScheduleId: data.workScheduleId || null }
        : {}),
      ...(data.managerId !== undefined ? { managerId: data.managerId || null } : {}),
      ...(data.allowWfa !== undefined ? { allowWfa: data.allowWfa } : {}),
      ...(data.annualLeaveQuota !== undefined
        ? { annualLeaveQuota: data.annualLeaveQuota }
        : {}),
      ...(data.baseSalary !== undefined ? { baseSalary: data.baseSalary } : {}),
      ...(data.fixedAllowance !== undefined
        ? { fixedAllowance: data.fixedAllowance }
        : {}),
      ...(data.dailyMealAllowance !== undefined
        ? { dailyMealAllowance: data.dailyMealAllowance }
        : {}),
      ...(data.dailyTransportAllowance !== undefined
        ? { dailyTransportAllowance: data.dailyTransportAllowance }
        : {}),
      ...(data.overtimeHourlyRate !== undefined
        ? { overtimeHourlyRate: data.overtimeHourlyRate }
        : {}),
      ...(data.bankName !== undefined ? { bankName: data.bankName } : {}),
      ...(data.bankAccountNumber !== undefined
        ? { bankAccountNumber: data.bankAccountNumber }
        : {}),
      ...(data.bankAccountHolder !== undefined
        ? { bankAccountHolder: data.bankAccountHolder }
        : {}),
    };

    const employeeInclude = {
      user: { select: { id: true, email: true, role: true, isActive: true } },
      department: true,
      workLocations: { orderBy: { name: 'asc' as const } },
      workSchedule: true,
    };

    const updated = shouldUpdateUser
      ? await prisma.$transaction(
          async (tx) => {
            await tx.user.update({
              where: { id: existing.userId },
              data: {
                ...(data.role !== undefined ? { role: data.role } : {}),
                ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
                ...(newPasswordHash !== undefined
                  ? { passwordHash: newPasswordHash }
                  : {}),
              },
            });

            return tx.employee.update({
              where: { id },
              data: employeeData,
              include: employeeInclude,
            });
          },
          { maxWait: 5000, timeout: 15000 }
        )
      : await prisma.employee.update({
          where: { id },
          data: employeeData,
          include: employeeInclude,
        });

    await recordAuditLog({
      actorUserId: session.userId,
      action: data.newPassword ? 'EMPLOYEE_PASSWORD_RESET' : 'EMPLOYEE_UPDATED',
      entityType: 'Employee',
      entityId: updated.id,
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

    const existing = await prisma.employee.findUnique({
      where: { id },
      select: {
        id: true,
        userId: true,
        nik: true,
        fullName: true,
        _count: {
          select: {
            attendanceLogs: true,
            payrollItems: true,
            overtimeRequests: true,
            leaveRequests: true,
            correctionRequests: true,
            subordinates: true,
            reviewedOvertimes: true,
            reviewedLeaves: true,
            reviewedCorrections: true,
          },
        },
      },
    });

    if (!existing) {
      return jsonError('Karyawan tidak ditemukan', 404);
    }

    if (existing.userId === session.userId) {
      return jsonError('Anda tidak dapat menghapus akun Anda sendiri', 400);
    }

    const c = existing._count;
    const blockers: string[] = [];
    if (c.attendanceLogs > 0) blockers.push(`${c.attendanceLogs} absensi`);
    if (c.payrollItems > 0) blockers.push(`${c.payrollItems} payroll`);
    if (c.overtimeRequests > 0) blockers.push(`${c.overtimeRequests} lembur`);
    if (c.leaveRequests > 0) blockers.push(`${c.leaveRequests} cuti/izin`);
    if (c.correctionRequests > 0) blockers.push(`${c.correctionRequests} koreksi`);
    if (c.subordinates > 0) blockers.push(`${c.subordinates} bawahan`);
    if (c.reviewedOvertimes + c.reviewedLeaves + c.reviewedCorrections > 0) {
      blockers.push('riwayat approval/reviewer');
    }

    if (blockers.length > 0) {
      return jsonError(
        `Tidak dapat menghapus permanen "${existing.fullName}" karena sudah memiliki data (${blockers.join(', ')}). Gunakan Edit → nonaktifkan akun / ubah status ke RESIGNED agar histori tetap aman.`,
        409
      );
    }

    await prisma.user.delete({ where: { id: existing.userId } });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'EMPLOYEE_DELETED',
      entityType: 'Employee',
      entityId: existing.id,
      metadata: { nik: existing.nik, fullName: existing.fullName },
    });

    return jsonOk({ deleted: true, id: existing.id });
  } catch (err) {
    return handleApiError(err);
  }
}
