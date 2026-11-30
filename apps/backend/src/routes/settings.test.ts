import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { createTestDb, type TestDb } from "../testing/db.js";
import { createApp } from "../app.js";

let testDb: TestDb;
let app: ReturnType<typeof createApp>;

beforeEach(async () => {
  testDb = await createTestDb();
  app = createApp(testDb.db);
});

afterEach(async () => {
  await testDb.close();
});

const someSettings = {
  defaults: { bottle: { amountMl: 120 } },
  enabledCategories: { pump: false, meds: false },
};

describe("GET /api/settings", () => {
  it("returns the initial empty settings on a fresh database", async () => {
    const res = await request(app).get("/api/settings");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ defaults: {}, enabledCategories: {} });
  });

  it("returns what was last saved", async () => {
    await request(app).put("/api/settings").send(someSettings).expect(200);

    const res = await request(app).get("/api/settings");
    expect(res.body).toEqual(someSettings);
  });
});

describe("PUT /api/settings", () => {
  it("saves the settings and echoes them back", async () => {
    const res = await request(app).put("/api/settings").send(someSettings);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(someSettings);
  });

  it("replaces the stored settings instead of merging", async () => {
    await request(app).put("/api/settings").send(someSettings).expect(200);
    await request(app)
      .put("/api/settings")
      .send({ enabledCategories: { pump: true } })
      .expect(200);

    const res = await request(app).get("/api/settings");
    expect(res.body).toEqual({ enabledCategories: { pump: true } });
  });

  it("stores the body as-is, without validating its shape", async () => {
    // The frontend owns the settings shape (see docs/TECHNICAL.md).
    const res = await request(app).put("/api/settings").send({ anything: [1, "two"] });
    expect(res.status).toBe(200);

    const get = await request(app).get("/api/settings");
    expect(get.body).toEqual({ anything: [1, "two"] });
  });

  it("rejects a JSON body that isn't an object or array", async () => {
    const res = await request(app)
      .put("/api/settings")
      .set("Content-Type", "application/json")
      .send('"just a string"');
    expect(res.status).toBe(400);

    const get = await request(app).get("/api/settings");
    expect(get.body).toEqual({ defaults: {}, enabledCategories: {} });
  });

  it("rejects malformed JSON and keeps the stored settings", async () => {
    await request(app).put("/api/settings").send(someSettings).expect(200);

    const res = await request(app)
      .put("/api/settings")
      .set("Content-Type", "application/json")
      .send('{"defaults": ');
    expect(res.status).toBe(400);

    const get = await request(app).get("/api/settings");
    expect(get.body).toEqual(someSettings);
  });
});
