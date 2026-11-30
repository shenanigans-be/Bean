import { z } from "zod";
import { ENTRY_DATA, EntryType } from "./entries.js";

/** Pre-filled form values per entry type; any field may be left out. */
export const Defaults = z.strictObject({
  diaper: ENTRY_DATA.diaper.partial().optional(),
  bottle: ENTRY_DATA.bottle.partial().optional(),
  breast: ENTRY_DATA.breast.partial().optional(),
  solids: ENTRY_DATA.solids.partial().optional(),
  pump: ENTRY_DATA.pump.partial().optional(),
  sleep: ENTRY_DATA.sleep.partial().optional(),
  meds: ENTRY_DATA.meds.partial().optional(),
  misc: ENTRY_DATA.misc.partial().optional(),
});
export type Defaults = z.infer<typeof Defaults>;

/** Which categories are shown. A missing type counts as enabled. */
export const EnabledCategories = z.partialRecord(EntryType, z.boolean());
export type EnabledCategories = z.infer<typeof EnabledCategories>;

/** Settings, exactly as stored and as sent over the API (and the PUT body). */
export const Settings = z.strictObject({
  defaults: Defaults,
  enabledCategories: EnabledCategories,
});
export type Settings = z.infer<typeof Settings>;

export function isCategoryEnabled(enabled: EnabledCategories, type: EntryType): boolean {
  return enabled[type] !== false;
}
