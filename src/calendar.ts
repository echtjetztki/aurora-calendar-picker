import { DateTime } from 'luxon';
import type { InlineKeyboardButton } from 'telegraf/types';
import type { PickerLocale } from './types.js';
import {
  encodeCancel,
  encodeDay,
  encodeNav,
  encodeNoop,
} from './callback.js';

type Btn = InlineKeyboardButton.CallbackButton;

const btn = (text: string, callback_data: string): Btn => ({ text, callback_data });

/**
 * Build the inline_keyboard grid for a calendar month view.
 *
 * Layout (7 columns, 8 rows):
 *   Row 0: «  <month>YYYY  »            (navigation header)
 *   Row 1: weekday names (no-op buttons)
 *   Row 2-7: day numbers (1-31 across the month grid)
 *   Row 8: ✖ Abbrechen
 *
 * Days outside the current month are rendered as no-op blank buttons so the grid stays a clean 7×.
 */
export function buildCalendarKeyboard(opts: {
  token: string;
  year: number;
  month: number; // 1-12
  locale: PickerLocale;
  /** Earliest selectable date (inclusive). If null, no lower bound. */
  minDate?: DateTime | null;
  /** Latest selectable date (inclusive). If null, no upper bound. */
  maxDate?: DateTime | null;
}): { rows: Btn[][]; headerText: string } {
  const { token, year, month, locale, minDate, maxDate } = opts;

  const monthStart = DateTime.fromObject({ year, month, day: 1 });
  if (!monthStart.isValid) throw new Error(`invalid year/month: ${year}/${month}`);

  const daysInMonth = monthStart.daysInMonth!;
  const monthName = locale.monthNames[month - 1];

  // Navigation header
  const prev = monthStart.minus({ months: 1 });
  const next = monthStart.plus({ months: 1 });
  const header: Btn[] = [
    btn('«', encodeNav(token, prev.year, prev.month)),
    btn(`${monthName} ${year}`, encodeNoop(token)),
    btn('»', encodeNav(token, next.year, next.month)),
  ];

  // Weekday header row — re-order based on firstWeekday
  const weekdays = [...locale.weekdayShort];
  if (locale.firstWeekday === 0) {
    // Sunday first → keep as-is if locale already starts with Sunday
    // (de-DE locale uses Mo..So order, so swap-rotate needed; locales control their own order)
  }
  const weekdayRow: Btn[] = weekdays.map((d) => btn(d, encodeNoop(token)));

  // Day grid — calculate offset for first day of month
  // Luxon weekday: 1=Monday … 7=Sunday
  // We need offset into the row (0-based from firstWeekday).
  const firstDow = monthStart.weekday; // 1..7
  // Convert luxon (1=Mon..7=Sun) to grid-index based on firstWeekday
  let offset: number;
  if (locale.firstWeekday === 1) {
    offset = firstDow - 1; // Mo=0, Tu=1, ..., Su=6
  } else {
    offset = firstDow % 7; // Su=0, Mo=1, ..., Sa=6
  }

  const rows: Btn[][] = [header, weekdayRow];
  let current: Btn[] = [];

  // Empty padding cells before first day
  for (let i = 0; i < offset; i++) {
    current.push(btn(' ', encodeNoop(token)));
  }

  // Days 1..daysInMonth
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = DateTime.fromObject({ year, month, day });
    const iso = dt.toFormat('yyyy-MM-dd');

    const tooEarly = minDate ? dt < minDate.startOf('day') : false;
    const tooLate = maxDate ? dt > maxDate.startOf('day') : false;
    const disabled = tooEarly || tooLate;

    const label = disabled ? `·${day}·` : String(day);
    const cb = disabled ? encodeNoop(token) : encodeDay(token, iso);
    current.push(btn(label, cb));

    if (current.length === 7) {
      rows.push(current);
      current = [];
    }
  }

  // Trailing padding
  if (current.length > 0) {
    while (current.length < 7) current.push(btn(' ', encodeNoop(token)));
    rows.push(current);
  }

  // Cancel footer
  rows.push([btn(locale.cancel, encodeCancel(token))]);

  return {
    rows,
    headerText: `${monthName} ${year}`,
  };
}
