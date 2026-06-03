import type { PickerLocale } from './types.js';

export const LOCALES: Record<string, PickerLocale> = {
  'de-DE': {
    monthNames: [
      'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
      'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember',
    ],
    weekdayShort: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
    firstWeekday: 1,
    back: '« Zurück',
    cancel: '✖ Abbrechen',
    noop: ' ',
  },
  'en-US': {
    monthNames: [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ],
    weekdayShort: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    firstWeekday: 0,
    back: '« Back',
    cancel: '✖ Cancel',
    noop: ' ',
  },
  'es-ES': {
    monthNames: [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
    ],
    weekdayShort: ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'],
    firstWeekday: 1,
    back: '« Atrás',
    cancel: '✖ Cancelar',
    noop: ' ',
  },
};

export function getLocale(code: string | undefined): PickerLocale {
  if (!code) return LOCALES['de-DE'];
  return LOCALES[code] ?? LOCALES[code.split('-')[0]!] ?? LOCALES['de-DE'];
}
