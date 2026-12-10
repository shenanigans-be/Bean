import { describe, it, expect, beforeEach } from 'vitest';
import { handleListChildren } from './listChildren';
import type { Child } from '@beansprout/shared';
import type { Infrastructure, ChildRepository, Clock } from '../infra/types';

/**
 * In-memory test implementation of ChildRepository
 */
class InMemoryChildRepository implements ChildRepository {
  private children: Child[] = [];

  async getAll(): Promise<Child[]> {
    // Sort by creation date descending (newest first), matching PostgreSQL implementation
    return [...this.children].sort((a, b) => 
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getById(id: number): Promise<Child | null> {
    return this.children.find(c => c.id === id) ?? null;
  }

  async create(name: string, createdAt: Date): Promise<Child> {
    const child: Child = {
      id: this.children.length + 1,
      name,
      createdAt: createdAt.toISOString(),
    };
    this.children.push(child);
    return child;
  }

  async update(id: number, name: string): Promise<Child> {
    const index = this.children.findIndex(c => c.id === id);
    if (index === -1) {
      throw new Error('Child not found');
    }
    this.children[index] = { ...this.children[index], name };
    return this.children[index];
  }

  async delete(id: number): Promise<void> {
    this.children = this.children.filter(c => c.id !== id);
  }

  // Test helper
  seed(children: Child[]): void {
    this.children = [...children];
  }
}

/**
 * Fake clock for testing
 */
class FakeClock implements Clock {
  constructor(private fixedDate: Date = new Date('2024-01-01T00:00:00Z')) {}

  now(): Date {
    return this.fixedDate;
  }
}

describe('handleListChildren', () => {
  let childRepo: InMemoryChildRepository;
  let infra: Infrastructure;

  beforeEach(() => {
    childRepo = new InMemoryChildRepository();
    infra = {
      children: childRepo,
      entries: {
        getAll: async () => [],
        getById: async () => null,
        create: async () => {
          throw new Error('Not implemented in test');
        },
        update: async () => {
          throw new Error('Not implemented in test');
        },
        delete: async () => {
          throw new Error('Not implemented in test');
        },
      },
      settings: {
        get: async () => null,
        update: async () => {
          throw new Error('Not implemented in test');
        },
      },
      clock: new FakeClock(),
    };
  });

  it('returns empty array when no children exist', async () => {
    const result = await handleListChildren(infra);
    expect(result).toEqual([]);
  });

  it('returns all children sorted by creation date', async () => {
    childRepo.seed([
      { id: 1, name: 'Alice', createdAt: '2024-01-01T00:00:00Z' },
      { id: 2, name: 'Bob', createdAt: '2024-01-02T00:00:00Z' },
      { id: 3, name: 'Charlie', createdAt: '2024-01-03T00:00:00Z' },
    ]);

    const result = await handleListChildren(infra);

    expect(result).toHaveLength(3);
    expect(result.map(c => c.name)).toEqual(['Charlie', 'Bob', 'Alice']);
  });

  it('returns a new array (not the internal reference)', async () => {
    childRepo.seed([
      { id: 1, name: 'Test', createdAt: '2024-01-01T00:00:00Z' },
    ]);

    const result1 = await handleListChildren(infra);
    const result2 = await handleListChildren(infra);

    expect(result1).not.toBe(result2);
    expect(result1).toEqual(result2);
  });
});
