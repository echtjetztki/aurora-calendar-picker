/** A picker session lives from /pick start until date+time both selected. */
export interface PickerSession {
  /** Internal session token included in every callback_data. */
  token: string;
  /** Telegram chatId where the picker is rendered. */
  chatId: number;
  /** Telegram messageId of the picker — we edit this in place. */
  messageId: number;
  /** Stage of the wizard. */
  stage: 'calendar' | 'time';
  /** Year currently displayed in the calendar view. */
  viewYear: number;
  /** Month currently displayed in the calendar view (1-12). */
  viewMonth: number;
  /** Selected date once user picked one (YYYY-MM-DD). */
  selectedDate?: string;
  /** Optional metadata that the caller passes through (e.g. instagram senderId). */
  meta?: Record<string, string>;
  /** Optional webhook URL to POST the result to when the user submits. */
  callbackUrl?: string;
  /** Created timestamp (ms). */
  createdAt: number;
}

/** Result emitted when the user finishes picking. */
export interface PickerResult {
  token: string;
  /** ISO date string YYYY-MM-DD */
  date: string;
  /** HH:mm */
  time: string;
  /** ISO 8601 combined date-time */
  iso: string;
  meta?: Record<string, string>;
}

/** Locale / labels shown in the keyboards. */
export interface PickerLocale {
  monthNames: string[];
  weekdayShort: string[];
  /** Index of first weekday in the calendar (0 = Sunday, 1 = Monday). Default 1. */
  firstWeekday: 0 | 1;
  back: string;
  cancel: string;
  noop: string;
}

/** Configuration for the time picker (slot generation). */
export interface TimePickerConfig {
  /** Earliest selectable hour (0-23). Default 6. */
  startHour: number;
  /** Latest selectable hour (0-23). Default 23. */
  endHour: number;
  /** Minute granularity (15, 30, 60). Default 30. */
  intervalMinutes: 15 | 30 | 60;
  /** Buttons per row in the time grid. Default 4. */
  columnsPerRow: number;
}
