import type { Child } from '@beansprout/shared';
import type { Infrastructure } from '../../infra/types';

/**
 * List all children.
 * This is a read-only operation, so it returns the children directly.
 * Write operations will return Result<T, DomainError> types.
 */
export async function handleListChildren(
  infra: Infrastructure
): Promise<Child[]> {
  return await infra.children.getAll();
}
