import { describe, it, expect } from 'vitest';
import { handleGetChild, handleCreateChild, handleUpdateChild, handleDeleteChild, ChildNotFoundError } from './child.js';
import type { Infrastructure, ChildRepository, SettingsRepository } from '../infra/types.js';
import type { Child, Settings } from '@beansprout/shared';

/**
 * In-memory test infrastructure for unit testing commands without a database
 */
function createTestInfrastructure() {
  const children = new Map<number, Child>();
  let nextId = 1;

  const childRepo: ChildRepository = {
    async getAll(): Promise<Child[]> {
      return Array.from(children.values()).sort((a, b) => a.id - b.id);
    },
    async getById(id: number): Promise<Child | null> {
      return children.get(id) ?? null;
    },
    async create(name: string, createdAt: string): Promise<Child> {
      const id = nextId++;
      const child: Child = {
        id,
        name,
        createdAt,
      };
      children.set(id, child);
      return child;
    },
    async update(id: number, name: string): Promise<Child> {
      const existing = children.get(id);
      if (!existing) throw new Error('Child not found');
      const updated = { ...existing, name };
      children.set(id, updated);
      return updated;
    },
    async delete(id: number): Promise<void> {
      children.delete(id);
    },
  };

  const settingsRepo: SettingsRepository = {
    async get(): Promise<Settings | null> {
      return null;
    },
    async update(settings: Settings): Promise<Settings> {
      return settings;
    },
  };

  const entryRepo = {
    async getAll() {
      return [];
    },
    async getAllByChildId(_childId: number) {
      return [];
    },
    async getById(_id: number) {
      return null;
    },
    async create(_entry: any) {
      return {} as Child;
    },
    async update(_id: number, _entry: any) {
      return {} as Child;
    },
    async delete(_id: number) {
      // noop
    },
  };

  const clock = {
    now: () => new Date().toISOString(),
  };

  return {
    children: childRepo,
    entries: entryRepo,
    settings: settingsRepo,
    clock,
  } as Infrastructure;
}

describe('handleGetChild', () => {
  it('returns the child when it exists', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.children.create('Test Child', new Date().toISOString());

    const result = await handleGetChild({ id: created.id }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(created.id);
      expect(result.value.name).toBe('Test Child');
    }
  });

  it('returns ChildNotFoundError when child does not exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleGetChild({ id: 999 }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(ChildNotFoundError);
    }
  });
});

describe('handleCreateChild', () => {
  it('creates a new child', async () => {
    const infra = createTestInfrastructure();

    const result = await handleCreateChild({ name: 'New Child' }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(1);
      expect(result.value.name).toBe('New Child');
      expect(result.value.createdAt).toBeDefined();
    }
  });
});

describe('handleUpdateChild', () => {
  it('updates an existing child', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.children.create('Old Name', new Date().toISOString());

    const result = await handleUpdateChild({ id: created.id, name: 'New Name' }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(created.id);
      expect(result.value.name).toBe('New Name');
    }
  });

  it('returns ChildNotFoundError when child does not exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleUpdateChild({ id: 999, name: 'New Name' }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(ChildNotFoundError);
    }
  });
});

describe('handleDeleteChild', () => {
  it('deletes an existing child', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.children.create('To Delete', new Date().toISOString());

    const result = await handleDeleteChild({ id: created.id }, infra);

    expect(result.ok).toBe(true);

    // Verify it's actually deleted
    const getAfterDelete = await handleGetChild({ id: created.id }, infra);
    expect(getAfterDelete.ok).toBe(false);
  });

  it('returns ChildNotFoundError when child does not exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleDeleteChild({ id: 999 }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(ChildNotFoundError);
    }
  });
});
