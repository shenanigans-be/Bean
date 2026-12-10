import type { Entry, NewEntry } from '@beansprout/shared';
import type { Infrastructure } from '../infra/types';
import { DomainError } from '../errors/domain.js';

/**
 * Entry domain errors
 */
export class EntryNotFoundError extends DomainError {
  constructor(public readonly entryId: number) {
    super('entry_not_found', `Entry ${entryId} not found`);
  }
}

export class AccessDeniedError extends DomainError {
  constructor(message: string = 'Access denied') {
    super('access_denied', message);
  }
}

/**
 * Command: List entries for a child
 */
export interface ListEntriesCommand {
  childId: number;
}

export async function handleListEntries(
  cmd: ListEntriesCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Entry[] } | { ok: false; error: AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  const entries = await infra.entries.getAllByChildId(cmd.childId);
  return { ok: true, value: entries };
}

/**
 * Command: Create an entry
 */
export interface CreateEntryCommand {
  childId: number;
  entry: Omit<Entry, 'id'>;
}

export async function handleCreateEntry(
  cmd: CreateEntryCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Entry } | { ok: false; error: AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  const entry = await infra.entries.create(cmd.entry);
  return { ok: true, value: entry };
}

/**
 * Command: Get an entry by ID
 */
export interface GetEntryCommand {
  id: number;
  childId: number;
}

export async function handleGetEntry(
  cmd: GetEntryCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Entry } | { ok: false; error: EntryNotFoundError | AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  const entry = await infra.entries.getById(cmd.id);
  
  if (!entry || entry.childId !== cmd.childId) {
    return { ok: false, error: new EntryNotFoundError(cmd.id) };
  }
  
  return { ok: true, value: entry };
}

/**
 * Command: Update an entry
 */
export interface UpdateEntryCommand {
  id: number;
  childId: number;
  updates: Partial<Pick<Entry, 'occurredAt' | 'createdBy' | 'data'>>;
}

export async function handleUpdateEntry(
  cmd: UpdateEntryCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Entry } | { ok: false; error: EntryNotFoundError | AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  const existing = await infra.entries.getById(cmd.id);
  
  if (!existing || existing.childId !== cmd.childId) {
    return { ok: false, error: new EntryNotFoundError(cmd.id) };
  }
  
  const entry = await infra.entries.update(cmd.id, cmd.updates);
  return { ok: true, value: entry };
}

/**
 * Command: Delete an entry
 */
export interface DeleteEntryCommand {
  id: number;
  childId: number;
}

export async function handleDeleteEntry(
  cmd: DeleteEntryCommand,
  infra: Infrastructure
): Promise<{ ok: true } | { ok: false; error: EntryNotFoundError | AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  const existing = await infra.entries.getById(cmd.id);
  
  if (!existing || existing.childId !== cmd.childId) {
    return { ok: false, error: new EntryNotFoundError(cmd.id) };
  }
  
  await infra.entries.delete(cmd.id);
  return { ok: true };
}
