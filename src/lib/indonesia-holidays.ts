export interface IndonesiaHolidayItem {
  date: string; // YYYY-MM-DD
  name: string;
  isCutiBersama?: boolean;
}

/**
 * Daftar resmi Libur Nasional & Cuti Bersama Indonesia (SKB 3 Menteri).
 */
export const INDONESIA_HOLIDAYS: Record<number, IndonesiaHolidayItem[]> = {
  2026: [
    { date: '2026-01-01', name: 'Tahun Baru 2026 Masehi' },
    { date: '2026-01-16', name: 'Isra Mikraj Nabi Muhammad SAW' },
    { date: '2026-02-16', name: 'Cuti Bersama Tahun Baru Imlek 2577', isCutiBersama: true },
    { date: '2026-02-17', name: 'Tahun Baru Imlek 2577 Kongzili' },
    { date: '2026-03-18', name: 'Cuti Bersama Hari Suci Nyepi', isCutiBersama: true },
    { date: '2026-03-19', name: 'Hari Suci Nyepi (Tahun Baru Saka 1948)' },
    { date: '2026-03-20', name: 'Cuti Bersama Idulfitri 1447 H', isCutiBersama: true },
    { date: '2026-03-21', name: 'Hari Raya Idulfitri 1447 Hijriah' },
    { date: '2026-03-22', name: 'Hari Raya Idulfitri 1447 Hijriah' },
    { date: '2026-03-23', name: 'Cuti Bersama Idulfitri 1447 H', isCutiBersama: true },
    { date: '2026-03-24', name: 'Cuti Bersama Idulfitri 1447 H', isCutiBersama: true },
    { date: '2026-04-03', name: 'Wafat Yesus Kristus (Jumat Agung)' },
    { date: '2026-04-05', name: 'Kebangkitan Yesus Kristus (Paskah)' },
    { date: '2026-05-01', name: 'Hari Buruh Internasional' },
    { date: '2026-05-14', name: 'Kenaikan Yesus Kristus' },
    { date: '2026-05-15', name: 'Cuti Bersama Kenaikan Yesus Kristus', isCutiBersama: true },
    { date: '2026-05-27', name: 'Hari Raya Iduladha 1447 Hijriah' },
    { date: '2026-05-28', name: 'Cuti Bersama Iduladha 1447 H', isCutiBersama: true },
    { date: '2026-05-31', name: 'Hari Raya Waisak 2570 BE' },
    { date: '2026-06-01', name: 'Hari Lahir Pancasila' },
    { date: '2026-06-16', name: 'Tahun Baru Islam 1448 Hijriah' },
    { date: '2026-08-17', name: 'Proklamasi Kemerdekaan RI' },
    { date: '2026-08-25', name: 'Maulid Nabi Muhammad SAW' },
    { date: '2026-12-24', name: 'Cuti Bersama Hari Raya Natal', isCutiBersama: true },
    { date: '2026-12-25', name: 'Kelahiran Yesus Kristus (Hari Raya Natal)' },
  ],
  2027: [
    { date: '2027-01-01', name: 'Tahun Baru 2027 Masehi' },
    { date: '2027-01-05', name: 'Isra Mikraj Nabi Muhammad SAW 1448 H' },
    { date: '2027-02-05', name: 'Cuti Bersama Tahun Baru Imlek 2578', isCutiBersama: true },
    { date: '2027-02-06', name: 'Tahun Baru Imlek 2578 Kongzili' },
    { date: '2027-03-08', name: 'Hari Suci Nyepi (Tahun Baru Saka 1949)' },
    { date: '2027-03-09', name: 'Cuti Bersama Idulfitri 1448 H', isCutiBersama: true },
    { date: '2027-03-10', name: 'Hari Raya Idulfitri 1448 Hijriah' },
    { date: '2027-03-11', name: 'Hari Raya Idulfitri 1448 Hijriah' },
    { date: '2027-03-12', name: 'Cuti Bersama Idulfitri 1448 H', isCutiBersama: true },
    { date: '2027-03-15', name: 'Cuti Bersama Idulfitri 1448 H', isCutiBersama: true },
    { date: '2027-03-26', name: 'Wafat Yesus Kristus (Jumat Agung)' },
    { date: '2027-03-28', name: 'Kebangkitan Yesus Kristus (Paskah)' },
    { date: '2027-05-01', name: 'Hari Buruh Internasional' },
    { date: '2027-05-06', name: 'Kenaikan Yesus Kristus' },
    { date: '2027-05-17', name: 'Hari Raya Iduladha 1448 Hijriah' },
    { date: '2027-05-18', name: 'Cuti Bersama Iduladha 1448 H', isCutiBersama: true },
    { date: '2027-05-19', name: 'Cuti Bersama Hari Raya Waisak', isCutiBersama: true },
    { date: '2027-05-20', name: 'Hari Raya Waisak 2571 BE' },
    { date: '2027-06-01', name: 'Hari Lahir Pancasila' },
    { date: '2027-06-06', name: '1 Muharam Tahun Baru Islam 1449 H' },
    { date: '2027-08-15', name: 'Maulid Nabi Muhammad SAW 1449 H' },
    { date: '2027-08-17', name: 'Proklamasi Kemerdekaan RI' },
    { date: '2027-12-24', name: 'Cuti Bersama Hari Raya Natal', isCutiBersama: true },
    { date: '2027-12-25', name: 'Kelahiran Yesus Kristus (Hari Raya Natal)' },
  ],
};

export const DEFAULT_WORK_DAYS = '1,2,3,4,5,6'; // Senin - Sabtu

export function getIndonesiaHolidaysForYear(
  year: number,
  includeCutiBersama = true
): IndonesiaHolidayItem[] {
  const list = INDONESIA_HOLIDAYS[year] ?? [];
  return includeCutiBersama ? list : list.filter((h) => !h.isCutiBersama);
}

export function getIndonesiaHolidaysForMonth(
  monthStr: string,
  includeCutiBersama = true
): IndonesiaHolidayItem[] {
  const year = Number(monthStr.slice(0, 4));
  if (!Number.isFinite(year)) return [];
  return getIndonesiaHolidaysForYear(year, includeCutiBersama).filter((h) =>
    h.date.startsWith(`${monthStr}-`)
  );
}
