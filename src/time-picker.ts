import type { InlineKeyboardButton } from 'telegraf/types';
import type { PickerLocale, TimePickerConfig } from './types.js';
import { encodeBack, encodeCancel, encodeTime } from './callback.js';

type Btn = InlineKeyboardButton.CallbackButton;
const btn = (text: string, callback_data: string): Btn => ({ text, callback_data });

export const DEFAULT_TIME_CONFIG: TimePickerConfig = {
  startHour: 6,
  endHour: 23,
  intervalMinutes: 30,
  columnsPerRow: 4,
};

/**
 * Build a time-slot grid keyboard.
 *
 * Generates HH:mm slots from startHour..endHour in intervalMinutes steps.
 * Last row always contains [« Back] [✖ Cancel].
 */
export function buildTimePickerKeyboard(opts: {
  token: string;
  locale: PickerLocale;
  selectedDate: string; // YYYY-MM-DD — purely informational (header)
  config?: Partial<TimePickerConfig>;
}): { rows: Btn[][]; headerText: string } {
  const { token, locale, selectedDate, config: cfg } = opts;
  const config: TimePickerConfig = { ...DEFAULT_TIME_CONFIG, ...cfg };

  const slots: string[] = [];
  for (let h = config.startHour; h <= config.endHour; h++) {
    const step = 60 / config.intervalMinutes;
    for (let i = 0; i < step; i++) {
      const m = i * config.intervalMinutes;
      if (m >= 60) break;
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }
  }

  const rows: Btn[][] = [];
  let current: Btn[] = [];
  for (const slot of slots) {
    current.push(btn(slot, encodeTime(token, slot)));
    if (current.length === config.columnsPerRow) {
      rows.push(current);
      current = [];
    }
  }
  if (current.length > 0) {
    while (current.length < config.columnsPerRow) current.push(btn(' ', encodeTime(token, '__noop__')));
    rows.push(current);
  }

  rows.push([btn(locale.back, encodeBack(token)), btn(locale.cancel, encodeCancel(token))]);

  return {
    rows,
    headerText: `📅 ${selectedDate}`,
  };
}
