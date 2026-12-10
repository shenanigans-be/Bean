import type { Entry } from '@beansprout/shared';
import type { EntryRepository } from '../types';
import type { Db } from '../../db';
import { ENTRY_COLUMNS } from '../../db';

export class PostgresEntryRepository implements EntryRepository {
  constructor(private db: Db) {}

  async getAll(): Promise<Entry[]> {
    const { rows } = await this.db.query<Entry>(
      `SELECT ${ENTRY_COLUMNS} FROM entries ORDER BY occurred_at DESC, id DESC`
    );
    return rows;
  }

  async getAllByChildId(childId: number): Promise<Entry[]> {
    const { rows } = await this.db.query<Entry>(
      `SELECT ${ENTRY_COLUMNS} FROM entries WHERE child_id = $1 ORDER BY occurred_at_sort DESC, id DESC`,
      [childId]
    );
    return rows;
  }

  async getById(id: number): Promise<Entry | null> {
    const { rows } = await this.db.query<Entry>(
      `SELECT ${ENTRY_COLUMNS} FROM entries WHERE id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  async create(entry: Omit<Entry, 'id'>): Promise<Entry> {
    const { type, childId, occurredAt, createdBy, createdAt, data } = entry;
    const { rows } = await this.db.query<Entry>(
      `INSERT INTO entries (child_id, type, occurred_at, occurred_at_sort, created_by, created_at, data)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${ENTRY_COLUMNS}`,
      [
        childId,
        type,
        occurredAt,
        toSortKey(occurredAt),
        createdBy,
        createdAt,
        JSON.stringify(data),
      ]
    );
    return rows[0];
  }

  async update(
    id: number,
    entry: Partial<Omit<Entry, 'id' | 'type' | 'childId'>>
  ): Promise<Entry> {
    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (entry.occurredAt !== undefined) {
      updates.push(`occurred_at = $${paramIndex++}`);
      values.push(entry.occurredAt);
      updates.push(`occurred_at_sort = $${paramIndex++}`);
      values.push(toSortKey(entry.occurredAt));
    }
    if (entry.createdBy !== undefined) {
      updates.push(`created_by = $${paramIndex++}`);
      values.push(entry.createdBy);
    }
    if (entry.data !== undefined) {
      updates.push(`data = $${paramIndex++}`);
      values.push(JSON.stringify(entry.data));
    }

    if (updates.length === 0) {
      throw new Error('update() called with no fields to update');
    }

    values.push(id);
    const { rows } = await this.db.query<Entry>(
      `UPDATE entries SET ${updates.join(', ')} WHERE id = $${paramIndex} RETURNING ${ENTRY_COLUMNS}`,
      values
    );
    return rows[0];
  }

  async delete(id: number): Promise<void> {
    await this.db.query('DELETE FROM entries WHERE id = $1', [id]);
  }
}

function toSortKey(occurredAt: string): string {
  // Parse "dd/mm/yyyy - HH:MM" to "yyyy-mm-dd HH:MM" for sorting
  const match = occurredAt.match(/^(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}:\d{2})$/);
  if (!match) return occurredAt;
  const [, day, month, year, time] = match;
  return `${year}-${month}-${day} ${time}`;
}
