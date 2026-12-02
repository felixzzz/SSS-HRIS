'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calculator, CheckCircle2, Plus } from 'lucide-react';
import { formatDateID, formatIDR } from '@/lib/format';

interface PayrollPeriodSummary {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  status: string;
  employeeCount: number;
  totalNetPayroll: number;
}

interface PayrollItemRow {
  id: string;
  presentDaysCount: number;
  lateDaysCount: number;
  approvedOvertimeMinutes: number;
  baseSalary: number;
  fixedAllowance: number;
  dailyAllowanceTotal: number;
  overtimePay: number;
  lateDeduction: number;
  netSalary: number;
  employee: {
    nik: string;
    fullName: string;
    position: string;
    department: { name: string };
  };
}

export function PayrollClient() {
  const [periods, setPeriods] = useState<PayrollPeriodSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [items, setItems] = useState<PayrollItemRow[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<string>('DRAFT');
  const [msg, setMsg] = useState('');

  const [newName, setNewName] = useState('');
  const [newStart, setNewStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [newEnd, setNewEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const loadPeriods = useCallback(async () => {
    const res = await fetch('/api/payroll/periods');
    if (res.ok) {
      const list = (await res.json()).data ?? [];
      setPeriods(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    }
  }, [selectedId]);

  const loadDetail = useCallback(async (id: string) => {
    const res = await fetch(`/api/payroll/periods/${id}`);
    if (res.ok) {
      const j = await res.json();
      setItems(j.data?.items ?? []);
      setSelectedStatus(j.data?.status ?? 'DRAFT');
    }
  }, []);

  useEffect(() => {
    loadPeriods();
  }, [loadPeriods]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function createPeriod(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/payroll/periods', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName, startDate: newStart, endDate: newEnd }),
    });
    if (res.ok) {
      const j = await res.json();
      setNewName('');
      setSelectedId(j.data.id);
      loadPeriods();
    }
  }

  async function generatePayroll() {
    if (!selectedId) return;
    setMsg('');
    const res = await fetch(`/api/payroll/periods/${selectedId}/generate`, {
      method: 'POST',
    });
    const j = await res.json();
    if (res.ok && j.ok) {
      setMsg(`Berhasil menghitung payroll untuk ${j.data.generatedCount} karyawan.`);
      loadDetail(selectedId);
      loadPeriods();
    } else {
      setMsg(j.error ?? 'Gagal generate payroll');
    }
  }

  async function updateStatus(status: 'FINALIZED' | 'PAID') {
    if (!selectedId) return;
    const res = await fetch(`/api/payroll/periods/${selectedId}/finalize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setMsg(
        status === 'FINALIZED'
          ? 'Payroll difinalisasi & slip gaji dipublikasikan ke ESS!'
          : 'Payroll ditandai sudah dibayar (PAID).'
      );
      loadDetail(selectedId);
      loadPeriods();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Payroll Management (Non-Pajak)
        </h1>
        <p className="text-sm text-slate-500">
          Hitung otomatis gaji pokok, tunjangan harian, lembur approved, dan potongan
          keterlambatan
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Create & List Periods */}
        <div className="space-y-4">
          <form
            onSubmit={createPeriod}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              Buat Periode Payroll Baru
            </h2>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Desember 2026"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
              <input
                type="date"
                required
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              Buat Periode
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
            <h2 className="text-sm font-semibold text-slate-900 px-1">
              Daftar Periode
            </h2>
            {periods.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelectedId(p.id)}
                className={`w-full rounded-xl border p-3 text-left transition ${
                  selectedId === p.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">{p.name}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                    {p.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {formatDateID(p.startDate)} – {formatDateID(p.endDate)}
                </p>
                <p className="text-xs font-semibold text-blue-700 mt-1">
                  Total: {formatIDR(p.totalNetPayroll)}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Payroll Items */}
        <div className="lg:col-span-2 space-y-4">
          {selectedId && (
            <>
              <div className="flex flex-wrap gap-2">
                {selectedStatus === 'DRAFT' && (
                  <>
                    <button
                      onClick={generatePayroll}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Calculator className="h-4 w-4" />
                      Hitung / Generate Payroll
                    </button>
                    <button
                      onClick={() => updateStatus('FINALIZED')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Finalisasi &amp; Terbitkan Slip
                    </button>
                  </>
                )}
                {selectedStatus === 'FINALIZED' && (
                  <button
                    onClick={() => updateStatus('PAID')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Tandai Sudah Dibayar (PAID)
                  </button>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-3">Karyawan</th>
                        <th className="px-3 py-3">Hadir / Telat</th>
                        <th className="px-3 py-3">Gaji + Tetap</th>
                        <th className="px-3 py-3">Tunj. Harian</th>
                        <th className="px-3 py-3">Lembur</th>
                        <th className="px-3 py-3">Pot. Telat</th>
                        <th className="px-3 py-3">Take Home Pay</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-400">
                            Klik &quot;Hitung / Generate Payroll&quot; untuk menghitung gaji
                          </td>
                        </tr>
                      ) : (
                        items.map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-slate-900">
                                {item.employee.fullName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {item.employee.nik}
                              </p>
                            </td>
                            <td className="px-3 py-2.5">
                              {item.presentDaysCount}h / {item.lateDaysCount}x
                            </td>
                            <td className="px-3 py-2.5">
                              {formatIDR(item.baseSalary + item.fixedAllowance)}
                            </td>
                            <td className="px-3 py-2.5">
                              {formatIDR(item.dailyAllowanceTotal)}
                            </td>
                            <td className="px-3 py-2.5">
                              {formatIDR(item.overtimePay)}
                            </td>
                            <td className="px-3 py-2.5 text-rose-600">
                              -{formatIDR(item.lateDeduction)}
                            </td>
                            <td className="px-3 py-2.5 font-bold text-slate-900">
                              {formatIDR(item.netSalary)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
