import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { Settings } from "@beansprout/shared";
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
  defaults: { bottle: { volume: 120, source: "formula" as const } },
  enabledCategories: { pump: false, meds: false },
};

describe("GET /api/settings", () => {
  it("returns the initial empty settings on a fresh database", async () => {
    const res = await request(app).get("/api/settings");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ defaults: {}, enabledCategories: {} });
    Settings.parse(res.body);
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
    const replacement = { defaults: {}, enabledCategories: { pump: true } };
    await request(app).put("/api/settings").send(replacement).expect(200);

    const res = await request(app).get("/api/settings");
    expect(res.body).toEqual(replacement);
  });

  it.each([
    ["without a JSON body", undefined],
    ["an empty object", {}],
    ["an array", [someSettings]],
    ["missing enabledCategories", { defaults: {} }],
    ["an unknown category", { defaults: {}, enabledCategories: { nap: true } }],
    ["a non-boolean toggle", { defaults: {}, enabledCategories: { pump: "no" } }],
    ["defaults for an unknown category", { defaults: { nap: {} }, enabledCategories: {} }],
    [
      "a default of the wrong type",
      { defaults: { bottle: { volume: "lots" } }, enabledCategories: {} },
    ],
    [
      "an unknown default field",
      { defaults: { bottle: { colour: "white" } }, enabledCategories: {} },
    ],
    ["an unknown top-level field", { ...someSettings, theme: "dark" }],
  ])("rejects a body that is %s and keeps the stored settings", async (_label, body) => {
    await request(app).put("/api/settings").send(someSettings).expect(200);

    const req = request(app).put("/api/settings");
    const res = body === undefined ? await req : await req.send(body);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Invalid request body");

    const get = await request(app).get("/api/settings");
    expect(get.body).toEqual(someSettings);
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
