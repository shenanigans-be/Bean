import type { Infrastructure } from '../types';
import type { Db } from '../../db';
import {
  PostgresChildRepository,
  PostgresEntryRepository,
  PostgresSettingsRepository,
} from './postgres';
import { SystemClock } from '../types';

/**
 * Creates the default infrastructure implementation using PostgreSQL.
 */
export function createInfrastructure(db: Db): Infrastructure {
  return {
    children: new PostgresChildRepository(db),
    entries: new PostgresEntryRepository(db),
    settings: new PostgresSettingsRepository(db),
    clock: new SystemClock(),
  };
}
