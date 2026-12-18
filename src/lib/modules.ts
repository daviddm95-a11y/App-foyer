import type { ModuleSettings } from './types';
import { useRecord, type Store } from './store';
import { DEFAULT_ENABLED, MODULES, SETTINGS_ID } from '../modules/registry';

export function useEnabledModules(): string[] {
  const r = useRecord<ModuleSettings>(SETTINGS_ID);
  const list = r?.data.enabled ?? DEFAULT_ENABLED;
  return list.filter((id) => MODULES.some((m) => m.id === id));
}

export function setEnabledModules(s: Store, enabled: string[]) {
  if (s.get(SETTINGS_ID)) s.update<ModuleSettings>(SETTINGS_ID, { enabled });
  else s.add<ModuleSettings>('settings', { enabled }, SETTINGS_ID);
}
