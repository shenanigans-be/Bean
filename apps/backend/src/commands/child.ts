import type { Child } from '@beansprout/shared';
import type { Infrastructure } from '../infra/types';
import { DomainError } from '../errors/domain.js';

/**
 * Child domain errors
 */
export class ChildNotFoundError extends DomainError {
  constructor(public readonly childId: number) {
    super('child_not_found', `Child ${childId} not found`);
  }
}

export class AccessDeniedError extends DomainError {
  constructor(message: string = 'Access denied') {
    super('access_denied', message);
  }
}

/**
 * Command: Get a child by ID
 */
export interface GetChildCommand {
  id: number;
}

export async function handleGetChild(
  cmd: GetChildCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Child } | { ok: false; error: ChildNotFoundError | AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  // For now, just check existence
  const child = await infra.children.getById(cmd.id);
  
  if (!child) {
    return { ok: false, error: new ChildNotFoundError(cmd.id) };
  }
  
  return { ok: true, value: child };
}

/**
 * Command: Create a child
 */
export interface CreateChildCommand {
  name: string;
}

export async function handleCreateChild(
  cmd: CreateChildCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Child } | { ok: false; error: AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  
  const child = await infra.children.create(cmd.name, infra.clock.now());
  return { ok: true, value: child };
}

/**
 * Command: Update a child
 */
export interface UpdateChildCommand {
  id: number;
  name: string;
}

export async function handleUpdateChild(
  cmd: UpdateChildCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Child } | { ok: false; error: ChildNotFoundError | AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  
  const existing = await infra.children.getById(cmd.id);
  if (!existing) {
    return { ok: false, error: new ChildNotFoundError(cmd.id) };
  }
  
  const child = await infra.children.update(cmd.id, cmd.name);
  return { ok: true, value: child };
}

/**
 * Command: Delete a child
 */
export interface DeleteChildCommand {
  id: number;
}

export async function handleDeleteChild(
  cmd: DeleteChildCommand,
  infra: Infrastructure
): Promise<{ ok: true } | { ok: false; error: ChildNotFoundError | AccessDeniedError }> {
  // TODO: Add auth check when caregiver auth is implemented
  
  const existing = await infra.children.getById(cmd.id);
  if (!existing) {
    return { ok: false, error: new ChildNotFoundError(cmd.id) };
  }
  
  await infra.children.delete(cmd.id);
  return { ok: true };
}
