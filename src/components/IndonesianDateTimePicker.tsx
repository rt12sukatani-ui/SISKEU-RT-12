import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Clock, RotateCcw } from 'lucide-react';
import {
  formatParsedDateDdMmmYy,
  formatParsedDateIndonesianLong,
  formatParsedTime24h,
  INDONESIAN_LONG_MONTHS,
  parseIndonesianDateInput,
  parseTime24hInput,
  type ParsedCalendarDate,
  type ParsedTime24h,
} from '../utils/format';

interface IndonesianDateTimePickerProps {
  dateText: string;
  timeText: string;
  isCustom: boolean;
  onDateTextChange: (nextText: string, parsed: ParsedCalendarDate | null) => void;
  onTimeTextChange: (nextText: string, parsed: ParsedTime24h | null) => void;
  onResetToNow: () => void;
}

const WEEKDAY_HEADERS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export const IndonesianDateTimePicker: React.FC<IndonesianDateTimePickerProps> = ({
  dateText,
  timeText,
  isCustom,
  onDateTextChange,
  onTimeTextChange,
  onResetToNow,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [openPopover, setOpenPopover] = useState<'date' | 'time' | null>(null);

  const parsedDate = useMemo(() => parseIndonesianDateInput(dateText), [dateText]);
  const parsedTime = useMemo(() => parseTime24hInput(timeText), [timeText]);

  const [calendarCursor, setCalendarCursor] = useState<{ year: number; month: number }>(() => {
    const base = parsedDate || {
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
    };
    return { year: base.year, month: base.month };
  });

  useEffect(() => {
    if (parsedDate) {
      setCalendarCursor({ year: parsedDate.year, month: parsedDate.month });
    }
  }, [parsedDate?.year, parsedDate?.month]);

  useEffect(() => {
    if (!openPopover) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [openPopover]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(calendarCursor.year, calendarCursor.month - 1, 1).getDay();
    const daysInMonth = new Date(calendarCursor.year, calendarCursor.month, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [calendarCursor.year, calendarCursor.month]);

  const handleDateBlur = () => {
    const parsed = parseIndonesianDateInput(dateText);
    if (parsed) {
      onDateTextChange(formatParsedDateDdMmmYy(parsed), parsed);
    }
  };

  const handleTimeBlur = () => {
    const parsed = parseTime24hInput(timeText);
    if (parsed) {
      onTimeTextChange(formatParsedTime24h(parsed), parsed);
    }
  };

  const selectAllInputText = (input: HTMLInputElement) => {
    input.select();
    try {
      input.setSelectionRange(0, input.value.length);
    } catch {
      // Ignore if selection range is unsupported
    }
  };

  const handlePickDay = (day: number) => {
    const next: ParsedCalendarDate = {
      year: calendarCursor.year,
      month: calendarCursor.month,
      day,
    };
    onDateTextChange(formatParsedDateDdMmmYy(next), next);
    setOpenPopover(null);
  };

  const handlePickHour = (hour: number) => {
    const minutes = parsedTime?.minutes ?? 0;
    const next: ParsedTime24h = { hours: hour, minutes };
    onTimeTextChange(formatParsedTime24h(next), next);
  };

  const handlePickMinute = (minute: number) => {
    const hours = parsedTime?.hours ?? new Date().getHours();
    const next: ParsedTime24h = { hours, minutes: minute };
    onTimeTextChange(formatParsedTime24h(next), next);
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const minYear = Math.min(1960, (parsedDate?.year ?? currentYear) - 5);
    const maxYear = Math.max(currentYear + 5, (parsedDate?.year ?? currentYear) + 5);
    const list: number[] = [];
    for (let y = maxYear; y >= minYear; y -= 1) list.push(y);
    return list;
  }, [currentYear, parsedDate?.year]);

  const dateInvalid = dateText.trim().length > 0 && !parsedDate;
  const timeInvalid = timeText.trim().length > 0 && !parsedTime;

  return (
    <div
      ref={containerRef}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3 space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-tight">
            Tanggal &amp; Jam Transaksi
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
            {parsedDate && parsedTime ? (
              <>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatParsedDateIndonesianLong(parsedDate)} · {formatParsedTime24h(parsedTime)}
                </span>
                {isCustom ? ' (Waktu Kustom)' : ' (Waktu Sekarang)'}
              </>
            ) : (
              'Ketik langsung (mis. 151262 & 2130) atau klik ikon kalender/jam'
            )}
          </p>
        </div>
        {isCustom && (
          <button
            type="button"
            onClick={() => {
              setOpenPopover(null);
              onResetToNow();
            }}
            className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            <span>Sekarang</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {/* Tanggal Input (ddmmmyy / ddmmyy) + Clickable Calendar */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Tanggal (ddmmmyy · mis. 151262)
          </label>
          <div className="relative flex items-center">
            <input
              type="text"
              value={dateText}
              onFocus={(e) => selectAllInputText(e.currentTarget)}
              onMouseUp={(e) => e.preventDefault()}
              onClick={(e) => selectAllInputText(e.currentTarget)}
              onChange={(e) => {
                const val = e.target.value;
                onDateTextChange(val, parseIndonesianDateInput(val));
              }}
              onBlur={handleDateBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleDateBlur();
                }
              }}
              placeholder="15Des62 atau 151262"
              aria-label="Tanggal Transaksi"
              className={`w-full min-h-[42px] pl-3 pr-10 rounded-xl border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-emerald-600/35 ${
                dateInvalid
                  ? 'border-red-400 dark:border-red-700'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            <button
              type="button"
              onClick={() => setOpenPopover((prev) => (prev === 'date' ? null : 'date'))}
              aria-label="Pilih tanggal dari kalender"
              title="Pilih tanggal dari kalender"
              className={`absolute right-1.5 w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                openPopover === 'date'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <CalendarDays className="w-4 h-4" />
            </button>
          </div>
          {dateInvalid && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
              Format tanggal tidak valid. Ketik 6 angka ddmmyy (mis. 151262) atau ddmmmyy (mis. 15Des62).
            </p>
          )}
        </div>

        {/* Jam Input (24h HH:mm / HHmm) + Clickable Clock */}
        <div className="min-w-0">
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
            Jam 24 Jam (HH:mm · mis. 2130)
          </label>
          <div className="relative flex items-center">
            <input
              type="text"
              inputMode="numeric"
              value={timeText}
              onFocus={(e) => selectAllInputText(e.currentTarget)}
              onMouseUp={(e) => e.preventDefault()}
              onClick={(e) => selectAllInputText(e.currentTarget)}
              onChange={(e) => {
                const val = e.target.value;
                onTimeTextChange(val, parseTime24hInput(val));
              }}
              onBlur={handleTimeBlur}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handleTimeBlur();
                }
              }}
              placeholder="21:30 atau 2130"
              aria-label="Jam Transaksi"
              className={`w-full min-h-[42px] pl-3 pr-10 rounded-xl border bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-emerald-600/35 ${
                timeInvalid
                  ? 'border-red-400 dark:border-red-700'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            />
            <button
              type="button"
              onClick={() => setOpenPopover((prev) => (prev === 'time' ? null : 'time'))}
              aria-label="Pilih jam 24 jam"
              title="Pilih jam 24 jam"
              className={`absolute right-1.5 w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                openPopover === 'time'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Clock className="w-4 h-4" />
            </button>
          </div>
          {timeInvalid && (
            <p className="text-[11px] font-medium text-red-600 dark:text-red-400 mt-1">
              Format jam tidak valid. Gunakan 24 jam HH:mm atau 4 angka (mis. 2130 → 21:30).
            </p>
          )}
        </div>
      </div>

      {/* Inline Clickable Indonesian Calendar Panel */}
      {openPopover === 'date' && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-3 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                setCalendarCursor((prev) =>
                  prev.month === 1
                    ? { year: prev.year - 1, month: 12 }
                    : { year: prev.year, month: prev.month - 1 }
                )
              }
              aria-label="Bulan sebelumnya"
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <select
                value={calendarCursor.month}
                onChange={(e) =>
                  setCalendarCursor((prev) => ({ ...prev, month: Number(e.target.value) }))
                }
                aria-label="Pilih bulan"
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {INDONESIAN_LONG_MONTHS.map((mName, idx) => (
                  <option key={mName} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
              <select
                value={calendarCursor.year}
                onChange={(e) =>
                  setCalendarCursor((prev) => ({ ...prev, year: Number(e.target.value) }))
                }
                aria-label="Pilih tahun"
                className="h-8 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold font-mono-num text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() =>
                setCalendarCursor((prev) =>
                  prev.month === 12
                    ? { year: prev.year + 1, month: 1 }
                    : { year: prev.year, month: prev.month + 1 }
                )
              }
              aria-label="Bulan berikutnya"
              className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_HEADERS.map((wd) => (
              <span
                key={wd}
                className="text-[10px] font-bold text-slate-400 dark:text-slate-500 py-1"
              >
                {wd}
              </span>
            ))}
            {calendarCells.map((day, idx) => {
              if (day === null) {
                return <span key={`empty-${idx}`} />;
              }
              const isSelected =
                parsedDate?.year === calendarCursor.year &&
                parsedDate?.month === calendarCursor.month &&
                parsedDate?.day === day;
              const now = new Date();
              const isToday =
                now.getFullYear() === calendarCursor.year &&
                now.getMonth() + 1 === calendarCursor.month &&
                now.getDate() === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handlePickDay(day)}
                  className={`h-8 rounded-lg text-xs font-semibold font-mono-num transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-700 text-white font-bold shadow-xs'
                      : isToday
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const todayParsed: ParsedCalendarDate = {
                  year: now.getFullYear(),
                  month: now.getMonth() + 1,
                  day: now.getDate(),
                };
                onDateTextChange(formatParsedDateDdMmmYy(todayParsed), todayParsed);
                setOpenPopover(null);
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Pilih Hari Ini
            </button>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {/* Inline Clickable 24-Hour Time Picker Panel */}
      {openPopover === 'time' && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 p-3 shadow-sm space-y-2.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                Jam (00–23)
              </p>
              <div className="grid grid-cols-4 gap-1 max-h-40 overflow-y-auto pr-0.5">
                {Array.from({ length: 24 }, (_, h) => {
                  const active = parsedTime?.hours === h;
                  return (
                    <button
                      key={h}
                      type="button"
                      onClick={() => handlePickHour(h)}
                      className={`h-8 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white font-bold'
                          : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      {String(h).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-1.5">
                Menit (00–59)
              </p>
              <div className="grid grid-cols-4 gap-1 max-h-40 overflow-y-auto pr-0.5">
                {Array.from({ length: 60 }, (_, m) => {
                  const active = parsedTime?.minutes === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handlePickMinute(m)}
                      className={`h-8 rounded-lg text-xs font-mono-num font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-emerald-700 text-white font-bold'
                          : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
                      }`}
                    >
                      {String(m).padStart(2, '0')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const nowTime: ParsedTime24h = {
                  hours: now.getHours(),
                  minutes: now.getMinutes(),
                };
                onTimeTextChange(formatParsedTime24h(nowTime), nowTime);
                setOpenPopover(null);
              }}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Jam Sekarang
            </button>
            <button
              type="button"
              onClick={() => setOpenPopover(null)}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
