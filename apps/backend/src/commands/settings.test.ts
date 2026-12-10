import { describe, it, expect } from 'vitest';
import { handleGetSettings, handleUpdateSettings, SettingsNotFoundError } from './settings.js';
import type { Infrastructure, SettingsRepository, ChildRepository, EntryRepository } from '../infra/types.js';
import type { Settings, Child, Entry } from '@beansprout/shared';

/**
 * In-memory test infrastructure for unit testing commands without a database
 */
function createTestInfrastructure(initialSettings?: Settings | null) {
  let settings: Settings | null = initialSettings ?? null;

  const settingsRepo: SettingsRepository = {
    async get(): Promise<Settings | null> {
      return settings;
    },
    async update(newSettings: Settings): Promise<Settings> {
      settings = newSettings;
      return newSettings;
    },
  };

  const childRepo: ChildRepository = {
    async getAll() {
      return [];
    },
    async getById(_id: number) {
      return null;
    },
    async create(_name: string, _createdAt: string) {
      return {} as Child;
    },
    async update(_id: number, _name: string) {
      return {} as Child;
    },
    async delete(_id: number) {
      // noop
    },
  };

  const entryRepo: EntryRepository = {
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
      return {} as Entry;
    },
    async update(_id: number, _entry: any) {
      return {} as Entry;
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

describe('handleGetSettings', () => {
  it('returns settings when they exist', async () => {
    const existingSettings: Settings = {
      enabledCategories: ['bottle', 'diaper'],
      defaults: {},
    };
    const infra = createTestInfrastructure(existingSettings);

    const result = await handleGetSettings(infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual(existingSettings);
    }
  });

  it('returns SettingsNotFoundError when settings do not exist', async () => {
    const infra = createTestInfrastructure(null);

    const result = await handleGetSettings(infra);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toBeInstanceOf(SettingsNotFoundError);
    }
  });
});

describe('handleUpdateSettings', () => {
  it('updates settings', async () => {
    const newSettings: Settings = {
      enabledCategories: ['bottle', 'diaper', 'sleep'],
      defaults: {},
    };
    const infra = createTestInfrastructure(null);

    const result = await handleUpdateSettings({ settings: newSettings }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual(newSettings);
      
      // Verify the settings were actually updated
      const getAfterUpdate = await handleGetSettings(infra);
      expect(getAfterUpdate.ok).toBe(true);
      if (getAfterUpdate.ok) {
        expect(getAfterUpdate.value).toEqual(newSettings);
      }
    }
  });

  it('overwrites existing settings', async () => {
    const oldSettings: Settings = {
      enabledCategories: ['bottle'],
      defaults: {},
    };
    const newSettings: Settings = {
      enabledCategories: ['diaper', 'sleep'],
      defaults: {},
    };
    const infra = createTestInfrastructure(oldSettings);

    const result = await handleUpdateSettings({ settings: newSettings }, infra);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toEqual(newSettings);
    }
  });
});
