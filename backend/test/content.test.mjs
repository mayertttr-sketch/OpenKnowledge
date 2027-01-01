import test from "node:test";
import assert from "node:assert/strict";
import { clean } from "../src/clean.ts";

test("keeps table content and headings", () => {
  const html =
    "<h2>Guide</h2><table><tbody><tr><td>42</td></tr></tbody></table>";
  assert.equal(clean(html), html);
});

test("drops active content and event handlers", () => {
  assert.equal(
    clean('<p onclick="alert(1)">ok</p><script>alert(1)</script>'),
    "<p>ok</p>",
  );
});

test("rejects executable URLs and isolates external links", () => {
  assert.doesNotMatch(clean('<a href="javascript:alert(1)">x</a>'), /href/);
  assert.match(
    clean('<a href="https://example.org">x</a>'),
    /rel="noopener noreferrer"/,
  );
});
