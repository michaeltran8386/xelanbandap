import type { AuthUser, OjtSeedDataset } from '../../../shared/contracts/ojt-contract.ts';

/** Collections of the dataset, each persisted as its own table keyed by item id. */
export const DATASET_COLLECTIONS = [
  'periods',
  'students',
  'companies',
  'positions',
  'applications',
  'interviews',
  'invitations',
  'placements',
  'notifications',
] as const satisfies ReadonlyArray<keyof OjtSeedDataset>;

export type DatasetCollection = (typeof DATASET_COLLECTIONS)[number];

/** Store bookkeeping that must survive restarts (ids stay unique, reminders are not re-sent). */
export interface StoreMeta {
  idSeq: number;
  reminderSentKeys: string[];
}

export interface CollectionChanges {
  /** New or modified items, in dataset order. */
  upserts: Array<{ id: string } & Record<string, unknown>>;
  deletedIds: string[];
}

export type DatasetChanges = Partial<Record<DatasetCollection, CollectionChanges>>;

export interface PersistedSession {
  token: string;
  user: AuthUser;
  expiresAt: Date;
}

/**
 * Durable backing for the in-memory store. The store stays the source of business rules;
 * every committed transaction is written through here before it is acknowledged.
 */
export interface StorePersistence {
  /** Returns null when nothing has been stored yet (fresh database). */
  load(): Promise<{ dataset: OjtSeedDataset; meta: StoreMeta | null } | null>;
  /** Writes all changes and meta atomically; throws if anything fails. */
  save(changes: DatasetChanges, meta: StoreMeta | null): Promise<void>;
}

export interface SessionPersistence {
  saveSession(session: PersistedSession): Promise<void>;
  deleteSession(token: string): Promise<void>;
  /** Removes expired rows and returns the rest. */
  loadActiveSessions(now: Date): Promise<PersistedSession[]>;
}
