import { LatePenaltyType } from '@prisma/client';

export interface PayrollCalculationInput {
  presentDaysCount: number;
  lateDaysCount: number;
  approvedOvertimeMinutes: number;
  baseSalary: number;
  fixedAllowance: number;
  dailyMealAllowance: number;
  dailyTransportAllowance: number;
  overtimeHourlyRate: number;
  latePenaltyType: LatePenaltyType;
  latePenaltyAmount: number;
  otherAdjustment?: number;
}

export interface PayrollCalculationOutput {
  dailyAllowanceTotal: number;
  overtimePay: number;
  lateDeduction: number;
  netSalary: number;
}

/**
 * Pure payroll calculation engine for PT SSS (without tax / PPh 21).
 * - Daily allowances (meal + transport) are paid per present day.
 * - Overtime is calculated from approved overtime minutes at flat hourly rate.
 * - Late deduction follows the employee's assigned WorkSchedule penalty rule.
 */
export function calculateEmployeePayroll(
  input: PayrollCalculationInput
): PayrollCalculationOutput {
  const dailyRate = input.dailyMealAllowance + input.dailyTransportAllowance;
  const dailyAllowanceTotal = Math.max(0, input.presentDaysCount) * dailyRate;

  const overtimePay = Math.round(
    (Math.max(0, input.approvedOvertimeMinutes) / 60) * input.overtimeHourlyRate
  );

  let lateDeduction = 0;
  const lateDays = Math.max(0, input.lateDaysCount);

  if (input.latePenaltyType === LatePenaltyType.FLAT_PER_LATE) {
    lateDeduction = lateDays * Math.max(0, input.latePenaltyAmount);
  } else if (input.latePenaltyType === LatePenaltyType.DEDUCT_DAILY_ALLOWANCE) {
    lateDeduction = Math.min(dailyAllowanceTotal, lateDays * dailyRate);
  }

  const adjustment = input.otherAdjustment ?? 0;
  const gross =
    input.baseSalary +
    input.fixedAllowance +
    dailyAllowanceTotal +
    overtimePay +
    adjustment;

  const netSalary = Math.max(0, gross - lateDeduction);

  return {
    dailyAllowanceTotal,
    overtimePay,
    lateDeduction,
    netSalary,
  };
}
