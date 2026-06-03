/**
 * callback_data format — must stay under 64 bytes (Telegram limit).
 *
 * All actions share the prefix `acp:<token>:<action>:<args>` where:
 *   acp     = "Aurora Calendar Picker" namespace, avoids collisions with other bots
 *   token   = 6-char base36 session id (≈ 36⁶ ≈ 2¹⁰ × 10⁶ entropy, plenty for short-lived pickers)
 *   action  = one of: nav, day, time, back, cancel, noop
 *
 * Examples (all well under 64 bytes):
 *   acp:a3b9k2:nav:2026-07   → navigate to July 2026
 *   acp:a3b9k2:day:2026-06-15
 *   acp:a3b9k2:time:14:30
 *   acp:a3b9k2:back
 *   acp:a3b9k2:cancel
 *   acp:a3b9k2:noop          → blank padding button
 */

export const CALLBACK_PREFIX = 'acp';

export type CallbackAction =
  | { kind: 'nav'; token: string; year: number; month: number }
  | { kind: 'day'; token: string; date: string }
  | { kind: 'time'; token: string; time: string }
  | { kind: 'back'; token: string }
  | { kind: 'cancel'; token: string }
  | { kind: 'noop'; token: string }
  | { kind: 'unknown' };

export function encodeNav(token: string, year: number, month: number): string {
  return `${CALLBACK_PREFIX}:${token}:nav:${year}-${String(month).padStart(2, '0')}`;
}

export function encodeDay(token: string, date: string): string {
  return `${CALLBACK_PREFIX}:${token}:day:${date}`;
}

export function encodeTime(token: string, time: string): string {
  return `${CALLBACK_PREFIX}:${token}:time:${time}`;
}

export function encodeBack(token: string): string {
  return `${CALLBACK_PREFIX}:${token}:back`;
}

export function encodeCancel(token: string): string {
  return `${CALLBACK_PREFIX}:${token}:cancel`;
}

export function encodeNoop(token: string): string {
  return `${CALLBACK_PREFIX}:${token}:noop`;
}

export function decode(data: string): CallbackAction {
  const parts = data.split(':');
  if (parts.length < 3 || parts[0] !== CALLBACK_PREFIX) return { kind: 'unknown' };

  const token = parts[1]!;
  const action = parts[2]!;

  switch (action) {
    case 'nav': {
      const ym = parts[3];
      if (!ym) return { kind: 'unknown' };
      const [y, m] = ym.split('-').map(Number);
      if (!y || !m) return { kind: 'unknown' };
      return { kind: 'nav', token, year: y, month: m };
    }
    case 'day': {
      const date = parts[3];
      if (!date) return { kind: 'unknown' };
      return { kind: 'day', token, date };
    }
    case 'time': {
      // time has internal ":" → reassemble parts[3]+parts[4]
      const time = parts.slice(3).join(':');
      if (!time) return { kind: 'unknown' };
      return { kind: 'time', token, time };
    }
    case 'back':
      return { kind: 'back', token };
    case 'cancel':
      return { kind: 'cancel', token };
    case 'noop':
      return { kind: 'noop', token };
    default:
      return { kind: 'unknown' };
  }
}

/** Generate a short, URL-safe token. ~31 bits of entropy via crypto.randomBytes. */
export function generateToken(): string {
  // 6 base36 chars ≈ 31 bits, plenty for short-lived sessions
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const n = (bytes[0]! << 24) | (bytes[1]! << 16) | (bytes[2]! << 8) | bytes[3]!;
  return Math.abs(n).toString(36).padStart(6, '0').slice(-6);
}
