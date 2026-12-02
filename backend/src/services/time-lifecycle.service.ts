import { z } from 'zod';
import { IsoDateTimeSchema } from '../../../shared/contracts/ojt-contract.ts';
import { AppError } from '../middleware/error-handler.ts';
import {
  OjtDatabase,
  ojtStore,
  type TimeLifecycleSweepCounts,
} from '../store/ojt-database.ts';

export type TimeLifecycleSweepResult = TimeLifecycleSweepCounts;

export const AdvanceTimePayloadSchema = z
  .strictObject({
    targetTime: IsoDateTimeSchema.optional(),
    advanceMinutes: z.number().positive().optional(),
    advanceHours: z.number().positive().optional(),
  })
  .refine(
    (payload) =>
      payload.targetTime !== undefined ||
      payload.advanceMinutes !== undefined ||
      payload.advanceHours !== undefined,
    'Provide targetTime, advanceMinutes, or advanceHours',
  );

export type AdvanceTimePayload = z.infer<typeof AdvanceTimePayloadSchema>;

/**
 * Runs the deterministic time-driven lifecycle sweep against the OJT store:
 * - Expires OPEN positions past deadlineAt (BR-POS-008)
 * - Voids WAITING NV2 pointing to unavailable positions (BR-APP-013)
 * - Auto-confirms PROPOSED/RESCHEDULE_REQUESTED interviews at T - 24h (BR-INT-009)
 * - Expires PENDING invitations past expiresAt and triggers NV2 cascade (BR-INV-007)
 * - Emits idempotent 24h/2h interview & 24h invitation reminders (BR-NTF-002..004)
 */
export async function runTimeLifecycleSweep(
  now: Date = ojtStore.getNow(),
  store: OjtDatabase = ojtStore,
): Promise<TimeLifecycleSweepResult> {
  return store.runTimeLifecycleSweepInternal(now);
}

/**
 * Advances the simulated server clock and immediately executes the lifecycle sweep.
 */
export async function advanceServerTime(
  rawPayload: unknown,
  store: OjtDatabase = ojtStore,
): Promise<TimeLifecycleSweepResult> {
  const payload = AdvanceTimePayloadSchema.parse(rawPayload);
  const currentNow = store.getNow();

  let nextNow: Date;
  if (payload.targetTime !== undefined) {
    nextNow = new Date(payload.targetTime);
    if (Number.isNaN(nextNow.getTime())) {
      throw new AppError(400, 'BAD_REQUEST', 'Invalid targetTime');
    }
    if (nextNow.getTime() < currentNow.getTime()) {
      throw new AppError(400, 'BAD_REQUEST', 'targetTime cannot move backwards');
    }
  } else {
    const deltaMs =
      (payload.advanceMinutes ?? 0) * 60 * 1000 +
      (payload.advanceHours ?? 0) * 60 * 60 * 1000;
    nextNow = new Date(currentNow.getTime() + deltaMs);
  }

  store.setNow(nextNow);
  return runTimeLifecycleSweep(nextNow, store);
}

