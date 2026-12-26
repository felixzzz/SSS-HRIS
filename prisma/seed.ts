import {
  AttendanceStatus,
  EmploymentStatus,
  LatePenaltyType,
  OvertimeStatus,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PLACEHOLDER_SELFIE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function main() {
  console.log('Seeding PT SSS HRIS database...');

  const [deptHr, deptOps, deptFin] = await Promise.all([
    prisma.department.upsert({
      where: { code: 'HR' },
      update: {},
      create: { code: 'HR', name: 'Human Resources' },
    }),
    prisma.department.upsert({
      where: { code: 'OPS' },
      update: {},
      create: { code: 'OPS', name: 'Operasional' },
    }),
    prisma.department.upsert({
      where: { code: 'FIN' },
      update: {},
      create: { code: 'FIN', name: 'Finance & Accounting' },
    }),
  ]);

  let hq = await prisma.workLocation.findFirst({
    where: { name: 'Kantor Pusat PT SSS' },
  });
  if (!hq) {
    hq = await prisma.workLocation.create({
      data: {
        name: 'Kantor Pusat PT SSS',
        address: 'Jl. Jend. Sudirman Kav. 52, Jakarta Selatan',
        latitude: -6.225014,
        longitude: 106.809547,
        radiusMeters: 150,
        isActive: true,
      },
    });
  }

  let branch = await prisma.workLocation.findFirst({
    where: { name: 'Gudang & Operasional Bekasi' },
  });
  if (!branch) {
    branch = await prisma.workLocation.create({
      data: {
        name: 'Gudang & Operasional Bekasi',
        address: 'Kawasan Industri Jababeka, Cikarang, Bekasi',
        latitude: -6.288621,
        longitude: 107.147123,
        radiusMeters: 200,
        isActive: true,
      },
    });
  }

  let schedule = await prisma.workSchedule.findFirst({
    where: { isDefault: true },
  });
  if (!schedule) {
    schedule = await prisma.workSchedule.create({
      data: {
        name: 'Jam Kerja Reguler (08:00 - 17:00)',
        workDays: '1,2,3,4,5,6',
        startTime: '08:00',
        endTime: '17:00',
        gracePeriodMinutes: 15,
        latePenaltyType: LatePenaltyType.FLAT_PER_LATE,
        latePenaltyAmount: 25000,
        isDefault: true,
      },
    });
  }

  const adminPass = await bcrypt.hash('Admin123!', 10);
  const managerPass = await bcrypt.hash('Manager123!', 10);
  const empPass = await bcrypt.hash('Karyawan123!', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'hr@ptsss.co.id' },
    update: {},
    create: {
      email: 'hr@ptsss.co.id',
      passwordHash: adminPass,
      role: UserRole.ADMIN,
    },
  });

  const adminEmp = await prisma.employee.upsert({
    where: { userId: adminUser.id },
    update: {},
    create: {
      userId: adminUser.id,
      nik: 'SSS-001',
      fullName: 'Rina Wijaya',
      phone: '081234567801',
      position: 'HR Manager',
      joinDate: new Date('2023-01-10T00:00:00.000Z'),
      employmentStatus: EmploymentStatus.ACTIVE,
      departmentId: deptHr.id,
      workLocations: { connect: [{ id: hq.id }] },
      workScheduleId: schedule.id,
      allowWfa: true,
      baseSalary: 12000000,
      fixedAllowance: 2000000,
      dailyMealAllowance: 35000,
      dailyTransportAllowance: 35000,
      overtimeHourlyRate: 60000,
      bankName: 'BCA',
      bankAccountNumber: '1234567890',
      bankAccountHolder: 'Rina Wijaya',
    },
  });

  const mgrUser = await prisma.user.upsert({
    where: { email: 'manager@ptsss.co.id' },
    update: {},
    create: {
      email: 'manager@ptsss.co.id',
      passwordHash: managerPass,
      role: UserRole.MANAGER,
    },
  });

  const mgrEmp = await prisma.employee.upsert({
    where: { userId: mgrUser.id },
    update: {},
    create: {
      userId: mgrUser.id,
      nik: 'SSS-002',
      fullName: 'Andi Pratama',
      phone: '081234567802',
      position: 'Operations Manager',
      joinDate: new Date('2023-03-01T00:00:00.000Z'),
      employmentStatus: EmploymentStatus.ACTIVE,
      departmentId: deptOps.id,
      workLocations: { connect: [{ id: branch.id }] },
      workScheduleId: schedule.id,
      managerId: adminEmp.id,
      allowWfa: true,
      baseSalary: 11000000,
      fixedAllowance: 1500000,
      dailyMealAllowance: 35000,
      dailyTransportAllowance: 35000,
      overtimeHourlyRate: 55000,
      bankName: 'Mandiri',
      bankAccountNumber: '9876543210',
      bankAccountHolder: 'Andi Pratama',
    },
  });

  const budiUser = await prisma.user.upsert({
    where: { email: 'budi@ptsss.co.id' },
    update: {},
    create: {
      email: 'budi@ptsss.co.id',
      passwordHash: empPass,
      role: UserRole.EMPLOYEE,
    },
  });

  const budiEmp = await prisma.employee.upsert({
    where: { userId: budiUser.id },
    update: {},
    create: {
      userId: budiUser.id,
      nik: 'SSS-003',
      fullName: 'Budi Santoso',
      phone: '081234567803',
      position: 'Staff Operasional',
      joinDate: new Date('2024-02-15T00:00:00.000Z'),
      employmentStatus: EmploymentStatus.ACTIVE,
      departmentId: deptOps.id,
      workLocations: { connect: [{ id: hq.id }, { id: branch.id }] },
      workScheduleId: schedule.id,
      managerId: mgrEmp.id,
      allowWfa: true,
      baseSalary: 6000000,
      fixedAllowance: 750000,
      dailyMealAllowance: 25000,
      dailyTransportAllowance: 25000,
      overtimeHourlyRate: 40000,
      bankName: 'BCA',
      bankAccountNumber: '5556667778',
      bankAccountHolder: 'Budi Santoso',
    },
  });

  const sitiUser = await prisma.user.upsert({
    where: { email: 'siti@ptsss.co.id' },
    update: {},
    create: {
      email: 'siti@ptsss.co.id',
      passwordHash: empPass,
      role: UserRole.EMPLOYEE,
    },
  });

  await prisma.employee.upsert({
    where: { userId: sitiUser.id },
    update: {},
    create: {
      userId: sitiUser.id,
      nik: 'SSS-004',
      fullName: 'Siti Rahma',
      phone: '081234567804',
      position: 'Staff Finance',
      joinDate: new Date('2024-06-01T00:00:00.000Z'),
      employmentStatus: EmploymentStatus.ACTIVE,
      departmentId: deptFin.id,
      workLocations: { connect: [{ id: hq.id }] },
      workScheduleId: schedule.id,
      managerId: adminEmp.id,
      allowWfa: false,
      baseSalary: 6500000,
      fixedAllowance: 500000,
      dailyMealAllowance: 25000,
      dailyTransportAllowance: 25000,
      overtimeHourlyRate: 40000,
      bankName: 'BNI',
      bankAccountNumber: '1122334455',
      bankAccountHolder: 'Siti Rahma',
    },
  });

  // Sample yesterday attendance & overtime for Budi
  const yesterday = new Date();
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  const yStr = yesterday.toISOString().slice(0, 10);
  const yDate = new Date(`${yStr}T00:00:00.000Z`);

  await prisma.attendanceLog.upsert({
    where: {
      employeeId_workDate: { employeeId: budiEmp.id, workDate: yDate },
    },
    update: {},
    create: {
      employeeId: budiEmp.id,
      workDate: yDate,
      checkInAt: new Date(`${yStr}T00:55:00.000Z`), // 07:55 WIB
      checkInLat: hq.latitude,
      checkInLng: hq.longitude,
      checkInDistanceMeters: 18,
      checkInSelfie: PLACEHOLDER_SELFIE,
      checkInLocationId: hq.id,
      checkOutAt: new Date(`${yStr}T10:05:00.000Z`), // 17:05 WIB
      checkOutLat: hq.latitude,
      checkOutLng: hq.longitude,
      checkOutDistanceMeters: 20,
      checkOutSelfie: PLACEHOLDER_SELFIE,
      status: AttendanceStatus.ON_TIME,
      lateMinutes: 0,
      workDurationMinutes: 550,
    },
  });

  const existingOt = await prisma.overtimeRequest.findFirst({
    where: { employeeId: budiEmp.id, overtimeDate: yDate },
  });
  if (!existingOt) {
    await prisma.overtimeRequest.create({
      data: {
        employeeId: budiEmp.id,
        overtimeDate: yDate,
        startTime: '17:30',
        endTime: '19:30',
        durationMinutes: 120,
        reason: 'Stock opname gudang akhir bulan',
        status: OvertimeStatus.APPROVED,
        reviewedById: mgrEmp.id,
        reviewedAt: new Date(),
      },
    });
  }

  console.log('Seed completed successfully.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
