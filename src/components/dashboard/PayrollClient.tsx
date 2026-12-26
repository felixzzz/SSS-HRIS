'use client';

import { useCallback, useEffect, useState } from 'react';
import { Calculator, CheckCircle2, Download, Pencil, Plus, X } from 'lucide-react';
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
  otherAdjustment: number;
  adjustmentNotes: string | null;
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
  const [loadingPeriods, setLoadingPeriods] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [msg, setMsg] = useState('');

  const [newName, setNewName] = useState('');
  const [newStart, setNewStart] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  });
  const [newEnd, setNewEnd] = useState(() => new Date().toISOString().slice(0, 10));

  const [adjustModal, setAdjustModal] = useState<{
    id: string;
    employeeName: string;
    otherAdjustment: number;
    adjustmentNotes: string;
  } | null>(null);

  const loadPeriods = useCallback(async () => {
    setLoadingPeriods(true);
    try {
      const res = await fetch('/api/payroll/periods');
      if (res.ok) {
        const list = (await res.json()).data ?? [];
        setPeriods(list);
        if (list.length > 0) {
          setSelectedId((prev) => prev ?? list[0].id);
        }
      }
    } finally {
      setLoadingPeriods(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/payroll/periods/${id}`);
      if (res.ok) {
        const j = await res.json();
        setItems(j.data?.items ?? []);
        setSelectedStatus(j.data?.status ?? 'DRAFT');
      }
    } finally {
      setLoadingDetail(false);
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

  async function saveAdjustment(e: React.FormEvent) {
    e.preventDefault();
    if (!adjustModal || !selectedId) return;
    const res = await fetch(`/api/payroll/items/${adjustModal.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        otherAdjustment: Number(adjustModal.otherAdjustment),
        adjustmentNotes: adjustModal.adjustmentNotes.trim() || null,
      }),
    });
    if (res.ok) {
      setAdjustModal(null);
      setMsg('Penyesuaian gaji karyawan berhasil disimpan.');
      loadDetail(selectedId);
      loadPeriods();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Payroll Management</h1>
        <p className="text-sm text-slate-500">
          Hitung otomatis gaji pokok, tunjangan harian, lembur approved, penyesuaian,
          dan export CSV rekening bank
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
            {loadingPeriods && periods.length === 0 && (
              <p className="px-1 py-4 text-xs text-slate-400">
                Memuat periode payroll...
              </p>
            )}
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
              <div className="flex flex-wrap items-center gap-2">
                {selectedStatus === 'DRAFT' && (
                  <>
                    <button
                      onClick={generatePayroll}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Calculator className="h-4 w-4" />
                      Hitung / Generate Payroll
                    </button>
                    {items.length > 0 && (
                      <button
                        onClick={() => updateStatus('FINALIZED')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Finalisasi &amp; Terbitkan Slip
                      </button>
                    )}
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
                {items.length > 0 && (
                  <a
                    href={`/api/payroll/periods/${selectedId}?format=csv`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-4 w-4" />
                    Export CSV Transfer Bank
                  </a>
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
                        <th className="px-3 py-3">Penyesuaian</th>
                        <th className="px-3 py-3">Take Home Pay</th>
                        {selectedStatus === 'DRAFT' && <th className="px-3 py-3">Aksi</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loadingDetail && items.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400">
                            Memuat rincian payroll...
                          </td>
                        </tr>
                      ) : items.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-10 text-center text-slate-400">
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
                            <td className="px-3 py-2.5">
                              <span
                                className={
                                  item.otherAdjustment < 0
                                    ? 'text-rose-600'
                                    : item.otherAdjustment > 0
                                      ? 'text-emerald-700 font-medium'
                                      : 'text-slate-400'
                                }
                              >
                                {formatIDR(item.otherAdjustment)}
                              </span>
                              {item.adjustmentNotes && (
                                <p className="text-[10px] text-slate-500 truncate max-w-[110px]">
                                  {item.adjustmentNotes}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2.5 font-bold text-slate-900">
                              {formatIDR(item.netSalary)}
                            </td>
                            {selectedStatus === 'DRAFT' && (
                              <td className="px-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAdjustModal({
                                      id: item.id,
                                      employeeName: item.employee.fullName,
                                      otherAdjustment: item.otherAdjustment,
                                      adjustmentNotes: item.adjustmentNotes ?? '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                                >
                                  <Pencil className="h-3 w-3" />
                                  Adjust
                                </button>
                              </td>
                            )}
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

      {/* Adjustment Modal */}
      {adjustModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveAdjustment}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Penyesuaian Payroll (Bonus / Potongan)
                </h3>
                <p className="text-xs text-slate-500">{adjustModal.employeeName}</p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nominal Penyesuaian (IDR) — Positif = Bonus, Negatif = Potongan
              </label>
              <input
                type="number"
                required
                value={adjustModal.otherAdjustment}
                onChange={(e) =>
                  setAdjustModal({
                    ...adjustModal,
                    otherAdjustment: Number(e.target.value),
                  })
                }
                placeholder="Contoh: 250000 atau -150000"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Catatan Penyesuaian (Tampil di Slip Gaji)
              </label>
              <input
                type="text"
                value={adjustModal.adjustmentNotes}
                onChange={(e) =>
                  setAdjustModal({
                    ...adjustModal,
                    adjustmentNotes: e.target.value,
                  })
                }
                placeholder="Contoh: Insentif proyek / Cicilan kasbon"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustModal(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Simpan Penyesuaian
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
