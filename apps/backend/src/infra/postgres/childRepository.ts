import type { Child, Entry, Settings } from '@beansprout/shared';
import type { ChildRepository } from '../types';
import type { Db } from '../../db';

export class PostgresChildRepository implements ChildRepository {
  constructor(private db: Db) {}

  async getAll(): Promise<Child[]> {
    const { rows } = await this.db.query<Child>(
      `SELECT id, name, created_at AS "createdAt" FROM children ORDER BY created_at DESC`
    );
    return rows;
  }

  async getById(id: number): Promise<Child | null> {
    const { rows } = await this.db.query<Child>(
      `SELECT id, name, created_at AS "createdAt" FROM children WHERE id = $1`,
      [id]
    );
    return rows[0] ?? null;
  }

  async create(name: string, createdAt: Date): Promise<Child> {
    const { rows } = await this.db.query<Child>(
      `INSERT INTO children (name, created_at) VALUES ($1, $2) RETURNING id, name, created_at AS "createdAt"`,
      [name, createdAt]
    );
    return rows[0];
  }

  async update(id: number, name: string): Promise<Child> {
    const { rows } = await this.db.query<Child>(
      `UPDATE children SET name = $1 WHERE id = $2 RETURNING id, name, created_at AS "createdAt"`,
      [name, id]
    );
    return rows[0];
  }

  async delete(id: number): Promise<void> {
    await this.db.query(`DELETE FROM children WHERE id = $1`, [id]);
  }
}
