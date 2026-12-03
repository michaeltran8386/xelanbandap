import { AppError } from './error-handler.ts';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 30;

interface Bucket {
  fails: number;
  windowStart: number;
}

/**
 * Slows down password guessing: after 5 wrong passwords for one email (or 30 from one IP)
 * within 15 minutes, further attempts are refused until the window passes.
 */
export class LoginThrottle {
  private buckets = new Map<string, Bucket>();

  constructor(private readonly clock: () => number = Date.now) {}

  private bucket(key: string): Bucket {
    const t = this.clock();
    const b = this.buckets.get(key);
    if (!b || t - b.windowStart >= WINDOW_MS) {
      const fresh = { fails: 0, windowStart: t };
      this.buckets.set(key, fresh);
      return fresh;
    }
    return b;
  }

  public assertAllowed(email: string, ip: string): void {
    const byEmail = this.bucket(`e:${email.trim().toLowerCase()}`);
    const byIp = this.bucket(`i:${ip}`);
    if (byEmail.fails >= MAX_FAILS_PER_EMAIL || byIp.fails >= MAX_FAILS_PER_IP) {
      const resetAt = Math.max(byEmail.windowStart, byIp.windowStart) + WINDOW_MS;
      const minutes = Math.max(1, Math.ceil((resetAt - this.clock()) / 60000));
      throw new AppError(
        429,
        'TOO_MANY_REQUESTS',
        `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${minutes} phút.`,
      );
    }
  }

  public recordFailure(email: string, ip: string): void {
    this.bucket(`e:${email.trim().toLowerCase()}`).fails += 1;
    this.bucket(`i:${ip}`).fails += 1;
    if (this.buckets.size > 10_000) this.prune();
  }

  public recordSuccess(email: string): void {
    this.buckets.delete(`e:${email.trim().toLowerCase()}`);
  }

  private prune(): void {
    const t = this.clock();
    for (const [key, b] of this.buckets) if (t - b.windowStart >= WINDOW_MS) this.buckets.delete(key);
  }
}
