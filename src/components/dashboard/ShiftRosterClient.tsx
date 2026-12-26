'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { UserRole } from '@prisma/client';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Copy,
  Layers,
  Moon,
  Search,
  Settings2,
  X,
} from 'lucide-react';
import { getJakartaDateString } from '@/lib/geofence';
import { getJakartaDayOfWeek, shiftJakartaDateString } from '@/lib/shift';

interface ScheduleTemplate {
  id: string;
  name: string;
  workDays: string;
  startTime: string;
  endTime: string;
  isOvernight: boolean;
  color: string;
  gracePeriodMinutes: number;
  isDefault: boolean;
}

interface RosterEmployee {
  id: string;
  nik: string;
  fullName: string;
  position: string;
  workScheduleId: string | null;
  department: { id: string; name: string; code: string };
}

interface RosterAssignment {
  id: string;
  employeeId: string;
  workScheduleId: string | null;
  shiftDate: string;
  isOff: boolean;
  notes: string | null;
  workSchedule: ScheduleTemplate | null;
}

interface DepartmentOption {
  id: string;
  name: string;
  code: string;
}

interface ShiftRosterClientProps {
  userRole: UserRole;
}

const DAY_NAMES_SHORT = ['', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatColumnDate(dateStr: string): { dayLabel: string; dateLabel: string } {
  const d = new Date(`${dateStr}T12:00:00+07:00`);
  const dow = getJakartaDayOfWeek(d);
  const day = Number(dateStr.slice(8, 10));
  const monthIdx = Number(dateStr.slice(5, 7)) - 1;
  return {
    dayLabel: DAY_NAMES_SHORT[dow] ?? '',
    dateLabel: `${day} ${MONTH_NAMES_SHORT[monthIdx] ?? ''}`,
  };
}

function getMondayOfCurrentWeek(): string {
  const today = getJakartaDateString(new Date());
  const dow = getJakartaDayOfWeek(new Date(`${today}T12:00:00+07:00`));
  return shiftJakartaDateString(today, -(dow - 1));
}

export function ShiftRosterClient({ userRole }: ShiftRosterClientProps) {
  const todayStr = useMemo(() => getJakartaDateString(new Date()), []);
  const [startDate, setStartDate] = useState<string>(() => getMondayOfCurrentWeek());
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);
  const endDate = useMemo(
    () => shiftJakartaDateString(startDate, rangeDays - 1),
    [startDate, rangeDays]
  );

  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [departmentId, setDepartmentId] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');

  const [dates, setDates] = useState<string[]>([]);
  const [schedules, setSchedules] = useState<ScheduleTemplate[]>([]);
  const [employees, setEmployees] = useState<RosterEmployee[]>([]);
  const [assignments, setAssignments] = useState<RosterAssignment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [alertMsg, setAlertMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Single cell editor state
  const [editingCell, setEditingCell] = useState<{
    employee: RosterEmployee;
    dateStr: string;
    mode: 'SHIFT' | 'OFF' | 'RESET';
    workScheduleId: string;
    notes: string;
  } | null>(null);

  // Bulk assign modal state
  const [showBulkModal, setShowBulkModal] = useState<boolean>(false);
  const [bulkEmpIds, setBulkEmpIds] = useState<string[]>([]);
  const [bulkStartDate, setBulkStartDate] = useState<string>(startDate);
  const [bulkEndDate, setBulkEndDate] = useState<string>(endDate);
  const [bulkMode, setBulkMode] = useState<'SHIFT' | 'OFF' | 'RESET'>('SHIFT');
  const [bulkScheduleId, setBulkScheduleId] = useState<string>('');
  const [bulkWeekdays, setBulkWeekdays] = useState<number[]>([1, 2, 3, 4, 5, 6, 7]);
  const [bulkNotes, setBulkNotes] = useState<string>('');

  const loadRoster = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ startDate, endDate });
    if (departmentId) params.set('departmentId', departmentId);
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());

    const res = await fetch(`/api/shifts?${params.toString()}`);
    const json = await res.json();
    if (res.ok && json.ok) {
      setDates(json.data.dates ?? []);
      setSchedules(json.data.schedules ?? []);
      setEmployees(json.data.employees ?? []);
      setAssignments(json.data.assignments ?? []);
    } else {
      setAlertMsg({ type: 'err', text: json.error ?? 'Gagal memuat roster shift' });
    }
    setLoading(false);
  }, [startDate, endDate, departmentId, debouncedSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let active = true;
    fetch('/api/departments')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) setDepartments(json.data ?? []);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ startDate, endDate });
    if (departmentId) params.set('departmentId', departmentId);
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());

    fetch(`/api/shifts?${params.toString()}`)
      .then(async (res) => ({ ok: res.ok, json: await res.json() }))
      .then(({ ok, json }) => {
        if (!active) return;
        if (ok && json.ok) {
          setDates(json.data.dates ?? []);
          setSchedules(json.data.schedules ?? []);
          setEmployees(json.data.employees ?? []);
          setAssignments(json.data.assignments ?? []);
        } else {
          setAlertMsg({ type: 'err', text: json.error ?? 'Gagal memuat roster shift' });
        }
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [startDate, endDate, departmentId, debouncedSearch]);

  const scheduleMap = useMemo(() => {
    const map = new Map<string, ScheduleTemplate>();
    for (const s of schedules) map.set(s.id, s);
    return map;
  }, [schedules]);

  const defaultCompanySchedule = useMemo(
    () => schedules.find((s) => s.isDefault) ?? schedules[0] ?? null,
    [schedules]
  );

  const assignmentMap = useMemo(() => {
    const map = new Map<string, RosterAssignment>();
    for (const a of assignments) {
      map.set(`${a.employeeId}__${a.shiftDate}`, a);
    }
    return map;
  }, [assignments]);

  function openCellEditor(emp: RosterEmployee, dateStr: string) {
    const existing = assignmentMap.get(`${emp.id}__${dateStr}`);
    const fallbackScheduleId =
      existing?.workScheduleId ??
      emp.workScheduleId ??
      defaultCompanySchedule?.id ??
      '';

    setEditingCell({
      employee: emp,
      dateStr,
      mode: existing ? (existing.isOff ? 'OFF' : 'SHIFT') : 'SHIFT',
      workScheduleId: fallbackScheduleId,
      notes: existing?.notes ?? '',
    });
  }

  async function saveCellEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCell) return;
    setSaving(true);
    setAlertMsg(null);
    try {
      if (editingCell.mode === 'RESET') {
        const res = await fetch('/api/shifts', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            employeeId: editingCell.employee.id,
            shiftDate: editingCell.dateStr,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          setAlertMsg({ type: 'err', text: json.error ?? 'Gagal mereset shift' });
          return;
        }
      } else {
        const res = await fetch('/api/shifts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            assignments: [
              {
                employeeId: editingCell.employee.id,
                shiftDate: editingCell.dateStr,
                workScheduleId:
                  editingCell.mode === 'OFF' ? null : editingCell.workScheduleId || null,
                isOff: editingCell.mode === 'OFF',
                notes: editingCell.notes.trim() || null,
              },
            ],
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          setAlertMsg({ type: 'err', text: json.error ?? 'Gagal menyimpan shift' });
          return;
        }
      }
      setEditingCell(null);
      setAlertMsg({ type: 'ok', text: 'Jadwal shift berhasil diperbarui.' });
      await loadRoster();
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyPreviousWeek() {
    const prevStart = shiftJakartaDateString(startDate, -7);
    if (
      !window.confirm(
        `Salin jadwal shift khusus dari minggu ${prevStart} ke minggu ${startDate}?`
      )
    ) {
      return;
    }
    setSaving(true);
    setAlertMsg(null);
    try {
      const res = await fetch('/api/shifts/copy-week', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceStartDate: prevStart,
          targetStartDate: startDate,
          departmentId: departmentId || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAlertMsg({ type: 'err', text: json.error ?? 'Gagal menyalin jadwal minggu lalu' });
        return;
      }
      setAlertMsg({
        type: 'ok',
        text: `Berhasil menyalin ${json.data.copiedCount} jadwal shift dari minggu sebelumnya.`,
      });
      await loadRoster();
    } finally {
      setSaving(false);
    }
  }

  function openBulkModal() {
    setBulkEmpIds(employees.map((e) => e.id));
    setBulkStartDate(startDate);
    setBulkEndDate(shiftJakartaDateString(startDate, 6));
    setBulkMode('SHIFT');
    setBulkScheduleId(defaultCompanySchedule?.id ?? schedules[0]?.id ?? '');
    setBulkWeekdays([1, 2, 3, 4, 5]);
    setBulkNotes('');
    setShowBulkModal(true);
  }

  async function submitBulkAssign(e: React.FormEvent) {
    e.preventDefault();
    if (bulkEmpIds.length === 0) {
      setAlertMsg({ type: 'err', text: 'Pilih minimal 1 karyawan.' });
      return;
    }

    const targetDates: string[] = [];
    let cursor = bulkStartDate;
    let guard = 0;
    while (cursor <= bulkEndDate && guard < 45) {
      const dow = getJakartaDayOfWeek(new Date(`${cursor}T12:00:00+07:00`));
      if (bulkWeekdays.includes(dow)) {
        targetDates.push(cursor);
      }
      cursor = shiftJakartaDateString(cursor, 1);
      guard++;
    }

    if (targetDates.length === 0) {
      setAlertMsg({ type: 'err', text: 'Tidak ada tanggal yang cocok dengan filter hari.' });
      return;
    }

    const payloadAssignments = [];
    for (const empId of bulkEmpIds) {
      for (const d of targetDates) {
        payloadAssignments.push({
          employeeId: empId,
          shiftDate: d,
          workScheduleId: bulkMode === 'OFF' ? null : bulkScheduleId || null,
          isOff: bulkMode === 'OFF',
          notes: bulkNotes.trim() || null,
        });
      }
    }

    if (payloadAssignments.length > 500) {
      setAlertMsg({
        type: 'err',
        text: `Terlalu banyak sel (${payloadAssignments.length}). Maksimal 500 sel per batch.`,
      });
      return;
    }

    setSaving(true);
    setAlertMsg(null);
    try {
      const res = await fetch('/api/shifts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assignments: payloadAssignments }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setAlertMsg({ type: 'err', text: json.error ?? 'Gagal melakukan bulk assign' });
        return;
      }
      setShowBulkModal(false);
      setAlertMsg({
        type: 'ok',
        text: `Berhasil memperbarui ${json.data.updatedCount} jadwal shift.`,
      });
      await loadRoster();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Manajemen Shift Kerja</h1>
          <p className="text-sm text-slate-500">
            Atur roster shift harian/mingguan karyawan, termasuk shift malam lintas hari dan hari libur (OFF).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyPreviousWeek}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" />
            Salin Minggu Lalu
          </button>
          <button
            type="button"
            onClick={openBulkModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
          >
            <Layers className="h-3.5 w-3.5" />
            Bulk Assign Shift
          </button>
          {userRole === 'ADMIN' && (
            <Link
              href="/dashboard/settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Template Shift
            </Link>
          )}
        </div>
      </div>

      {alertMsg && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm ${
            alertMsg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          <span>{alertMsg.text}</span>
          <button type="button" onClick={() => setAlertMsg(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Controls Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStartDate((d) => shiftJakartaDateString(d, -rangeDays))}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            title="Periode sebelumnya"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setStartDate(getMondayOfCurrentWeek())}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <Calendar className="h-3.5 w-3.5 text-blue-600" />
            Minggu Ini
          </button>
          <button
            type="button"
            onClick={() => setStartDate((d) => shiftJakartaDateString(d, rangeDays))}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100"
            title="Periode berikutnya"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-1 text-xs font-medium text-slate-600">
            {startDate} s/d {endDate}
          </span>

          <div className="ml-2 flex rounded-lg border border-slate-200 p-0.5 text-xs">
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  rangeDays === days
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {days}H
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama / NIK..."
              className="w-48 rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <select
            value={departmentId}
            onChange={(e) => setDepartmentId(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          >
            <option value="">Semua Departemen</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-slate-600">Template Shift:</span>
        {schedules.map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: s.color || '#2563eb' }}
            />
            {s.name} ({s.startTime}–{s.endTime})
            {s.isOvernight && (
              <span className="inline-flex items-center gap-0.5 rounded bg-indigo-100 px-1 py-0.5 text-[10px] font-bold text-indigo-700">
                <Moon className="h-2.5 w-2.5" />
                Malam
              </span>
            )}
          </span>
        ))}
        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-700">
          OFF / Libur
        </span>
      </div>

      {/* Roster Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="sticky left-0 z-10 min-w-[200px] bg-slate-50 px-4 py-3 font-semibold text-slate-700 border-r border-slate-200">
                Karyawan
              </th>
              {dates.map((d) => {
                const { dayLabel, dateLabel } = formatColumnDate(d);
                const isToday = d === todayStr;
                return (
                  <th
                    key={d}
                    className={`min-w-[115px] px-2.5 py-2.5 text-center font-semibold border-r border-slate-100 ${
                      isToday ? 'bg-blue-50 text-blue-700' : 'text-slate-700'
                    }`}
                  >
                    <div className="text-[11px] uppercase tracking-wide">{dayLabel}</div>
                    <div className="text-xs font-bold">{dateLabel}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={dates.length + 1} className="px-4 py-10 text-center text-slate-400">
                  Memuat roster shift...
                </td>
              </tr>
            ) : employees.length === 0 ? (
              <tr>
                <td colSpan={dates.length + 1} className="px-4 py-10 text-center text-slate-400">
                  Tidak ada karyawan yang sesuai filter.
                </td>
              </tr>
            ) : (
              employees.map((emp) => {
                const fallbackSchedule =
                  (emp.workScheduleId ? scheduleMap.get(emp.workScheduleId) : null) ??
                  defaultCompanySchedule;

                return (
                  <tr key={emp.id} className="hover:bg-slate-50/60">
                    <td className="sticky left-0 z-10 bg-white px-4 py-2.5 border-r border-slate-200">
                      <p className="font-semibold text-slate-900 truncate max-w-[180px]">
                        {emp.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {emp.nik} • {emp.department.code}
                      </p>
                    </td>

                    {dates.map((d) => {
                      const override = assignmentMap.get(`${emp.id}__${d}`);
                      const isToday = d === todayStr;

                      if (override?.isOff) {
                        return (
                          <td
                            key={d}
                            className={`p-1.5 border-r border-slate-100 text-center ${
                              isToday ? 'bg-blue-50/30' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openCellEditor(emp, d)}
                              className="w-full rounded-lg border border-rose-200 bg-rose-50 px-2 py-2 text-[11px] font-bold text-rose-700 hover:bg-rose-100 transition"
                            >
                              OFF
                              {override.notes && (
                                <span className="block truncate text-[10px] font-normal text-rose-500">
                                  {override.notes}
                                </span>
                              )}
                            </button>
                          </td>
                        );
                      }

                      if (override?.workSchedule) {
                        const sch = override.workSchedule;
                        return (
                          <td
                            key={d}
                            className={`p-1.5 border-r border-slate-100 text-center ${
                              isToday ? 'bg-blue-50/30' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openCellEditor(emp, d)}
                              className="w-full rounded-lg border px-2 py-1.5 text-left transition hover:opacity-90"
                              style={{
                                borderColor: sch.color || '#2563eb',
                                backgroundColor: `${sch.color || '#2563eb'}14`,
                              }}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span
                                  className="truncate text-[11px] font-bold"
                                  style={{ color: sch.color || '#2563eb' }}
                                >
                                  {sch.name}
                                </span>
                                {sch.isOvernight && (
                                  <Moon className="h-3 w-3 shrink-0 text-indigo-600" />
                                )}
                              </div>
                              <div className="text-[10px] text-slate-700 font-medium">
                                {sch.startTime}–{sch.endTime}
                              </div>
                            </button>
                          </td>
                        );
                      }

                      // Default / non-override cell
                      const dow = String(
                        getJakartaDayOfWeek(new Date(`${d}T12:00:00+07:00`))
                      );
                      const isScheduledWorkDay = fallbackSchedule
                        ? fallbackSchedule.workDays
                            .split(',')
                            .map((x) => x.trim())
                            .includes(dow)
                        : false;

                      return (
                        <td
                          key={d}
                          className={`p-1.5 border-r border-slate-100 text-center ${
                            isToday ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => openCellEditor(emp, d)}
                            className="w-full rounded-lg border border-dashed border-slate-200 px-2 py-1.5 text-left text-slate-500 hover:border-blue-300 hover:bg-blue-50/40 transition"
                          >
                            {fallbackSchedule && isScheduledWorkDay ? (
                              <>
                                <div className="truncate text-[10px] font-medium text-slate-600">
                                  {fallbackSchedule.name}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {fallbackSchedule.startTime}–{fallbackSchedule.endTime}
                                </div>
                              </>
                            ) : (
                              <div className="py-1 text-center text-[10px] text-slate-400">
                                Libur
                              </div>
                            )}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Single Cell Edit Modal */}
      {editingCell && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={saveCellEdit}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Atur Shift Karyawan</h3>
                <p className="text-xs text-slate-500">
                  {editingCell.employee.fullName} ({editingCell.employee.nik}) •{' '}
                  <strong>{editingCell.dateStr}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              {(
                [
                  { id: 'SHIFT', label: 'Pilih Shift' },
                  { id: 'OFF', label: 'Libur (OFF)' },
                  { id: 'RESET', label: 'Ikut Default' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEditingCell({ ...editingCell, mode: opt.id })}
                  className={`rounded-lg border px-3 py-2 font-semibold transition ${
                    editingCell.mode === opt.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {editingCell.mode === 'SHIFT' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Template Shift
                </label>
                <select
                  required
                  value={editingCell.workScheduleId}
                  onChange={(e) =>
                    setEditingCell({ ...editingCell, workScheduleId: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime} – {s.endTime})
                      {s.isOvernight ? ' [Malam]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {editingCell.mode !== 'RESET' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Catatan (opsional)
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={editingCell.notes}
                  onChange={(e) =>
                    setEditingCell({ ...editingCell, notes: e.target.value })
                  }
                  placeholder="Misal: Tukar shift dengan Budi / Backup"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Assign Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={submitBulkAssign}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Bulk Assign Shift</h3>
                <p className="text-xs text-slate-500">
                  Terapkan jadwal shift ke banyak karyawan dan rentang tanggal sekaligus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Dari Tanggal
                </label>
                <input
                  type="date"
                  required
                  value={bulkStartDate}
                  onChange={(e) => setBulkStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Sampai Tanggal
                </label>
                <input
                  type="date"
                  required
                  value={bulkEndDate}
                  onChange={(e) => setBulkEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Terapkan pada Hari
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7].map((dow) => {
                  const active = bulkWeekdays.includes(dow);
                  return (
                    <button
                      key={dow}
                      type="button"
                      onClick={() =>
                        setBulkWeekdays((prev) =>
                          prev.includes(dow)
                            ? prev.filter((x) => x !== dow)
                            : [...prev, dow].sort()
                        )
                      }
                      className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                        active
                          ? 'border-blue-600 bg-blue-50 text-blue-700'
                          : 'border-slate-200 text-slate-500'
                      }`}
                    >
                      {DAY_NAMES_SHORT[dow]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => setBulkMode('SHIFT')}
                className={`rounded-lg border px-3 py-2 font-semibold ${
                  bulkMode === 'SHIFT'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Assign Shift
              </button>
              <button
                type="button"
                onClick={() => setBulkMode('OFF')}
                className={`rounded-lg border px-3 py-2 font-semibold ${
                  bulkMode === 'OFF'
                    ? 'border-rose-600 bg-rose-50 text-rose-700'
                    : 'border-slate-200 text-slate-600'
                }`}
              >
                Tandai Libur (OFF)
              </button>
            </div>

            {bulkMode === 'SHIFT' && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pilih Shift
                </label>
                <select
                  required
                  value={bulkScheduleId}
                  onChange={(e) => setBulkScheduleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {schedules.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.startTime} – {s.endTime})
                      {s.isOvernight ? ' [Malam]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Pilih Karyawan ({bulkEmpIds.length}/{employees.length})
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setBulkEmpIds(
                      bulkEmpIds.length === employees.length
                        ? []
                        : employees.map((e) => e.id)
                    )
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  {bulkEmpIds.length === employees.length ? 'Kosongkan' : 'Pilih Semua'}
                </button>
              </div>
              <div className="max-h-40 overflow-y-auto rounded-lg border border-slate-200 p-2 space-y-1">
                {employees.map((emp) => (
                  <label
                    key={emp.id}
                    className="flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={bulkEmpIds.includes(emp.id)}
                      onChange={(e) =>
                        setBulkEmpIds((prev) =>
                          e.target.checked
                            ? [...prev, emp.id]
                            : prev.filter((id) => id !== emp.id)
                        )
                      }
                    />
                    <span className="font-medium text-slate-800">{emp.fullName}</span>
                    <span className="text-slate-400">({emp.nik})</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Catatan (opsional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={bulkNotes}
                onChange={(e) => setBulkNotes(e.target.value)}
                placeholder="Misal: Jadwal Rotasi Minggu 3"
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBulkModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Menyimpan...' : 'Terapkan Shift'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
