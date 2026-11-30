import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { openDb, type Db } from "../db.js";
import { createApp } from "../app.js";
import { ENTRY_TYPES } from "../types.js";

let db: Db;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  db = openDb(":memory:");
  app = createApp(db);
});

afterEach(() => {
  db.close();
  vi.useRealTimers();
});

const validEntry = {
  type: "bottle",
  occurredAt: "05/01/2026 - 09:30",
  createdBy: "Sam",
  data: { amountMl: 120 },
};

async function createEntry(overrides: Record<string, unknown> = {}) {
  const res = await request(app)
    .post("/api/entries")
    .send({ ...validEntry, ...overrides });
  expect(res.status).toBe(201);
  return res.body;
}

function rowCount(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM entries").get() as { n: number }).n;
}

describe("GET /api/entries", () => {
  it("returns an empty list when nothing is logged", async () => {
    const res = await request(app).get("/api/entries");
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

    const res = await request(app).get("/api/entries");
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

    const res = await request(app).get("/api/entries");
    expect(res.body.map((e: { id: number }) => e.id)).toEqual([second.id, first.id]);
  });

  it("returns entries in the API shape with data parsed", async () => {
    const created = await createEntry();

    const res = await request(app).get("/api/entries");
    expect(res.body).toEqual([created]);
    expect(res.body[0].data).toEqual({ amountMl: 120 });
  });
});

describe("POST /api/entries", () => {
  it("creates an entry and returns it with 201", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-05T09:31:00.000Z"));

    const res = await request(app).post("/api/entries").send(validEntry);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      type: "bottle",
      occurredAt: "05/01/2026 - 09:30",
      createdBy: "Sam",
      createdAt: "2026-01-05T09:31:00.000Z",
      data: { amountMl: 120 },
    });
    expect(rowCount()).toBe(1);
  });

  it("stores the derived sort key alongside the display string", async () => {
    const created = await createEntry();
    const row = db
      .prepare("SELECT occurred_at, occurred_at_sort FROM entries WHERE id = ?")
      .get(created.id);
    expect(row).toEqual({
      occurred_at: "05/01/2026 - 09:30",
      occurred_at_sort: "2026-01-05 09:30",
    });
  });

  it.each(ENTRY_TYPES)("accepts type %s", async (type) => {
    const res = await request(app)
      .post("/api/entries")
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
      .post("/api/entries")
      .send({ ...validEntry, type });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "Invalid or missing type" });
    expect(rowCount()).toBe(0);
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
      .post("/api/entries")
      .send({ ...validEntry, occurredAt });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/occurredAt/);
    expect(rowCount()).toBe(0);
  });

  it.each([
    ["missing", undefined],
    ["null", null],
    ["a string", "120ml"],
    ["a number", 120],
  ])("rejects data that is %s", async (_label, data) => {
    const res = await request(app)
      .post("/api/entries")
      .send({ ...validEntry, data });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "data must be an object" });
    expect(rowCount()).toBe(0);
  });

  it("rejects a request without a JSON body", async () => {
    const res = await request(app).post("/api/entries");
    expect(res.status).toBe(400);
    expect(rowCount()).toBe(0);
  });

  it("rejects malformed JSON", async () => {
    const res = await request(app)
      .post("/api/entries")
      .set("Content-Type", "application/json")
      .send('{"type": "bottle"');
    expect(res.status).toBe(400);
    expect(rowCount()).toBe(0);
  });
});

describe("PUT /api/entries/:id", () => {
  it("updates time, createdBy and data, and keeps type, id and createdAt", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`/api/entries/${created.id}`)
      .send({
        type: "diaper",
        occurredAt: "06/01/2026 - 10:15",
        createdBy: " Alex ",
        data: { amountMl: 90 },
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: created.id,
      type: "bottle",
      occurredAt: "06/01/2026 - 10:15",
      createdBy: "Alex",
      createdAt: created.createdAt,
      data: { amountMl: 90 },
    });

    const list = await request(app).get("/api/entries");
    expect(list.body).toEqual([res.body]);
  });

  it("updates the sort key so the entry moves to its new place in the list", async () => {
    const early = await createEntry({ occurredAt: "05/01/2026 - 08:00" });
    const late = await createEntry({ occurredAt: "05/01/2026 - 20:00" });

    await request(app)
      .put(`/api/entries/${early.id}`)
      .send({ ...validEntry, occurredAt: "06/01/2026 - 07:00" })
      .expect(200);

    const list = await request(app).get("/api/entries");
    expect(list.body.map((e: { id: number }) => e.id)).toEqual([early.id, late.id]);
  });

  it("clears createdBy when it is blank", async () => {
    const created = await createEntry();
    const res = await request(app)
      .put(`/api/entries/${created.id}`)
      .send({ ...validEntry, createdBy: "" });
    expect(res.body.createdBy).toBeNull();
  });

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).put(`/api/entries/${id}`).send(validEntry);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it("rejects an invalid occurredAt and leaves the entry unchanged", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`/api/entries/${created.id}`)
      .send({ ...validEntry, occurredAt: "31/02/2026 - 09:30" });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/occurredAt/);
    const list = await request(app).get("/api/entries");
    expect(list.body).toEqual([created]);
  });

  it("rejects non-object data and leaves the entry unchanged", async () => {
    const created = await createEntry();

    const res = await request(app)
      .put(`/api/entries/${created.id}`)
      .send({ ...validEntry, data: null });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "data must be an object" });
    const list = await request(app).get("/api/entries");
    expect(list.body).toEqual([created]);
  });

  it("returns 404 before validating the body", async () => {
    const res = await request(app).put("/api/entries/999").send({});
    expect(res.status).toBe(404);
  });
});

describe("DELETE /api/entries/:id", () => {
  it("deletes the entry and returns 204", async () => {
    const keep = await createEntry();
    const remove = await createEntry();

    const res = await request(app).delete(`/api/entries/${remove.id}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe("");
    const list = await request(app).get("/api/entries");
    expect(list.body).toEqual([keep]);
  });

  it("returns 404 when deleting the same entry twice", async () => {
    const created = await createEntry();
    await request(app).delete(`/api/entries/${created.id}`).expect(204);

    const res = await request(app).delete(`/api/entries/${created.id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).delete(`/api/entries/${id}`);
    expect(res.status).toBe(404);
  });
});
