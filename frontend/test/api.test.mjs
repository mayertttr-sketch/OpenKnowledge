import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/api.ts";

test("requests use the same site API and include the session", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "/api/me");
    assert.equal(opts.credentials, "include");
    return Response.json({ user: "demo" });
  });
  assert.deepEqual(await api("/me"), { user: "demo" });
});

test("logout accepts an empty response", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 204 }),
  );
  assert.equal(await api("/auth/logout", { method: "POST" }), undefined);
});

test("reports server validation messages", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "Invalid title" }, { status: 400 }),
  );
  await assert.rejects(api("/pages"), /Invalid title/);
});
