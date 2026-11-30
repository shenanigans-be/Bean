import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { ENTRY_TYPES, Entry, type EntryData, type EntryType } from "@beansprout/shared";
import type { Db } from "../db.js";
import { createTestDb, type TestDb } from "../testing/db.js";
import { createApp } from "../app.js";

let testDb: TestDb;
let db: Db;
let app: ReturnType<typeof createApp>;
let childId: number;
let entriesPath: string;

async function createChild(name: string): Promise<number> {
  const res = await request(app).post("/api/children").send({ name });
  expect(res.status).toBe(201);
  return res.body.id;
}

beforeEach(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  app = createApp(db);
  childId = await createChild("Robin");
  entriesPath = `/api/children/${childId}/entries`;
});

afterEach(async () => {
  vi.useRealTimers();
  await testDb.close();
});

/** A valid `data` object for every entry type. */
const VALID_DATA: { [T in EntryType]: EntryData<T> } = {
  diaper: { kind: "wet", notes: "" },
  bottle: { source: "formula", volume: 120, notes: "" },
  breast: { duration: 15, side: "left", notes: "" },
  solids: { contents: "banana", weight: null, notes: "" },
  pump: { side: "both", volume: 80, notes: "" },
  sleep: { duration: 90, notes: "" },
  meds: { name: "vitamin D", amount: "1 drop", notes: "" },
  misc: { notes: "first smile" },
};

const validEntry = {
  type: "bottle",
  occurredAt: "05/01/2026 - 09:30",
  createdBy: "Sam",
  data: VALID_DATA.bottle,
};

/** Every entry the API returns must match the shared Entry schema exactly. */
function expectEntry(value: unknown): Entry {
  return Entry.parse(value);
}

async function createEntry(overrides: Record<string, unknown> = {}, path = entriesPath) {
  const res = await request(app)
    .post(path)
    .send({ ...validEntry, ...overrides });
  expect(res.status).toBe(201);
  return expectEntry(res.body);
}

async function rowCount(): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM entries");
  return rows[0].n;
}

function expectInvalidBody(res: request.Response, path: string) {
  expect(res.status).toBe(400);
  expect(res.body.error).toBe("Invalid request body");
  expect(res.body.issues.map((i: { path: string }) => i.path)).toContain(path);
}

describe("GET /api/children/:childId/entries", () => {
  it("returns an empty list when nothing is logged", async () => {
    const res = await request(app).get(entriesPath);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns entries newest first, by when they happened (not when they were logged)", async () => {
    // Logged out of order, spanning a day, month and year boundary. Sorting on the
    // dd/mm/yyyy display string would get this wrong.
    await createEntry({ occurredAt: "01/02/2026 - 08:00" });
    await createEntry({ occurredAt: "31/12/2025 - 23:59" });
    await createEntry({ occurredAt: "05/01/2026 - 09:30" });
    await createEntry({ occurredAt: "05/01/2026 - 09:05" });

    const res = await request(app).get(entriesPath);
    expect(res.body.map((e: Entry) => e.occurredAt)).toEqual([
      "01/02/2026 - 08:00",
      "05/01/2026 - 09:30",
      "05/01/2026 - 09:05",
      "31/12/2025 - 23:59",
    ]);
  });

  it("puts the most recently logged entry first when times are equal", async () => {
    const first = await createEntry();
    const second = await createEntry();

    const res = await request(app).get(entriesPath);
    expect(res.body.map((e: Entry) => e.id)).toEqual([second.id, first.id]);
  });

  it("returns every entry in exactly the shared Entry shape", async () => {
    for (const type of ENTRY_TYPES) {
      await createEntry({ type, data: VALID_DATA[type] });
    }

    const res = await request(app).get(entriesPath);
    expect(res.body).toHaveLength(ENTRY_TYPES.length);
    for (const entry of res.body) expectEntry(entry);
  });
});

describe("POST /api/children/:childId/entries", () => {
  it("creates an entry and returns it with 201", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-05T09:31:00.000Z"));

    const res = await request(app).post(entriesPath).send(validEntry);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      childId,
      type: "bottle",
      occurredAt: "05/01/2026 - 09:30",
      createdBy: "Sam",
      createdAt: "2026-01-05T09:31:00.000Z",
      data: VALID_DATA.bottle,
    });
    expectEntry(res.body);
    expect(await rowCount()).toBe(1);
  });

  it("returns what a later GET returns", async () => {
    const created = await createEntry();
    const res = await request(app).get(entriesPath);
    expect(res.body).toEqual([created]);
  });

  it("stores the derived sort key alongside the display string", async () => {
    const created = await createEntry();
    const { rows } = await db.query(
      "SELECT occurred_at, occurred_at_sort FROM entries WHERE id = $1",
      [created.id]
    );
    expect(rows[0]).toEqual({
      occurred_at: "05/01/2026 - 09:30",
      occurred_at_sort: "2026-01-05 09:30",
    });
  });

  it.each(ENTRY_TYPES)("accepts type %s with its data", async (type) => {
    const created = await createEntry({ type, data: VALID_DATA[type] });
    expect(created.type).toBe(type);
    expect(created.data).toEqual(VALID_DATA[type]);
  });

  it("trims createdBy", async () => {
    const created = await createEntry({ createdBy: "  Sam  " });
    expect(created.createdBy).toBe("Sam");
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["empty", ""],
    ["whitespace only", "   "],
  ])("stores createdBy as null when it is %s", async (_label, createdBy) => {
    const created = await createEntry({ createdBy });
    expect(created.createdBy).toBeNull();
  });

  it("rejects createdBy that isn't a string", async () => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, createdBy: 42 });
    expectInvalidBody(res, "createdBy");
    expect(await rowCount()).toBe(0);
  });

  it.each([
    ["missing", undefined],
    ["unknown", "nap"],
    ["wrong case", "Bottle"],
    ["not a string", 1],
  ])("rejects a type that is %s", async (_label, type) => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, type });
    expectInvalidBody(res, "type");
    expect(await rowCount()).toBe(0);
  });

  it.each([
    ["missing", undefined],
    ["ISO format", "2026-01-05T09:30:00Z"],
    ["missing separators", "050120260930"],
    ["an impossible date", "31/02/2026 - 09:30"],
    ["an impossible time", "05/01/2026 - 24:00"],
    ["not a string", 1767605400000],
  ])("rejects occurredAt that is %s", async (_label, occurredAt) => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, occurredAt });
    expectInvalidBody(res, "occurredAt");
    expect(await rowCount()).toBe(0);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["a string", "120ml"],
    ["an array", [VALID_DATA.bottle]],
    ["empty", {}],
    ["another type's data", VALID_DATA.diaper],
    ["missing a field", { source: "formula", volume: 120 }],
    ["an unknown field", { ...VALID_DATA.bottle, colour: "white" }],
    ["an invalid enum value", { ...VALID_DATA.bottle, source: "juice" }],
    ["a negative amount", { ...VALID_DATA.bottle, volume: -5 }],
    ["an amount as a string", { ...VALID_DATA.bottle, volume: "120" }],
  ])("rejects data that is %s", async (_label, data) => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, data });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid request body");
    expect(
      res.body.issues.every((i: { path: string }) => i.path === "data" || i.path.startsWith("data."))
    ).toBe(true);
    expect(await rowCount()).toBe(0);
  });

  it("accepts null amounts", async () => {
    const created = await createEntry({ data: { ...VALID_DATA.bottle, volume: null } });
    expect(created.data).toEqual({ ...VALID_DATA.bottle, volume: null });
  });

  it("rejects unknown top-level fields", async () => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, childId: 999 });
    expect(res.status).toBe(400);
    expect(await rowCount()).toBe(0);
  });

  it("rejects a request without a JSON body", async () => {
    const res = await request(app).post(entriesPath);
    expect(res.status).toBe(400);
    expect(await rowCount()).toBe(0);
  });

  it("rejects malformed JSON", async () => {
    const res = await request(app)
      .post(entriesPath)
      .set("Content-Type", "application/json")
      .send('{"type": "bottle"');
    expect(res.status).toBe(400);
    expect(await rowCount()).toBe(0);
  });
});

describe("PUT /api/children/:childId/entries/:id", () => {
  const update = {
    occurredAt: "06/01/2026 - 10:15",
    createdBy: " Alex ",
    data: { ...VALID_DATA.bottle, volume: 90 },
  };

  it("updates time, createdBy and data, and keeps type, id and createdAt", async () => {
    const created = await createEntry();

    const res = await request(app).put(`${entriesPath}/${created.id}`).send(update);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: created.id,
      childId,
      type: "bottle",
      occurredAt: "06/01/2026 - 10:15",
      createdBy: "Alex",
      createdAt: created.createdAt,
      data: { ...VALID_DATA.bottle, volume: 90 },
    });
    expectEntry(res.body);

    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([res.body]);
  });

  it("checks data against the entry's existing type", async () => {
    const created = await createEntry({ type: "diaper", data: VALID_DATA.diaper });

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...update, data: VALID_DATA.bottle });

    expectInvalidBody(res, "data");
    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([created]);
  });

  it("doesn't let the type be changed", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...update, type: "diaper" });

    expect(res.status).toBe(400);
    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([created]);
  });

  it("updates the sort key so the entry moves to its new place in the list", async () => {
    const early = await createEntry({ occurredAt: "05/01/2026 - 08:00" });
    const late = await createEntry({ occurredAt: "05/01/2026 - 20:00" });

    await request(app)
      .put(`${entriesPath}/${early.id}`)
      .send({ ...update, occurredAt: "06/01/2026 - 07:00" })
      .expect(200);

    const list = await request(app).get(entriesPath);
    expect(list.body.map((e: Entry) => e.id)).toEqual([early.id, late.id]);
  });

  it("clears createdBy when it is blank", async () => {
    const created = await createEntry();
    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...update, createdBy: "" });
    expect(res.body.createdBy).toBeNull();
  });

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).put(`${entriesPath}/${id}`).send(update);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it("rejects an invalid occurredAt and leaves the entry unchanged", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...update, occurredAt: "31/02/2026 - 09:30" });

    expectInvalidBody(res, "occurredAt");
    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([created]);
  });

  it("rejects invalid data and leaves the entry unchanged", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...update, data: null });

    expectInvalidBody(res, "data");
    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([created]);
  });

  it("returns 404 before validating the body", async () => {
    const res = await request(app).put(`${entriesPath}/999`).send({});
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/children/:childId/entries/:id", () => {
  it("deletes the entry and returns 204", async () => {
    const keep = await createEntry();
    const remove = await createEntry();

    const res = await request(app).delete(`${entriesPath}/${remove.id}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([keep]);
  });

  it("returns 404 when deleting the same entry twice", async () => {
    const created = await createEntry();
    await request(app).delete(`${entriesPath}/${created.id}`).expect(204);

    const res = await request(app).delete(`${entriesPath}/${created.id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).delete(`${entriesPath}/${id}`);
    expect(res.status).toBe(404);
  });
});

describe("entries are scoped to their child", () => {
  it("only lists the requested child's entries", async () => {
    const otherChildId = await createChild("Kai");
    const otherPath = `/api/children/${otherChildId}/entries`;
    const mine = await createEntry();
    const theirs = await createEntry({ type: "diaper", data: VALID_DATA.diaper }, otherPath);

    const res = await request(app).get(entriesPath);
    expect(res.body).toEqual([mine]);

    const other = await request(app).get(otherPath);
    expect(other.body).toEqual([theirs]);
    expect(theirs.childId).toBe(otherChildId);
  });

  it("can't edit another child's entry through this child's path", async () => {
    const otherChildId = await createChild("Kai");
    const otherPath = `/api/children/${otherChildId}/entries`;
    const theirs = await createEntry({}, otherPath);

    const res = await request(app)
      .put(`${entriesPath}/${theirs.id}`)
      .send({ occurredAt: "06/01/2026 - 10:00", data: VALID_DATA.bottle });

    expect(res.status).toBe(404);
    const other = await request(app).get(otherPath);
    expect(other.body).toEqual([theirs]);
  });

  it("can't delete another child's entry through this child's path", async () => {
    const otherChildId = await createChild("Kai");
    const otherPath = `/api/children/${otherChildId}/entries`;
    const theirs = await createEntry({}, otherPath);

    const res = await request(app).delete(`${entriesPath}/${theirs.id}`);

    expect(res.status).toBe(404);
    const other = await request(app).get(otherPath);
    expect(other.body).toEqual([theirs]);
  });

  describe.each([
    ["an unknown child", "999"],
    ["a non-numeric child id", "abc"],
  ])("for %s", (_label, badChildId) => {
    const badPath = `/api/children/${badChildId}/entries`;

    it("GET returns 404", async () => {
      const res = await request(app).get(badPath);
      expect(res.status).toBe(404);
      expect(res.body).toEqual({ error: "Not found" });
    });

    it("POST returns 404 and stores nothing", async () => {
      const res = await request(app).post(badPath).send(validEntry);
      expect(res.status).toBe(404);
      expect(await rowCount()).toBe(0);
    });

    it("PUT returns 404", async () => {
      const created = await createEntry();
      const res = await request(app)
        .put(`${badPath}/${created.id}`)
        .send({ occurredAt: "06/01/2026 - 10:00", data: VALID_DATA.bottle });
      expect(res.status).toBe(404);
    });

    it("DELETE returns 404 and deletes nothing", async () => {
      const created = await createEntry();
      const res = await request(app).delete(`${badPath}/${created.id}`);
      expect(res.status).toBe(404);
      expect(await rowCount()).toBe(1);
    });
  });
});
