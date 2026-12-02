'use client';

import { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus } from 'lucide-react';
import { formatIDR } from '@/lib/format';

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
  startTime: string;
  endTime: string;
  gracePeriodMinutes: number;
  latePenaltyType: string;
  latePenaltyAmount: number;
}

export function SettingsClient() {
  const [locations, setLocations] = useState<LocationRow[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const [locForm, setLocForm] = useState({
    name: '',
    address: '',
    latitude: -6.2,
    longitude: 106.816666,
    radiusMeters: 100,
  });

  const load = useCallback(async () => {
    const [lRes, sRes] = await Promise.all([
      fetch('/api/locations'),
      fetch('/api/schedules'),
    ]);
    if (lRes.ok) setLocations((await lRes.json()).data ?? []);
    if (sRes.ok) setSchedules((await sRes.json()).data ?? []);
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

  async function addLocation(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/locations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...locForm,
        latitude: Number(locForm.latitude),
        longitude: Number(locForm.longitude),
        radiusMeters: Number(locForm.radiusMeters),
      }),
    });
    if (res.ok) {
      setLocForm({
        name: '',
        address: '',
        latitude: -6.2,
        longitude: 106.816666,
        radiusMeters: 100,
      });
      load();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Pengaturan Lokasi &amp; Jam Kerja
        </h1>
        <p className="text-sm text-slate-500">
          Konfigurasi titik geofence kantor/cabang dan aturan keterlambatan PT SSS
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Work Locations */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">
            Lokasi Geofence Kantor / Cabang
          </h2>
          <div className="space-y-2">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="rounded-xl border border-slate-200 p-3 text-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 text-blue-600" />
                    {loc.name}
                  </span>
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">
                    Radius {loc.radiusMeters}m
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">{loc.address}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {loc.latitude}, {loc.longitude}
                </p>
              </div>
            ))}
          </div>

          <form
            onSubmit={addLocation}
            className="space-y-3 border-t border-slate-200 pt-4 text-sm"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-700">
                Tambah Lokasi Baru
              </p>
              <button
                type="button"
                onClick={useCurrentGps}
                className="text-xs font-medium text-blue-600 hover:underline"
              >
                Gunakan GPS Saat Ini
              </button>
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
              <Plus className="h-4 w-4" />
              Tambah Lokasi
            </button>
          </form>
        </div>

        {/* Work Schedules */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm h-fit">
          <h2 className="text-base font-semibold text-slate-900">
            Jadwal Kerja &amp; Aturan Keterlambatan
          </h2>
          <div className="space-y-3">
            {schedules.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-slate-200 p-4 text-sm space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">{s.name}</span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                    {s.startTime} – {s.endTime}
                  </span>
                </div>
                <p className="text-xs text-slate-600">
                  Toleransi keterlambatan: <strong>{s.gracePeriodMinutes} menit</strong>
                </p>
                <p className="text-xs text-slate-600">
                  Potongan telat: <strong>{s.latePenaltyType}</strong> (
                  {formatIDR(s.latePenaltyAmount)})
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
