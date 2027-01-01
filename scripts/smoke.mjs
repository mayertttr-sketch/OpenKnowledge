import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
const origin = process.env.APP_ORIGIN || "http://localhost:8080";
assert.ok(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
let cookie = "";
async function request(path, data, status = 200) {
  const response = await fetch(origin + "/api" + path, {
    method: data ? "POST" : "GET",
    redirect: "error",
    headers: { origin, cookie, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  assert.equal(response.status, status, path);
  if (response.headers.has("set-cookie"))
    cookie = response.headers.get("set-cookie").split(";")[0];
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
