import type { PickerSession } from './types.js';

/**
 * Simple in-memory session store with TTL.
 *
 * For multi-instance deployments swap with Redis / Postgres. The interface stays the same.
 */
export class SessionStore {
  private map = new Map<string, PickerSession>();
  private ttlMs: number;
  private sweeper: NodeJS.Timeout;

  constructor(ttlMinutes = 30) {
    this.ttlMs = ttlMinutes * 60 * 1000;
    // Sweep stale sessions every minute
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref?.();
  }

  put(s: PickerSession): void {
    this.map.set(s.token, s);
  }

  get(token: string): PickerSession | undefined {
    const s = this.map.get(token);
    if (!s) return undefined;
    if (Date.now() - s.createdAt > this.ttlMs) {
      this.map.delete(token);
      return undefined;
    }
    return s;
  }

  delete(token: string): void {
    this.map.delete(token);
  }

  /** For diagnostics. */
  size(): number {
    return this.map.size;
  }

  private sweep(): void {
    const cutoff = Date.now() - this.ttlMs;
    for (const [token, s] of this.map.entries()) {
      if (s.createdAt < cutoff) this.map.delete(token);
    }
  }

  dispose(): void {
    clearInterval(this.sweeper);
  }
}
