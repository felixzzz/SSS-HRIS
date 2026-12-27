'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { formatIDR } from '@/lib/format';

interface EmployeeRow {
  id: string;
  nik: string;
  fullName: string;
  phone: string | null;
  position: string;
  employmentStatus: string;
  allowWfa: boolean;
  annualLeaveQuota: number;
  baseSalary: number;
  fixedAllowance: number;
  dailyMealAllowance: number;
  dailyTransportAllowance: number;
  overtimeHourlyRate: number;
  bankName: string | null;
  bankAccountNumber: string | null;
  user: { email: string; role: string; isActive: boolean };
  department: { id: string; name: string };
  workLocations: { id: string; name: string }[];
  workSchedule: { id: string; name: string } | null;
}

interface OptionItem {
  id: string;
  name: string;
}

export function EmployeesClient({ isAdmin }: { isAdmin: boolean }) {
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [departments, setDepartments] = useState<OptionItem[]>([]);
  const [locations, setLocations] = useState<OptionItem[]>([]);
  const [schedules, setSchedules] = useState<OptionItem[]>([]);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalEmployees, setTotalEmployees] = useState(0);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [alertMsg, setAlertMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const [form, setForm] = useState({
    email: '',
    password: 'Password123!',
    role: 'EMPLOYEE',
    employmentStatus: 'ACTIVE',
    isActive: true,
    nik: '',
    fullName: '',
    phone: '',
    position: '',
    joinDate: new Date().toISOString().slice(0, 10),
    departmentId: '',
    workLocationIds: [] as string[],
    workScheduleId: '',
    allowWfa: false,
    annualLeaveQuota: 12,
    baseSalary: 5000000,
    fixedAllowance: 500000,
    dailyMealAllowance: 25000,
    dailyTransportAllowance: 25000,
    overtimeHourlyRate: 35000,
    bankName: 'BCA',
    bankAccountNumber: '',
  });

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const empRes = await fetch(
        `/api/employees?q=${encodeURIComponent(debouncedQuery)}&page=${page}&pageSize=25`
      );
      if (empRes.ok) {
        const j = await empRes.json();
        setEmployees(j.data ?? []);
        setTotalPages(j.pagination?.totalPages ?? 1);
        setTotalEmployees(j.pagination?.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/departments'),
      fetch('/api/locations'),
      fetch('/api/schedules'),
    ]).then(async ([deptRes, locRes, schRes]) => {
      if (!active) return;
      if (deptRes.ok) {
        const d = (await deptRes.json()).data ?? [];
        setDepartments(d);
        setForm((f) => ({ ...f, departmentId: f.departmentId || d[0]?.id || '' }));
      }
      if (locRes.ok) {
        const l = (await locRes.json()).data ?? [];
        setLocations(l);
      }
      if (schRes.ok) {
        const s = (await schRes.json()).data ?? [];
        setSchedules(s);
        setForm((f) => ({ ...f, workScheduleId: f.workScheduleId || s[0]?.id || '' }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  const loadAll = loadEmployees;

  function openCreateModal() {
    setEditingId(null);
    setError('');
    setForm({
      email: '',
      password: 'Password123!',
      role: 'EMPLOYEE',
      employmentStatus: 'ACTIVE',
      isActive: true,
      nik: '',
      fullName: '',
      phone: '',
      position: '',
      joinDate: new Date().toISOString().slice(0, 10),
      departmentId: departments[0]?.id ?? '',
      workLocationIds: locations[0] ? [locations[0].id] : [],
      workScheduleId: schedules[0]?.id ?? '',
      allowWfa: false,
      annualLeaveQuota: 12,
      baseSalary: 5000000,
      fixedAllowance: 500000,
      dailyMealAllowance: 25000,
      dailyTransportAllowance: 25000,
      overtimeHourlyRate: 35000,
      bankName: 'BCA',
      bankAccountNumber: '',
    });
    setShowModal(true);
  }

  function openEditModal(emp: EmployeeRow) {
    setEditingId(emp.id);
    setError('');
    setForm({
      email: emp.user.email,
      password: '',
      role: emp.user.role,
      employmentStatus: emp.employmentStatus,
      isActive: emp.user.isActive,
      nik: emp.nik,
      fullName: emp.fullName,
      phone: emp.phone ?? '',
      position: emp.position,
      joinDate: new Date().toISOString().slice(0, 10),
      departmentId: emp.department.id,
      workLocationIds: emp.workLocations.map((l) => l.id),
      workScheduleId: emp.workSchedule?.id ?? '',
      allowWfa: emp.allowWfa,
      annualLeaveQuota: emp.annualLeaveQuota ?? 12,
      baseSalary: emp.baseSalary,
      fixedAllowance: emp.fixedAllowance,
      dailyMealAllowance: emp.dailyMealAllowance,
      dailyTransportAllowance: emp.dailyTransportAllowance,
      overtimeHourlyRate: emp.overtimeHourlyRate,
      bankName: emp.bankName ?? '',
      bankAccountNumber: emp.bankAccountNumber ?? '',
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    const res = editingId
      ? await fetch(`/api/employees/${editingId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            role: form.role,
            isActive: form.isActive,
            ...(form.password.trim() ? { newPassword: form.password.trim() } : {}),
            fullName: form.fullName,
            phone: form.phone || null,
            position: form.position,
            employmentStatus: form.employmentStatus,
            departmentId: form.departmentId,
            workLocationIds: form.workLocationIds,
            workScheduleId: form.workScheduleId || null,
            allowWfa: form.allowWfa,
            annualLeaveQuota: Number(form.annualLeaveQuota),
            baseSalary: Number(form.baseSalary),
            fixedAllowance: Number(form.fixedAllowance),
            dailyMealAllowance: Number(form.dailyMealAllowance),
            dailyTransportAllowance: Number(form.dailyTransportAllowance),
            overtimeHourlyRate: Number(form.overtimeHourlyRate),
            bankName: form.bankName || null,
            bankAccountNumber: form.bankAccountNumber || null,
            bankAccountHolder: form.fullName,
          }),
        })
      : await fetch('/api/employees', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...form,
            annualLeaveQuota: Number(form.annualLeaveQuota),
            baseSalary: Number(form.baseSalary),
            fixedAllowance: Number(form.fixedAllowance),
            dailyMealAllowance: Number(form.dailyMealAllowance),
            dailyTransportAllowance: Number(form.dailyTransportAllowance),
            overtimeHourlyRate: Number(form.overtimeHourlyRate),
            bankAccountHolder: form.fullName,
          }),
        });

    const j = await res.json();
    if (!res.ok || !j.ok) {
      setError(j.error ?? 'Gagal menyimpan data karyawan');
      return;
    }
    setShowModal(false);
    loadAll();
  }

  async function handleDeleteEmployee(emp: EmployeeRow) {
    setAlertMsg(null);
    if (
      !window.confirm(
        `Hapus permanen karyawan "${emp.fullName}" (${emp.nik})?\n\nCatatan: Penghapusan permanen hanya diizinkan jika karyawan belum memiliki histori absensi, lembur, cuti, atau payroll.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/employees/${emp.id}`, { method: 'DELETE' });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({
        type: 'err',
        text: j.error ?? 'Gagal menghapus karyawan',
      });
      return;
    }
    setAlertMsg({
      type: 'ok',
      text: `Karyawan "${emp.fullName}" (${emp.nik}) berhasil dihapus permanen.`,
    });
    loadAll();
  }

  return (
    <div className="space-y-6">
      {alertMsg && (
        <div
          className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
            alertMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span>{alertMsg.text}</span>
          <button
            type="button"
            onClick={() => setAlertMsg(null)}
            className="shrink-0 rounded p-0.5 hover:bg-black/5"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Database Karyawan</h1>
          <p className="text-sm text-slate-500">
            Kelola profil karyawan, lokasi kerja, dan komponen gaji PT SSS
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 w-fit"
          >
            <Plus className="h-4 w-4" />
            Tambah Karyawan
          </button>
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setPage(1);
            setQuery(e.target.value);
          }}
          placeholder="Cari nama, NIK, atau jabatan..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
        />
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3">NIK / Nama</th>
                <th className="px-4 py-3">Jabatan &amp; Dept</th>
                <th className="px-4 py-3">Lokasi Kerja</th>
                <th className="px-4 py-3">Gaji Pokok</th>
                <th className="px-4 py-3">Lembur/Jam</th>
                <th className="px-4 py-3">Status</th>
                {isAdmin && <th className="px-4 py-3">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && employees.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="py-10 text-center text-slate-400"
                  >
                    Memuat data karyawan...
                  </td>
                </tr>
              ) : employees.length === 0 ? (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="py-10 text-center text-slate-400"
                  >
                    Tidak ada karyawan ditemukan
                  </td>
                </tr>
              ) : (
                employees.map((emp) => (
                <tr key={emp.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{emp.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {emp.nik} • {emp.user.email}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-slate-900">{emp.position}</p>
                    <p className="text-xs text-slate-500">{emp.department.name}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-1">
                      {emp.workLocations.length > 0 ? (
                        emp.workLocations.map((loc) => (
                          <span
                            key={loc.id}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {loc.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">Semua lokasi aktif</span>
                      )}
                      {emp.allowWfa && (
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                          WFA
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {formatIDR(emp.baseSalary)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatIDR(emp.overtimeHourlyRate)}
                  </td>
                  <td className="px-4 py-3">
                    {emp.employmentStatus === 'RESIGNED' ? (
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                        RESIGNED
                      </span>
                    ) : !emp.user.isActive ? (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                        NONAKTIF
                      </span>
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          emp.employmentStatus === 'PROBATION'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {emp.employmentStatus}
                      </span>
                    )}
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteEmployee(emp)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          title="Hapus permanen (hanya jika belum ada histori)"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Total <strong>{totalEmployees}</strong> karyawan • Halaman{' '}
            <strong>{page}</strong> dari <strong>{totalPages}</strong>
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Add / Edit Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? `Edit Karyawan (${form.nik})` : 'Tambah Karyawan Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              {!editingId && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      NIK *
                    </label>
                    <input
                      required
                      value={form.nik}
                      onChange={(e) => setForm({ ...form, nik: e.target.value })}
                      placeholder="SSS-005"
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Password Awal *
                    </label>
                    <input
                      required
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Lengkap *
                </label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  No. HP
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Jabatan *
                </label>
                <input
                  required
                  value={form.position}
                  onChange={(e) => setForm({ ...form, position: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Role Akun
                </label>
                <select
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                >
                  <option value="EMPLOYEE">EMPLOYEE</option>
                  <option value="MANAGER">MANAGER</option>
                  <option value="ADMIN">ADMIN</option>
                </select>
              </div>
              {editingId && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Status Karyawan
                  </label>
                  <select
                    value={form.employmentStatus}
                    onChange={(e) =>
                      setForm({ ...form, employmentStatus: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="PROBATION">PROBATION</option>
                    <option value="RESIGNED">RESIGNED</option>
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Departemen *
                </label>
                <select
                  required
                  value={form.departmentId}
                  onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-600">
                    Lokasi Geofence ({form.workLocationIds.length} dipilih)
                  </label>
                  {form.workLocationIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, workLocationIds: [] })}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>
                {locations.length === 0 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    Belum ada lokasi kantor tersedia.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-36 overflow-y-auto rounded-lg border border-slate-300 p-2.5">
                    {locations.map((l) => {
                      const checked = form.workLocationIds.includes(l.id);
                      return (
                        <label
                          key={l.id}
                          className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs cursor-pointer border transition-colors ${
                            checked
                              ? 'border-blue-500 bg-blue-50 text-blue-900 font-medium'
                              : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setForm((prev) => ({
                                ...prev,
                                workLocationIds: checked
                                  ? prev.workLocationIds.filter((id) => id !== l.id)
                                  : [...prev.workLocationIds, l.id],
                              }));
                            }}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span className="truncate">{l.name}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  Bisa pilih lebih dari 1 kantor. Jika tidak ada yang dipilih, karyawan bisa absen di semua lokasi kantor aktif.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Jadwal Kerja
                </label>
                <select
                  value={form.workScheduleId}
                  onChange={(e) => setForm({ ...form, workScheduleId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                >
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Kuota Cuti Tahunan (Hari)
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={form.annualLeaveQuota}
                  onChange={(e) =>
                    setForm({ ...form, annualLeaveQuota: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Gaji Pokok (IDR)
                </label>
                <input
                  type="number"
                  value={form.baseSalary}
                  onChange={(e) =>
                    setForm({ ...form, baseSalary: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tunjangan Tetap (IDR)
                </label>
                <input
                  type="number"
                  value={form.fixedAllowance}
                  onChange={(e) =>
                    setForm({ ...form, fixedAllowance: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Uang Makan / Hari (IDR)
                </label>
                <input
                  type="number"
                  value={form.dailyMealAllowance}
                  onChange={(e) =>
                    setForm({ ...form, dailyMealAllowance: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Transport / Hari (IDR)
                </label>
                <input
                  type="number"
                  value={form.dailyTransportAllowance}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      dailyTransportAllowance: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Tarif Lembur / Jam (IDR)
                </label>
                <input
                  type="number"
                  value={form.overtimeHourlyRate}
                  onChange={(e) =>
                    setForm({ ...form, overtimeHourlyRate: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Bank
                </label>
                <input
                  value={form.bankName}
                  onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  No. Rekening
                </label>
                <input
                  value={form.bankAccountNumber}
                  onChange={(e) =>
                    setForm({ ...form, bankAccountNumber: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              {editingId && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Reset Password Baru (kosongkan jika tidak ingin mengubah)
                  </label>
                  <input
                    type="password"
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Minimal 6 karakter..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.allowWfa}
                  onChange={(e) => setForm({ ...form, allowWfa: e.target.checked })}
                />
                Izinkan absensi WFA / di luar radius kantor
              </label>
              {editingId && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  Akun Aktif
                </label>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                {editingId ? 'Simpan Perubahan' : 'Simpan Karyawan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
