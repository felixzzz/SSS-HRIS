import { describe, expect, it } from 'vitest';
import { LatePenaltyType } from '@prisma/client';
import { calculateEmployeePayroll } from '../payroll';

describe('payroll calculation engine (non-tax)', () => {
  it('calculates base, fixed, daily allowance, flat overtime, and flat late deduction', () => {
    const result = calculateEmployeePayroll({
      presentDaysCount: 20,
      lateDaysCount: 2,
      approvedOvertimeMinutes: 150, // 2.5 hours
      baseSalary: 6000000,
      fixedAllowance: 500000,
      dailyMealAllowance: 25000,
      dailyTransportAllowance: 25000,
      overtimeHourlyRate: 40000,
      latePenaltyType: LatePenaltyType.FLAT_PER_LATE,
      latePenaltyAmount: 25000,
    });

    // daily: 20 * 50,000 = 1,000,000
    // overtime: 2.5 * 40,000 = 100,000
    // late: 2 * 25,000 = 50,000
    // net: 6,000,000 + 500,000 + 1,000,000 + 100,000 - 50,000 = 7,550,000
    expect(result.dailyAllowanceTotal).toBe(1000000);
    expect(result.overtimePay).toBe(100000);
    expect(result.lateDeduction).toBe(50000);
    expect(result.netSalary).toBe(7550000);
  });

  it('caps DEDUCT_DAILY_ALLOWANCE at dailyAllowanceTotal', () => {
    const result = calculateEmployeePayroll({
      presentDaysCount: 1,
      lateDaysCount: 5,
      approvedOvertimeMinutes: 0,
      baseSalary: 5000000,
      fixedAllowance: 0,
      dailyMealAllowance: 20000,
      dailyTransportAllowance: 20000,
      overtimeHourlyRate: 30000,
      latePenaltyType: LatePenaltyType.DEDUCT_DAILY_ALLOWANCE,
      latePenaltyAmount: 0,
    });

    expect(result.dailyAllowanceTotal).toBe(40000);
    expect(result.lateDeduction).toBe(40000);
    expect(result.netSalary).toBe(5000000);
  });
});
