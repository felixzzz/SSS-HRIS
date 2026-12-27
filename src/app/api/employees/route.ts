import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { EmploymentStatus, UserRole } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { hashPassword, requireAuth } from '@/lib/auth';
import { handleApiError, jsonOk } from '@/lib/api';
import { recordAuditLog } from '@/lib/audit';

const createEmployeeSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password minimal 6 karakter'),
  role: z.nativeEnum(UserRole).default(UserRole.EMPLOYEE),
  nik: z.string().min(2).max(30).trim(),
  fullName: z.string().min(2).max(120).trim(),
  phone: z.string().max(30).optional().nullable(),
  position: z.string().min(2).max(100).trim(),
  joinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  employmentStatus: z.nativeEnum(EmploymentStatus).default(EmploymentStatus.ACTIVE),
  departmentId: z.string().min(1),
  workLocationIds: z.array(z.string()).default([]),
  workScheduleId: z.string().optional().nullable(),
  managerId: z.string().optional().nullable(),
  allowWfa: z.boolean().default(false),
  annualLeaveQuota: z.number().int().min(0).max(60).default(12),
  baseSalary: z.number().int().min(0).default(0),
  fixedAllowance: z.number().int().min(0).default(0),
  dailyMealAllowance: z.number().int().min(0).default(0),
  dailyTransportAllowance: z.number().int().min(0).default(0),
  overtimeHourlyRate: z.number().int().min(0).default(0),
  bankName: z.string().max(60).optional().nullable(),
  bankAccountNumber: z.string().max(40).optional().nullable(),
  bankAccountHolder: z.string().max(120).optional().nullable(),
});

export async function GET(req: NextRequest) {
  try {
    const session = await requireAuth(['ADMIN', 'MANAGER']);
    const params = req.nextUrl.searchParams;
    const search = params.get('q')?.trim() ?? '';
    const departmentId = params.get('departmentId') ?? undefined;
    const page = Math.max(1, Number(params.get('page') ?? 1));
    const pageSize = Math.min(200, Math.max(1, Number(params.get('pageSize') ?? 25)));

    const whereClause: Record<string, unknown> = {};
    if (departmentId) {
      whereClause.departmentId = departmentId;
    }
    if (session.role === 'MANAGER' && session.employeeId) {
      whereClause.OR = [
        { managerId: session.employeeId },
        { id: session.employeeId },
      ];
    }
    if (search) {
      whereClause.AND = [
        {
          OR: [
            { fullName: { contains: search, mode: 'insensitive' } },
            { nik: { contains: search, mode: 'insensitive' } },
            { position: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [total, employees] = await Promise.all([
      prisma.employee.count({ where: whereClause }),
      prisma.employee.findMany({
        relationLoadStrategy: 'join',
        where: whereClause,
        orderBy: { fullName: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: { select: { id: true, email: true, role: true, isActive: true } },
          department: true,
          workLocations: { orderBy: { name: 'asc' } },
          workSchedule: true,
          manager: { select: { id: true, fullName: true, nik: true } },
        },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      data: employees,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth(['ADMIN']);
    const data = createEmployeeSchema.parse(await req.json());
    const passwordHash = await hashPassword(data.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: data.email.toLowerCase().trim(),
          passwordHash,
          role: data.role,
          isActive: true,
        },
      });

      return tx.employee.create({
        data: {
          userId: user.id,
          nik: data.nik,
          fullName: data.fullName,
          phone: data.phone ?? null,
          position: data.position,
          joinDate: new Date(`${data.joinDate}T00:00:00.000Z`),
          employmentStatus: data.employmentStatus,
          departmentId: data.departmentId,
          workLocations:
            data.workLocationIds.length > 0
              ? { connect: data.workLocationIds.map((locId) => ({ id: locId })) }
              : undefined,
          workScheduleId: data.workScheduleId || null,
          managerId: data.managerId || null,
          allowWfa: data.allowWfa,
          annualLeaveQuota: data.annualLeaveQuota,
          baseSalary: data.baseSalary,
          fixedAllowance: data.fixedAllowance,
          dailyMealAllowance: data.dailyMealAllowance,
          dailyTransportAllowance: data.dailyTransportAllowance,
          overtimeHourlyRate: data.overtimeHourlyRate,
          bankName: data.bankName ?? null,
          bankAccountNumber: data.bankAccountNumber ?? null,
          bankAccountHolder: data.bankAccountHolder ?? null,
        },
        include: {
          user: { select: { id: true, email: true, role: true, isActive: true } },
          department: true,
          workLocations: { orderBy: { name: 'asc' } },
          workSchedule: true,
        },
      });
    });

    await recordAuditLog({
      actorUserId: session.userId,
      action: 'EMPLOYEE_CREATED',
      entityType: 'Employee',
      entityId: created.id,
      metadata: { nik: created.nik, fullName: created.fullName },
    });

    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
