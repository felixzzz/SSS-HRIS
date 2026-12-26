'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarDays,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { formatDateID, formatIDR } from '@/lib/format';

interface LocationRow {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

interface ScheduleRow {
  id: string;
  name: string;
  workDays: string;
  startTime: string;
  endTime: string;
  gracePeriodMinutes: number;
  latePenaltyType: string;
  latePenaltyAmount: number;
  isDefault: boolean;
}

interface DepartmentRow {
  id: string;
  code: string;
  name: string;
  _count?: { employees: number };
}

interface HolidayRow {
  id: string;
  date: string;
  name: string;
}

const EMPTY_LOC_FORM = {
  name: '',
  address: '',
  latitude: -6.2,
  longitude: 106.816666,
  radiusMeters: 100,
};

const EMPTY_SCH_FORM = {
  name: '',
  workDays: '1,2,3,4,5,6',
  startTime: '08:00',
  endTime: '17:00',
  gracePeriodMinutes: 15,
  latePenaltyType: 'FLAT_PER_LATE',
  latePenaltyAmount: 25000,
  isDefault: false,
};

const EMPTY_DEPT_FORM = {
  code: '',
  name: '',
};

export function SettingsClient() {
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [holidayForm, setHolidayForm] = useState({ date: '', name: '' });
  const [alertMsg, setAlertMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Location form
  const [locForm, setLocForm] = useState(EMPTY_LOC_FORM);
  const [editingLocId, setEditingLocId] = useState<string | null>(null);

  // Schedule form
  const [schForm, setSchForm] = useState(EMPTY_SCH_FORM);
  const [editingSchId, setEditingSchId] = useState<string | null>(null);

  // Department form
  const [deptForm, setDeptForm] = useState(EMPTY_DEPT_FORM);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [lRes, sRes, dRes, hRes] = await Promise.all([
      fetch('/api/locations'),
      fetch('/api/schedules'),
      fetch('/api/departments'),
      fetch('/api/holidays'),
    ]);
    if (lRes.ok) setLocations((await lRes.json()).data ?? []);
    if (sRes.ok) setSchedules((await sRes.json()).data ?? []);
    if (dRes.ok) setDepartments((await dRes.json()).data ?? []);
    if (hRes.ok) setHolidays((await hRes.json()).data ?? []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function useCurrentGps() {
    navigator.geolocation?.getCurrentPosition((pos) => {
      setLocForm((f) => ({
        ...f,
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
      }));
    });
  }

  // --- Locations handlers ---
  function startEditLocation(loc: LocationRow) {
    setEditingLocId(loc.id);
    setLocForm({
      name: loc.name,
      address: loc.address,
      latitude: loc.latitude,
      longitude: loc.longitude,
      radiusMeters: loc.radiusMeters,
    });
  }

  function cancelEditLocation() {
    setEditingLocId(null);
    setLocForm(EMPTY_LOC_FORM);
  }

  async function submitLocation(e: React.FormEvent) {
    e.preventDefault();
    setAlertMsg(null);
    const payload = {
      ...locForm,
      latitude: Number(locForm.latitude),
      longitude: Number(locForm.longitude),
      radiusMeters: Number(locForm.radiusMeters),
    };

    const res = editingLocId
      ? await fetch(`/api/locations/${editingLocId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : await fetch('/api/locations', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({ type: 'err', text: j.error ?? 'Gagal menyimpan lokasi' });
      return;
    }
    cancelEditLocation();
    load();
  }

  async function deleteLocation(id: string, name: string) {
    if (
      !window.confirm(
        `Hapus lokasi "${name}"? Karyawan yang terhubung akan dilepas dari lokasi ini.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/locations/${id}`, { method: 'DELETE' });
    if (res.ok) {
      if (editingLocId === id) cancelEditLocation();
      load();
    }
  }

  // --- Schedules handlers ---
  function startEditSchedule(s: ScheduleRow) {
    setEditingSchId(s.id);
    setSchForm({
      name: s.name,
      workDays: s.workDays,
      startTime: s.startTime,
      endTime: s.endTime,
      gracePeriodMinutes: s.gracePeriodMinutes,
      latePenaltyType: s.latePenaltyType,
      latePenaltyAmount: s.latePenaltyAmount,
      isDefault: s.isDefault,
    });
  }

  function cancelEditSchedule() {
    setEditingSchId(null);
    setSchForm(EMPTY_SCH_FORM);
  }

  async function submitSchedule(e: React.FormEvent) {
    e.preventDefault();
    setAlertMsg(null);
    const payload = {
      ...schForm,
      gracePeriodMinutes: Number(schForm.gracePeriodMinutes),
      latePenaltyAmount: Number(schForm.latePenaltyAmount),
    };

    const res = editingSchId
      ? await fetch(`/api/schedules/${editingSchId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
      : await fetch('/api/schedules', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({ type: 'err', text: j.error ?? 'Gagal menyimpan jadwal kerja' });
      return;
    }
    cancelEditSchedule();
    load();
  }

  async function deleteSchedule(id: string, name: string) {
    if (!window.confirm(`Hapus jadwal kerja "${name}"?`)) return;
    setAlertMsg(null);
    const res = await fetch(`/api/schedules/${id}`, { method: 'DELETE' });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({ type: 'err', text: j.error ?? 'Gagal menghapus jadwal kerja' });
      return;
    }
    if (editingSchId === id) cancelEditSchedule();
    load();
  }

  // --- Departments handlers ---
  function startEditDepartment(d: DepartmentRow) {
    setEditingDeptId(d.id);
    setDeptForm({ code: d.code, name: d.name });
  }

  function cancelEditDepartment() {
    setEditingDeptId(null);
    setDeptForm(EMPTY_DEPT_FORM);
  }

  async function submitDepartment(e: React.FormEvent) {
    e.preventDefault();
    setAlertMsg(null);
    const res = editingDeptId
      ? await fetch(`/api/departments/${editingDeptId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(deptForm),
        })
      : await fetch('/api/departments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(deptForm),
        });

    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({ type: 'err', text: j.error ?? 'Gagal menyimpan departemen' });
      return;
    }
    cancelEditDepartment();
    load();
  }

  async function deleteDepartment(id: string, name: string) {
    if (!window.confirm(`Hapus departemen "${name}"?`)) return;
    setAlertMsg(null);
    const res = await fetch(`/api/departments/${id}`, { method: 'DELETE' });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({ type: 'err', text: j.error ?? 'Gagal menghapus departemen' });
      return;
    }
    if (editingDeptId === id) cancelEditDepartment();
    load();
  }

  async function submitHoliday(e: React.FormEvent) {
    e.preventDefault();
    setAlertMsg(null);
    const res = await fetch('/api/holidays', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(holidayForm),
    });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({ type: 'err', text: j.error ?? 'Gagal menambah hari libur' });
      return;
    }
    setHolidayForm({ date: '', name: '' });
    load();
  }

  async function deleteHoliday(id: string, name: string) {
    if (!window.confirm(`Hapus hari libur "${name}"?`)) return;
    const res = await fetch(`/api/holidays/${id}`, { method: 'DELETE' });
    if (res.ok) load();
  }

  async function syncIndonesiaHolidays(year: number) {
    setAlertMsg(null);
    const res = await fetch('/api/holidays/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ year, includeCutiBersama: true }),
    });
    const j = await res.json();
    if (!res.ok || !j.ok) {
      setAlertMsg({
        type: 'err',
        text: j.error ?? `Gagal sinkronisasi tanggal merah ${year}`,
      });
      return;
    }
    setAlertMsg({
      type: 'ok',
      text: `Tanggal merah Indonesia ${year} berhasil disinkronkan (${j.data.added} baru dari ${j.data.totalSource} tanggal).`,
    });
    load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Pengaturan Kantor, Jadwal &amp; Departemen
        </h1>
        <p className="text-sm text-slate-500">
          Konfigurasi titik geofence kantor/cabang, jam kerja &amp; potongan telat, serta
          daftar departemen PT SSS
        </p>
      </div>

      {alertMsg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            alertMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {alertMsg.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Work Locations */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
          <h2 className="text-base font-semibold text-slate-900">
            Lokasi Geofence Kantor / Cabang
          </h2>
          <div className="space-y-2">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className={`rounded-xl border p-3 text-sm ${
                  editingLocId === loc.id
                    ? 'border-blue-500 bg-blue-50/40'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-blue-600" />
                    {loc.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                      Radius {loc.radiusMeters}m
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditLocation(loc)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600 transition"
                      title="Edit lokasi"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLocation(loc.id, loc.name)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition"
                      title="Hapus lokasi"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-slate-500 mt-1">{loc.address}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {loc.latitude}, {loc.longitude}
                </p>
              </div>
            ))}
          </div>

          <form
            onSubmit={submitLocation}
            className="space-y-3 border-t border-slate-200 pt-4 text-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">
                {editingLocId ? 'Edit Lokasi' : 'Tambah Lokasi Baru'}
              </p>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={useCurrentGps}
                  className="text-xs font-medium text-blue-600 hover:underline"
                >
                  Gunakan GPS Saat Ini
                </button>
                {editingLocId && (
                  <button
                    type="button"
                    onClick={cancelEditLocation}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Batal
                  </button>
                )}
              </div>
            </div>
            <input
              required
              value={locForm.name}
              onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
              placeholder="Nama Cabang / Kantor"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <input
              required
              value={locForm.address}
              onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
              placeholder="Alamat lengkap"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="any"
                required
                value={locForm.latitude}
                onChange={(e) =>
                  setLocForm({ ...locForm, latitude: Number(e.target.value) })
                }
                placeholder="Latitude"
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                step="any"
                required
                value={locForm.longitude}
                onChange={(e) =>
                  setLocForm({ ...locForm, longitude: Number(e.target.value) })
                }
                placeholder="Longitude"
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
              <input
                type="number"
                required
                value={locForm.radiusMeters}
                onChange={(e) =>
                  setLocForm({ ...locForm, radiusMeters: Number(e.target.value) })
                }
                placeholder="Radius (m)"
                className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              {editingLocId ? (
                'Simpan Perubahan Lokasi'
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  Tambah Lokasi
                </>
              )}
            </button>
          </form>
        </div>

        {/* Right Column: Schedules + Departments */}
        <div className="space-y-6">
          {/* 2. Work Schedules */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Jadwal Kerja &amp; Aturan Keterlambatan
            </h2>
            <div className="space-y-2">
              {schedules.map((s) => (
                <div
                  key={s.id}
                  className={`rounded-xl border p-3.5 text-sm space-y-1 ${
                    editingSchId === s.id
                      ? 'border-blue-500 bg-blue-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Clock className="h-4 w-4 text-blue-600" />
                      {s.name}
                      {s.isDefault && (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          DEFAULT
                        </span>
                      )}
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {s.startTime} – {s.endTime}
                      </span>
                      <button
                        type="button"
                        onClick={() => startEditSchedule(s)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                        title="Edit jadwal"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      {schedules.length > 1 && (
                        <button
                          type="button"
                          onClick={() => deleteSchedule(s.id, s.name)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Hapus jadwal"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600">
                    Hari kerja: <strong>{s.workDays}</strong> • Toleransi:{' '}
                    <strong>{s.gracePeriodMinutes}m</strong> • Denda:{' '}
                    <strong>{s.latePenaltyType}</strong> ({formatIDR(s.latePenaltyAmount)})
                  </p>
                </div>
              ))}
            </div>

            <form
              onSubmit={submitSchedule}
              className="space-y-3 border-t border-slate-200 pt-4 text-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  {editingSchId ? 'Edit Jadwal Kerja' : 'Tambah Jadwal Kerja'}
                </p>
                {editingSchId && (
                  <button
                    type="button"
                    onClick={cancelEditSchedule}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Batal
                  </button>
                )}
              </div>

              <input
                required
                value={schForm.name}
                onChange={(e) => setSchForm({ ...schForm, name: e.target.value })}
                placeholder="Nama Jadwal (misal: Shift Pagi Operasional)"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    Jam Masuk
                  </label>
                  <input
                    type="time"
                    required
                    value={schForm.startTime}
                    onChange={(e) =>
                      setSchForm({ ...schForm, startTime: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    Jam Pulang
                  </label>
                  <input
                    type="time"
                    required
                    value={schForm.endTime}
                    onChange={(e) =>
                      setSchForm({ ...schForm, endTime: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    Toleransi (m)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    required
                    value={schForm.gracePeriodMinutes}
                    onChange={(e) =>
                      setSchForm({
                        ...schForm,
                        gracePeriodMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    Tipe Potongan Telat
                  </label>
                  <select
                    value={schForm.latePenaltyType}
                    onChange={(e) =>
                      setSchForm({ ...schForm, latePenaltyType: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    <option value="FLAT_PER_LATE">FLAT_PER_LATE (Nominal Flat)</option>
                    <option value="DEDUCT_DAILY_ALLOWANCE">
                      DEDUCT_DAILY_ALLOWANCE (Potong Uang Harian)
                    </option>
                    <option value="NONE">NONE (Tanpa Potongan)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    Nominal Flat / Telat (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={schForm.latePenaltyAmount}
                    onChange={(e) =>
                      setSchForm({
                        ...schForm,
                        latePenaltyAmount: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <input
                  required
                  value={schForm.workDays}
                  onChange={(e) => setSchForm({ ...schForm, workDays: e.target.value })}
                  placeholder="Hari kerja (1,2,3,4,5,6)"
                  className="w-40 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={schForm.isDefault}
                    onChange={(e) =>
                      setSchForm({ ...schForm, isDefault: e.target.checked })
                    }
                  />
                  Jadikan Default
                </label>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {editingSchId ? (
                  'Simpan Perubahan Jadwal'
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Tambah Jadwal
                  </>
                )}
              </button>
            </form>
          </div>

          {/* 3. Departments */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900">
              Master Departemen
            </h2>
            <div className="space-y-2">
              {departments.map((d) => (
                <div
                  key={d.id}
                  className={`flex items-center justify-between rounded-xl border p-3 text-sm ${
                    editingDeptId === d.id
                      ? 'border-blue-500 bg-blue-50/40'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-500" />
                    <span className="font-semibold text-slate-900">{d.name}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-mono text-slate-600">
                      {d.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs text-slate-500 mr-1">
                      {d._count?.employees ?? 0} orang
                    </span>
                    <button
                      type="button"
                      onClick={() => startEditDepartment(d)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-600"
                      title="Edit departemen"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDepartment(d.id, d.name)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Hapus departemen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={submitDepartment}
              className="space-y-3 border-t border-slate-200 pt-4 text-sm"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700">
                  {editingDeptId ? 'Edit Departemen' : 'Tambah Departemen'}
                </p>
                {editingDeptId && (
                  <button
                    type="button"
                    onClick={cancelEditDepartment}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" />
                    Batal
                  </button>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  required
                  value={deptForm.code}
                  onChange={(e) =>
                    setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })
                  }
                  placeholder="Kode (IT)"
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm uppercase"
                />
                <input
                  required
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  placeholder="Nama Departemen"
                  className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {editingDeptId ? (
                  'Simpan Departemen'
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Tambah Departemen
                  </>
                )}
              </button>
            </form>
          </div>

          {/* 4. Holiday Calendar */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Kalender Hari Libur Nasional &amp; Cuti Bersama
              </h2>
              <div className="flex gap-1.5">
                {[2026, 2027].map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => syncIndonesiaHolidays(yr)}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Sync RI {yr}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {holidays.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Belum ada hari libur terdaftar.
                </p>
              ) : (
                holidays.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 text-rose-500" />
                      <div>
                        <p className="font-semibold text-slate-900 text-xs">
                          {h.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatDateID(h.date)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteHoliday(h.id, h.name)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Hapus hari libur"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={submitHoliday}
              className="space-y-3 border-t border-slate-200 pt-4 text-sm"
            >
              <p className="text-xs font-semibold text-slate-700">
                Tambah Hari Libur
              </p>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={holidayForm.date}
                  onChange={(e) =>
                    setHolidayForm({ ...holidayForm, date: e.target.value })
                  }
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  required
                  value={holidayForm.name}
                  onChange={(e) =>
                    setHolidayForm({ ...holidayForm, name: e.target.value })
                  }
                  placeholder="Nama Hari Libur (misal: Tahun Baru)"
                  className="col-span-2 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Tambah Hari Libur
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
