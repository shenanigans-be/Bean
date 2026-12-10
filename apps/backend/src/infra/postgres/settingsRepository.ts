import type { Settings } from '@beansprout/shared';
import type { SettingsRepository } from '../types';
import type { Db } from '../../db';

export class PostgresSettingsRepository implements SettingsRepository {
  constructor(private db: Db) {}

  async get(): Promise<Settings | null> {
    const { rows } = await this.db.query<{ defaults: Settings }>(
      'SELECT defaults AS settings FROM settings WHERE id = 1'
    );
    return rows[0]?.settings ?? null;
  }

  async update(settings: Partial<Settings>): Promise<Settings> {
    const { rows } = await this.db.query<{ defaults: Settings }>(
      'UPDATE settings SET defaults = $1 WHERE id = 1 RETURNING defaults AS settings',
      [JSON.stringify(settings)]
    );
    return rows[0].settings;
  }
}
