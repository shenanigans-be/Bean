import type { Child, Entry, Settings } from '@beansprout/shared';

/**
 * Infrastructure interfaces for dependency injection.
 * Commands depend on these interfaces, not concrete implementations.
 * This enables testing with in-memory fakes and swapping implementations.
 */

export interface Clock {
  now(): Date;
}

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export interface ChildRepository {
  getAll(): Promise<Child[]>;
  getById(id: number): Promise<Child | null>;
  create(name: string, createdAt: Date): Promise<Child>;
  update(id: number, name: string): Promise<Child>;
  delete(id: number): Promise<void>;
}

export interface EntryRepository {
  getAll(): Promise<Entry[]>;
  getAllByChildId(childId: number): Promise<Entry[]>;
  getById(id: number): Promise<Entry | null>;
  create(entry: Omit<Entry, 'id'>): Promise<Entry>;
  update(id: number, entry: Partial<Omit<Entry, 'id' | 'type' | 'childId'>>): Promise<Entry>;
  delete(id: number): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<Settings | null>;
  update(settings: Partial<Settings>): Promise<Settings>;
}

/**
 * Main infrastructure interface used by commands.
 */
export interface Infrastructure {
  children: ChildRepository;
  entries: EntryRepository;
  settings: SettingsRepository;
  clock: Clock;
}