import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const origin = process.env.APP_ORIGIN || "http://localhost:8080";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
let cookie = "";
async function request(path, data, status = 200, method) {
  const response = await fetch(origin + "/api" + path, {
    method: method || (data ? "POST" : "GET"),
    redirect: "error",
    headers: { origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  assert.equal(response.status, status, path);
  if (response.headers.has("set-cookie"))
    cookie = response.headers.get("set-cookie").split(";")[0];
  if (status === 204 || status === 403) return;
  return response.json();
}
await request("/me", undefined, 401);
await request("/auth/login", {
  email: process.env.ADMIN_EMAIL,
  password: process.env.ADMIN_PASSWORD,
});
const space = await request(
  "/spaces",
  { name: "Test space", key: randomBytes(5).toString("hex").toUpperCase() },
  201,
);
const page = await request(
  "/spaces/" + space.id + "/pages",
  { title: "Example" },
  201,
);
assert.equal((await request("/pages/" + page.id)).title, "Example");
console.log(
  "Passed: anonymous access denied, login, space creation, page creation and retrieval",
);
const url = "/pages/" + page.id;
const edit = {
  title: "Updated",
  contentHtml: "<p>Document</p>",
  status: "current",
  baseUpdatedAt: page.updated_at,
};
const saved = await request(url, edit, 200, "PUT");
await request(url, edit, 409, "PUT");
assert.equal((await request(url + "/versions")).length, 1);
const members = "/spaces/" + space.id + "/members";
const email = randomBytes(8).toString("hex") + "@example.org";
const password = randomBytes(18).toString("hex");
const owner = cookie;
await request(
  members,
  { email, password, name: "Test reader", role: "viewer" },
  204,
  "PUT",
);
cookie = "";
await request("/auth/login", { email, password });
const reader = cookie;
assert.equal((await request(url)).title, "Updated");
await request(url, { ...edit, baseUpdatedAt: saved.updated_at }, 403, "PUT");
await request(members, undefined, 403);
cookie = owner;
await request(members, { email, role: "editor" }, 204, "PUT");
cookie = reader;
await request(
  url,
  { ...edit, title: "Editor update", baseUpdatedAt: saved.updated_at },
  200,
  "PUT",
);
cookie = owner;
await request(members, { email, role: "remove" }, 204, "PUT");
cookie = reader;
await request(url, undefined, 403);
console.log(
  "Passed: revision history, stale write, viewer, editor and revoked access",
);
const next = randomBytes(18).toString("hex");
await request("/auth/password", { current: password, password: next }, 204);
await request("/me");
cookie = reader;
await request("/me", undefined, 401);
cookie = "";
await request("/auth/login", { email, password: next });
console.log("Passed: password rotation and old session invalidation");
