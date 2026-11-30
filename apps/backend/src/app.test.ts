import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createTestDb, type TestDb } from "./testing/db.js";
import { createApp } from "./app.js";

let testDb: TestDb;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  testDb = await createTestDb();
  app = createApp(testDb.db);
});

afterEach(async () => {
  await testDb.close();
});

describe("GET /api/health", () => {
  it("returns ok", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe("app", () => {
  it("allows cross-origin requests", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", "http://example.test");
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });

  it("returns 404 for unknown API routes", async () => {
    const res = await request(app).get("/api/nope");
    expect(res.status).toBe(404);
  });
});
