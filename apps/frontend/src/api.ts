import type { AppSettings, Child, Entry, NewEntry } from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `Request failed: ${res.status}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

// Temporary until the Expo app has a child switcher and the new onboarding creates
// the child: this UI always works on the first child, creating one if none exist.
let currentChildId: Promise<number> | null = null;

function entriesPath(): Promise<string> {
  currentChildId ??= (async () => {
    const children = await request<Child[]>("/children");
    if (children.length > 0) return children[0].id;
    const created = await request<Child>("/children", {
      method: "POST",
      body: JSON.stringify({ name: "Baby" }),
    });
    return created.id;
  })().catch((err) => {
    currentChildId = null;
    throw err;
  });
  return currentChildId.then((id) => `/children/${id}/entries`);
}

export const api = {
  getEntries: async () => request<Entry[]>(await entriesPath()),
  createEntry: async (entry: NewEntry) =>
    request<Entry>(await entriesPath(), {
      method: "POST",
      body: JSON.stringify(entry),
    }),
  updateEntry: async (id: number, entry: Omit<NewEntry, "type">) =>
    request<Entry>(`${await entriesPath()}/${id}`, {
      method: "PUT",
      body: JSON.stringify(entry),
    }),
  deleteEntry: async (id: number) =>
    request<void>(`${await entriesPath()}/${id}`, { method: "DELETE" }),
  getSettings: () => request<AppSettings>("/settings"),
  updateSettings: (settings: AppSettings) =>
    request<AppSettings>("/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    }),
};
