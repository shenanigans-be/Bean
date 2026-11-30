import { z } from "zod";
import { Id, Timestamp } from "./children.js";
import { OccurredAt } from "./occurredAt.js";

export const ENTRY_TYPES = [
  "diaper",
  "bottle",
  "breast",
  "solids",
  "pump",
  "sleep",
  "meds",
  "misc",
] as const;
export const EntryType = z.enum(ENTRY_TYPES);
export type EntryType = z.infer<typeof EntryType>;

export const DiaperKind = z.enum(["wet", "dirty", "both"]);
export type DiaperKind = z.infer<typeof DiaperKind>;
export const Side = z.enum(["left", "right", "both"]);
export type Side = z.infer<typeof Side>;
export const BottleSource = z.enum(["formula", "pumped"]);
export type BottleSource = z.infer<typeof BottleSource>;

/** An optional non-negative amount (ml, minutes, grams). */
const Amount = z.number().nonnegative().nullable();

export const DiaperData = z.strictObject({ kind: DiaperKind, notes: z.string() });
export const BottleData = z.strictObject({
  source: BottleSource,
  volume: Amount,
  notes: z.string(),
});
export const BreastData = z.strictObject({ duration: Amount, side: Side, notes: z.string() });
export const PumpData = z.strictObject({ side: Side, volume: Amount, notes: z.string() });
export const SolidsData = z.strictObject({
  contents: z.string(),
  weight: Amount,
  notes: z.string(),
});
export const SleepData = z.strictObject({ duration: Amount, notes: z.string() });
export const MedsData = z.strictObject({
  name: z.string(),
  amount: z.string(),
  notes: z.string(),
});
export const MiscData = z.strictObject({ notes: z.string() });

export type DiaperData = z.infer<typeof DiaperData>;
export type BottleData = z.infer<typeof BottleData>;
export type BreastData = z.infer<typeof BreastData>;
export type PumpData = z.infer<typeof PumpData>;
export type SolidsData = z.infer<typeof SolidsData>;
export type SleepData = z.infer<typeof SleepData>;
export type MedsData = z.infer<typeof MedsData>;
export type MiscData = z.infer<typeof MiscData>;

/** The `data` schema for each entry type. */
export const ENTRY_DATA = {
  diaper: DiaperData,
  bottle: BottleData,
  breast: BreastData,
  solids: SolidsData,
  pump: PumpData,
  sleep: SleepData,
  meds: MedsData,
  misc: MiscData,
} as const satisfies Record<EntryType, z.ZodType>;

export type EntryData<T extends EntryType = EntryType> = z.infer<(typeof ENTRY_DATA)[T]>;

/** Who logged it: free text for now (until caregiver accounts), null if unknown. */
export const CreatedBy = z.string().min(1).nullable();

function entryOfType<T extends EntryType>(type: T) {
  return z.strictObject({
    id: Id,
    childId: Id,
    type: z.literal(type),
    occurredAt: OccurredAt,
    createdBy: CreatedBy,
    createdAt: Timestamp,
    data: ENTRY_DATA[type],
  });
}

/**
 * An entry, exactly as stored and as sent over the API. A discriminated union on
 * `type`, so `data` always has the shape for that type.
 */
export const Entry = z.discriminatedUnion("type", [
  entryOfType("diaper"),
  entryOfType("bottle"),
  entryOfType("breast"),
  entryOfType("solids"),
  entryOfType("pump"),
  entryOfType("sleep"),
  entryOfType("meds"),
  entryOfType("misc"),
]);
export type Entry = z.infer<typeof Entry>;

/** createdBy in a request: blank or missing means unknown (null); otherwise trimmed. */
const CreatedByInput = z
  .string()
  .nullish()
  .transform((value) => (value?.trim() ? value.trim() : null));

function newEntryOfType<T extends EntryType>(type: T) {
  return z.strictObject({
    type: z.literal(type),
    occurredAt: OccurredAt,
    createdBy: CreatedByInput,
    data: ENTRY_DATA[type],
  });
}

/** Request body to log a new entry. */
export const NewEntry = z.discriminatedUnion("type", [
  newEntryOfType("diaper"),
  newEntryOfType("bottle"),
  newEntryOfType("breast"),
  newEntryOfType("solids"),
  newEntryOfType("pump"),
  newEntryOfType("sleep"),
  newEntryOfType("meds"),
  newEntryOfType("misc"),
]);
/** What a client sends. */
export type NewEntryInput = z.input<typeof NewEntry>;
/** What the backend gets after validation (createdBy normalised). */
export type NewEntry = z.output<typeof NewEntry>;

/**
 * Request body to edit an entry. An entry's type can't change, so `data` is checked
 * against the existing entry's type: use `entryUpdate(type)`.
 */
export function entryUpdate<T extends EntryType>(type: T) {
  return z.strictObject({
    occurredAt: OccurredAt,
    createdBy: CreatedByInput,
    data: ENTRY_DATA[type],
  });
}
export type EntryUpdateInput<T extends EntryType = EntryType> = z.input<
  ReturnType<typeof entryUpdate<T>>
>;
export type EntryUpdate<T extends EntryType = EntryType> = z.output<
  ReturnType<typeof entryUpdate<T>>
>;
