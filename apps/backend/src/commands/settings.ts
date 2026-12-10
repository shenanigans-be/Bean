import type { Settings } from '@beansprout/shared';
import type { Infrastructure } from '../infra/types';
import { DomainError } from '../errors/domain.js';

/**
 * Settings domain errors
 */
export class SettingsNotFoundError extends DomainError {
  constructor() {
    super('settings_not_found', 'Settings not found');
  }
}

/**
 * Command: Get settings
 */
export async function handleGetSettings(
  infra: Infrastructure
): Promise<{ ok: true; value: Settings } | { ok: false; error: SettingsNotFoundError }> {
  const settings = await infra.settings.get();
  
  if (!settings) {
    return { ok: false, error: new SettingsNotFoundError() };
  }
  
  return { ok: true, value: settings };
}

/**
 * Command: Update settings
 */
export interface UpdateSettingsCommand {
  settings: Settings;
}

export async function handleUpdateSettings(
  cmd: UpdateSettingsCommand,
  infra: Infrastructure
): Promise<{ ok: true; value: Settings }> {
  const settings = await infra.settings.update(cmd.settings);
  return { ok: true, value: settings };
}
