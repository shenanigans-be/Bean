import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import type { Db } from "../db.js";
import { createTestDb, type TestDb } from "../testing/db.js";
import { createApp } from "../app.js";
import { ENTRY_TYPES } from "../types.js";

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

const validEntry = {
  type: "bottle",
  occurredAt: "05/01/2026 - 09:30",
  createdBy: "Sam",
  data: { amountMl: 120 },
};

async function createEntry(overrides: Record<string, unknown> = {}, path = entriesPath) {
  const res = await request(app)
    .post(path)
    .send({ ...validEntry, ...overrides });
  expect(res.status).toBe(201);
  return res.body;
}

async function rowCount(): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM entries");
  return rows[0].n;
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
    expect(res.body.map((e: { occurredAt: string }) => e.occurredAt)).toEqual([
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
    expect(res.body.map((e: { id: number }) => e.id)).toEqual([second.id, first.id]);
  });

  it("returns entries in the API shape with data parsed", async () => {
    const created = await createEntry();

    const res = await request(app).get(entriesPath);
    expect(res.body).toEqual([created]);
    expect(res.body[0].data).toEqual({ amountMl: 120 });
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
      data: { amountMl: 120 },
    });
    expect(await rowCount()).toBe(1);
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

  it.each(ENTRY_TYPES)("accepts type %s", async (type) => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, type });
    expect(res.status).toBe(201);
    expect(res.body.type).toBe(type);
  });

  it("trims createdBy", async () => {
    const created = await createEntry({ createdBy: "  Sam  " });
    expect(created.createdBy).toBe("Sam");
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["whitespace only", "   "],
    ["not a string", 42],
  ])("stores createdBy as null when it is %s", async (_label, createdBy) => {
    const created = await createEntry({ createdBy });
    expect(created.createdBy).toBeNull();
  });

  it("accepts an empty data object", async () => {
    const created = await createEntry({ data: {} });
    expect(created.data).toEqual({});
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
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid or missing type" });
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
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/occurredAt/);
    expect(await rowCount()).toBe(0);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["a string", "120ml"],
    ["a number", 120],
  ])("rejects data that is %s", async (_label, data) => {
    const res = await request(app)
      .post(entriesPath)
      .send({ ...validEntry, data });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "data must be an object" });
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
  it("updates time, createdBy and data, and keeps type, id and createdAt", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({
        type: "diaper",
        occurredAt: "06/01/2026 - 10:15",
        createdBy: " Alex ",
        data: { amountMl: 90 },
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: created.id,
      childId,
      type: "bottle",
      occurredAt: "06/01/2026 - 10:15",
      createdBy: "Alex",
      createdAt: created.createdAt,
      data: { amountMl: 90 },
    });

    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([res.body]);
  });

  it("updates the sort key so the entry moves to its new place in the list", async () => {
    const early = await createEntry({ occurredAt: "05/01/2026 - 08:00" });
    const late = await createEntry({ occurredAt: "05/01/2026 - 20:00" });

    await request(app)
      .put(`${entriesPath}/${early.id}`)
      .send({ ...validEntry, occurredAt: "06/01/2026 - 07:00" })
      .expect(200);

    const list = await request(app).get(entriesPath);
    expect(list.body.map((e: { id: number }) => e.id)).toEqual([early.id, late.id]);
  });

  it("clears createdBy when it is blank", async () => {
    const created = await createEntry();
    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...validEntry, createdBy: "" });
    expect(res.body.createdBy).toBeNull();
  });

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).put(`${entriesPath}/${id}`).send(validEntry);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it("rejects an invalid occurredAt and leaves the entry unchanged", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...validEntry, occurredAt: "31/02/2026 - 09:30" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/occurredAt/);
    const list = await request(app).get(entriesPath);
    expect(list.body).toEqual([created]);
  });

  it("rejects non-object data and leaves the entry unchanged", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`${entriesPath}/${created.id}`)
      .send({ ...validEntry, data: null });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "data must be an object" });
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
    const theirs = await createEntry({ type: "diaper" }, otherPath);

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
      .send({ ...validEntry, occurredAt: "06/01/2026 - 10:00" });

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
      const res = await request(app).put(`${badPath}/${created.id}`).send(validEntry);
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
