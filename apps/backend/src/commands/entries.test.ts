import { describe, it, expect } from 'vitest';
import { handleListEntries, handleCreateEntry, handleGetEntry, handleUpdateEntry, handleDeleteEntry, EntryNotFoundError } from './entries.js';
import type { Infrastructure, EntryRepository, ChildRepository, SettingsRepository } from '../infra/types.js';
import type { Entry, Child, Settings } from '@beansprout/shared';

/**
 * In-memory test infrastructure for unit testing commands without a database
 */
function createTestInfrastructure() {
  const entries = new Map<number, Entry>();
  const children = new Map<number, Child>();
  let nextEntryId = 1;
  let nextChildId = 1;

  const entryRepo: EntryRepository = {
    async getAll(): Promise<Entry[]> {
      return Array.from(entries.values());
    },
    async getAllByChildId(childId: number): Promise<Entry[]> {
      return Array.from(entries.values()).filter(e => e.childId === childId);
    },
    async getById(id: number): Promise<Entry | null> {
      return entries.get(id) ?? null;
    },
    async create(entry: Omit<Entry, 'id'>): Promise<Entry> {
      const id = nextEntryId++;
      const newEntry: Entry = { ...entry, id };
      entries.set(id, newEntry);
      return newEntry;
    },
    async update(id: number, updates: Partial<Omit<Entry, 'id' | 'type' | 'childId'>>): Promise<Entry> {
      const existing = entries.get(id);
      if (!existing) throw new Error('Entry not found');
      const updated = { ...existing, ...updates };
      entries.set(id, updated);
      return updated;
    },
    async delete(id: number): Promise<void> {
      entries.delete(id);
    },
  };

  const childRepo: ChildRepository = {
    async getAll() {
      return Array.from(children.values());
    },
    async getById(id: number) {
      return children.get(id) ?? null;
    },
    async create(name: string, createdAt: string) {
      const id = nextChildId++;
      const child: Child = { id, name, createdAt };
      children.set(id, child);
      return child;
    },
    async update(id: number, name: string) {
      const existing = children.get(id);
      if (!existing) throw new Error('Child not found');
      const updated = { ...existing, name };
      children.set(id, updated);
      return updated;
    },
    async delete(id: number) {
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

function createTestEntry(childId: number, type: string = 'bottle'): Omit<Entry, 'id'> {
  return {
    type: type as any,
    childId,
    occurredAt: '01/01/2026 - 10:00',
    createdBy: 'Test Caregiver',
    createdAt: new Date().toISOString(),
    data: type === 'bottle' ? { how: 'bottle', amount: 100, who: 'Parent' } : 
           type === 'diaper' ? { how: 'poop', color: 'brown' } : {},
  };
}

describe('handleListEntries', () => {
  it('lists all entries for a child', async () => {
    const infra = createTestInfrastructure();
    await infra.entries.create(createTestEntry(1));
    await infra.entries.create(createTestEntry(1));

    const result = await handleListEntries({ childId: 1 }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.length).toBe(2);
    }
  });

  it('returns empty array when no entries exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleListEntries({ childId: 1 }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual([]);
    }
  });
});

describe('handleCreateEntry', () => {
  it('creates a new entry', async () => {
    const infra = createTestInfrastructure();
    const entryData = createTestEntry(1);

    const result = await handleCreateEntry({ childId: 1, entry: entryData }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(1);
      expect(result.value.childId).toBe(1);
      expect(result.value.type).toBe('bottle');
    }
  });
});

describe('handleGetEntry', () => {
  it('returns the entry when it exists', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.entries.create(createTestEntry(1));

    const result = await handleGetEntry({ id: created.id, childId: 1 }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.id).toBe(created.id);
    }
  });

  it('returns EntryNotFoundError when entry does not exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleGetEntry({ id: 999, childId: 1 }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EntryNotFoundError);
    }
  });

  it('returns EntryNotFoundError when entry belongs to another child', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.entries.create(createTestEntry(2));

    const result = await handleGetEntry({ id: created.id, childId: 1 }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EntryNotFoundError);
    }
  });
});

describe('handleUpdateEntry', () => {
  it('updates an existing entry', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.entries.create(createTestEntry(1));

    const result = await handleUpdateEntry(
      { 
        id: created.id, 
        childId: 1, 
        updates: { occurredAt: '02/01/2026 - 11:00', createdBy: 'Updated By' } 
      }, 
      infra
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.occurredAt).toBe('02/01/2026 - 11:00');
      expect(result.value.createdBy).toBe('Updated By');
    }
  });

  it('returns EntryNotFoundError when entry does not exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleUpdateEntry(
      { id: 999, childId: 1, updates: { createdBy: 'Test' } }, 
      infra
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EntryNotFoundError);
    }
  });

  it('returns EntryNotFoundError when entry belongs to another child', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.entries.create(createTestEntry(2));

    const result = await handleUpdateEntry(
      { id: created.id, childId: 1, updates: { createdBy: 'Test' } }, 
      infra
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EntryNotFoundError);
    }
  });
});

describe('handleDeleteEntry', () => {
  it('deletes an existing entry', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.entries.create(createTestEntry(1));

    const result = await handleDeleteEntry({ id: created.id, childId: 1 }, infra);

    expect(result.ok).toBe(true);

    // Verify it's actually deleted
    const getAfterDelete = await handleGetEntry({ id: created.id, childId: 1 }, infra);
    expect(getAfterDelete.ok).toBe(false);
  });

  it('returns EntryNotFoundError when entry does not exist', async () => {
    const infra = createTestInfrastructure();

    const result = await handleDeleteEntry({ id: 999, childId: 1 }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EntryNotFoundError);
    }
  });

  it('returns EntryNotFoundError when entry belongs to another child', async () => {
    const infra = createTestInfrastructure();
    const created = await infra.entries.create(createTestEntry(2));

    const result = await handleDeleteEntry({ id: created.id, childId: 1 }, infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(EntryNotFoundError);
    }
  });
});
