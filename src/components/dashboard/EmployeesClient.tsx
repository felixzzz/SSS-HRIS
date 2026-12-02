'use client';

import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { formatIDR } from '@/lib/format';

interface EmployeeRow {
  id: string;
  nik: string;
  fullName: string;
  phone: string | null;
  position: string;
  employmentStatus: string;
  allowWfa: boolean;
  baseSalary: number;
  fixedAllowance: number;
  dailyMealAllowance: number;
  dailyTransportAllowance: number;
  overtimeHourlyRate: number;
  user: { email: string; role: string; isActive: boolean };
  department: { id: string; name: string };
  workLocation: { id: string; name: string } | null;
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
  const [showModal, setShowModal] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    email: '',
    password: 'Password123!',
    role: 'EMPLOYEE',
    nik: '',
    fullName: '',
    phone: '',
    position: '',
    joinDate: new Date().toISOString().slice(0, 10),
    departmentId: '',
    workLocationId: '',
    workScheduleId: '',
    allowWfa: false,
    baseSalary: 5000000,
    fixedAllowance: 500000,
    dailyMealAllowance: 25000,
    dailyTransportAllowance: 25000,
    overtimeHourlyRate: 35000,
    bankName: 'BCA',
    bankAccountNumber: '',
  });

  const loadAll = useCallback(async () => {
    const [empRes, deptRes, locRes, schRes] = await Promise.all([
      fetch(`/api/employees?q=${encodeURIComponent(query)}`),
      fetch('/api/departments'),
      fetch('/api/locations'),
      fetch('/api/schedules'),
    ]);
    if (empRes.ok) setEmployees((await empRes.json()).data ?? []);
    if (deptRes.ok) {
      const d = (await deptRes.json()).data ?? [];
      setDepartments(d);
      setForm((f) => ({ ...f, departmentId: f.departmentId || d[0]?.id || '' }));
    }
    if (locRes.ok) {
      const l = (await locRes.json()).data ?? [];
      setLocations(l);
      setForm((f) => ({ ...f, workLocationId: f.workLocationId || l[0]?.id || '' }));
    }
    if (schRes.ok) {
      const s = (await schRes.json()).data ?? [];
      setSchedules(s);
      setForm((f) => ({ ...f, workScheduleId: f.workScheduleId || s[0]?.id || '' }));
    }
  }, [query]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    const res = await fetch('/api/employees', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...form,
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
      setError(j.error ?? 'Gagal menambah karyawan');
      return;
    }
    setShowModal(false);
    loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Database Karyawan</h1>
          <p className="text-sm text-slate-500">
            Kelola profil karyawan, lokasi kerja, dan komponen gaji PT SSS
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={() => setShowModal(true)}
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
          onChange={(e) => setQuery(e.target.value)}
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((emp) => (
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
                    {emp.workLocation?.name ?? '-'}
                    {emp.allowWfa && (
                      <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                        WFA
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium">
                    {formatIDR(emp.baseSalary)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatIDR(emp.overtimeHourlyRate)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      {emp.employmentStatus}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Employee Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <form
            onSubmit={handleCreate}
            className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                Tambah Karyawan Baru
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
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Lokasi Geofence
                </label>
                <select
                  value={form.workLocationId}
                  onChange={(e) => setForm({ ...form, workLocationId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
                </select>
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
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={form.allowWfa}
                onChange={(e) => setForm({ ...form, allowWfa: e.target.checked })}
              />
              Izinkan absensi WFA / di luar radius kantor
            </label>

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
                Simpan Karyawan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
