import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { Child } from "@beansprout/shared";
import type { Db } from "../db.js";
import { createTestDb, type TestDb } from "../testing/db.js";
import { createApp } from "../app.js";

let testDb: TestDb;
let db: Db;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  testDb = await createTestDb();
  db = testDb.db;
  app = createApp(db);
});

afterEach(async () => {
  vi.useRealTimers();
  await testDb.close();
});

async function createChild(name: string) {
  const res = await request(app).post("/api/children").send({ name });
  expect(res.status).toBe(201);
  return Child.parse(res.body);
}

async function childCount(): Promise<number> {
  const { rows } = await db.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM children");
  return rows[0].n;
}

const invalidNames: [string, unknown][] = [
  ["missing", undefined],
  ["empty", ""],
  ["whitespace only", "   "],
  ["not a string", 42],
  ["null", null],
  ["longer than 100 characters", "a".repeat(101)],
];

describe("GET /api/children", () => {
  it("returns an empty list when there are no children", async () => {
    const res = await request(app).get("/api/children");
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("returns all children in the order they were added", async () => {
    const first = await createChild("Robin");
    const second = await createChild("Kai");

    const res = await request(app).get("/api/children");
    expect(res.body).toEqual([first, second]);
  });
});

describe("POST /api/children", () => {
  it("creates a child and returns it with 201", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-05T09:31:00.000Z"));

    const res = await request(app).post("/api/children").send({ name: "Robin" });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      name: "Robin",
      createdAt: "2026-01-05T09:31:00.000Z",
    });
    expect(await childCount()).toBe(1);
  });

  it("trims the name", async () => {
    const child = await createChild("  Robin  ");
    expect(child.name).toBe("Robin");
  });

  it("accepts a name of exactly 100 characters", async () => {
    const child = await createChild("a".repeat(100));
    expect(child.name).toHaveLength(100);
  });

  it("allows two children with the same name", async () => {
    const first = await createChild("Robin");
    const second = await createChild("Robin");
    expect(second.id).not.toBe(first.id);
  });

  it.each(invalidNames)("rejects a name that is %s", async (_label, name) => {
    const res = await request(app).post("/api/children").send({ name });
    expect(res.status).toBe(400);
    expect(res.body.issues.map((i: { path: string }) => i.path)).toEqual(["name"]);
    expect(await childCount()).toBe(0);
  });

  it("rejects unknown fields", async () => {
    const res = await request(app).post("/api/children").send({ name: "Robin", id: 5 });
    expect(res.status).toBe(400);
    expect(await childCount()).toBe(0);
  });

  it("rejects a request without a JSON body", async () => {
    const res = await request(app).post("/api/children");
    expect(res.status).toBe(400);
    expect(await childCount()).toBe(0);
  });
});

describe("GET /api/children/:childId", () => {
  it("returns the child", async () => {
    const child = await createChild("Robin");

    const res = await request(app).get(`/api/children/${child.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(child);
  });

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).get(`/api/children/${id}`);
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: "Not found" });
  });
});

describe("PUT /api/children/:childId", () => {
  it("renames the child and keeps id and createdAt", async () => {
    const child = await createChild("Robin");

    const res = await request(app)
      .put(`/api/children/${child.id}`)
      .send({ name: " Robbie " });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ...child, name: "Robbie" });
    const get = await request(app).get(`/api/children/${child.id}`);
    expect(get.body).toEqual({ ...child, name: "Robbie" });
  });

  it("only renames that child", async () => {
    const robin = await createChild("Robin");
    const kai = await createChild("Kai");

    await request(app).put(`/api/children/${robin.id}`).send({ name: "Robbie" }).expect(200);

    const res = await request(app).get(`/api/children/${kai.id}`);
    expect(res.body).toEqual(kai);
  });

  it.each(invalidNames)(
    "rejects a name that is %s and keeps the old name",
    async (_label, name) => {
      const child = await createChild("Robin");

      const res = await request(app).put(`/api/children/${child.id}`).send({ name });

      expect(res.status).toBe(400);
      expect(res.body.issues.map((i: { path: string }) => i.path)).toEqual(["name"]);
      const get = await request(app).get(`/api/children/${child.id}`);
      expect(get.body).toEqual(child);
    }
  );

  it.each([
    ["an unknown id", "999"],
    ["a non-numeric id", "abc"],
  ])("returns 404 for %s", async (_label, id) => {
    const res = await request(app).put(`/api/children/${id}`).send({ name: "Robin" });
    expect(res.status).toBe(404);
  });
});
