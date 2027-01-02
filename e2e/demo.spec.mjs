import { test, expect } from "@playwright/test";
import { ZipWriter, Uint8ArrayWriter, TextReader } from "@zip.js/zip.js";
test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Team handbook",
  );
});
test("handbook, board and mobile navigation", async ({ page }) => {
  await expect(page.locator(".tiptap")).toContainText("Your first week");
  await page.screenshot({ path: "previews/handbook.png" });
  await page.getByText("Board", { exact: true }).click();
  await expect(page.locator(".columns article")).toHaveCount(8);
  await page.screenshot({ path: "previews/board.png" });
  await page.getByLabel("Research notes").selectOption("review");
  await expect(page.locator(".columns section").nth(1)).toContainText(
    "Research notes",
  );
  await page
    .getByRole("button", { name: "Team handbook", exact: true })
    .last()
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Menu", { exact: true }).click();
  await page.getByText("Русский").click();
  await page.getByText("Доска", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Доска" })).toBeVisible();
});
test("edits survive navigation and history restore", async ({ page }) => {
  await page.locator(".tiptap").press("End");
  await page.keyboard.type(" Example edit");
  await page.getByText("Launch checklist", { exact: true }).click();
  await expect(page.locator(".title")).toHaveValue("Launch checklist");
  await page.getByText("Team handbook", { exact: true }).first().click();
  await expect(page.locator(".tiptap")).toContainText("Example edit");
  await page.getByLabel("Version history").click();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Restore", { exact: true }).click();
  await expect(page.locator(".tiptap")).not.toContainText("Example edit");
  await page.reload();
  await expect(page.locator(".tiptap")).toContainText("Your first week");
});
test("Confluence ZIP to Markdown", async ({ page }) => {
  const w = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await w.add(
    "child.html",
    new TextReader(
      '<div id="breadcrumbs"><a href="root.html">Root</a></div><h1>Child</h1><div id="main-content"><h2>Section</h2><p>Hello <strong>reader</strong></p><script>window.bad=true</script><img src="https://invalid.example/test"><table><tr><th>Topic</th></tr><tr><td>Roadmap</td></tr></table></div>',
    ),
  );
  await w.add(
    "root.html",
    new TextReader("<h1>Imported root</h1><p>Parent</p>"),
  );
  await page.getByText("Import from Confluence").click();
  page.once("dialog", (d) => d.accept());
  await page
    .locator("dialog input")
    .setInputFiles({
      name: "pages.zip",
      mimeType: "application/zip",
      buffer: Buffer.from(await w.close()),
    });
  await expect(page.locator(".title")).toHaveValue("Imported root");
  await page.getByText("Child", { exact: true }).click();
  await expect(page.locator(".tiptap")).toContainText("Hello reader");
  await expect(page.locator(".tiptap img,.tiptap script")).toHaveCount(0);
  const next = page.waitForEvent("download");
  await page.getByLabel("Export Markdown").click();
  const file = await next;
  expect(file.suggestedFilename()).toBe("Child.md");
  const md = await (
    await import("node:fs/promises")
  ).readFile(await file.path(), "utf8");
  expect(md).toContain("**reader**");
  expect(md).toContain("| Roadmap |");
});

test("sample migration preserves three levels and exports the decision", async ({ page }) => {
  await page.getByText("Import from Confluence").click();
  const confirmation = page.waitForEvent("dialog");
  page.once("dialog", (d) => d.accept());
  await page.locator("dialog input").setInputFiles("docs/sample-space.zip");
  expect((await confirmation).message()).toBe("Create pages (3)?");
  await expect(page.locator(".title")).toHaveValue("Sample workspace");
  const guide = page.locator(".row").filter({ hasText: "Team guide" });
  const decision = page.getByRole("button", { name: "Release decision", exact: true });
  await expect(decision).toBeVisible();
  await guide.getByLabel("Expand or collapse").click();
  await expect(decision).toBeHidden();
  await guide.getByLabel("Expand or collapse").click();
  await decision.click();
  await expect(page.locator(".tiptap")).toContainText("offline guide");
  const next = page.waitForEvent("download");
  await page.getByLabel("Export Markdown").click();
  const file = await next;
  const md = await (await import("node:fs/promises")).readFile(await file.path(), "utf8");
  expect(md).toContain("**offline guide**");
  expect(md).toContain("| Preview | Ready |");
});

test("cancel import after a missing parent warning", async ({ page }) => {
  await page.getByText("Import from Confluence").click();
  const confirmation = page.waitForEvent("dialog");
  page.once("dialog", (d) => d.dismiss());
  await page.locator("dialog input").setInputFiles({
    name: "notes.html",
    mimeType: "text/html",
    buffer: Buffer.from('<div id="breadcrumbs"><a href="missing.html">Parent</a></div><h1>Detached notes</h1>'),
  });
  expect((await confirmation).message()).toContain("top level: 1");
  await page.reload();
  await expect(page.locator(".title")).toHaveValue("Team handbook");
  await expect(page.getByText("Detached notes")).toHaveCount(0);
});
