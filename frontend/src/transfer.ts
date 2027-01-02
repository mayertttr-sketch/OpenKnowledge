import DOMPurify from "dompurify";
import Turndown from "turndown";

export type Entry = {
  title: string;
  contentHtml: string;
  parent?: string;
  key: string;
};
const limits = { files: 100, bytes: 12 * 1024 * 1024, page: 1500000 };
function readPage(source: string, name: string): Entry {
  const root = DOMPurify.sanitize(source, {
    RETURN_DOM: true,
    FORBID_TAGS: [
      "img",
      "video",
      "audio",
      "svg",
      "style",
      "iframe",
      "source",
      "form",
      "input",
      "object",
      "embed",
      "link",
    ],
    FORBID_ATTR: ["style", "src", "srcset"],
  });
  if (!root) throw Error("Invalid HTML");
  const main = root.querySelector("#main-content,.wiki-content,main") || root;
  const heading = root.querySelector("#title-text,#title-heading,h1");
  const title = (
    heading?.textContent?.trim() || name.replace(/\.html?$/i, "")
  ).slice(0, 240);
  const parents = root.querySelectorAll<HTMLAnchorElement>(
    "#breadcrumbs a[href],.breadcrumbs a[href]",
  );
  const href = parents[parents.length - 1]
    ?.getAttribute("href")
    ?.split(/[?#]/, 1)[0]
    .split("/")
    .pop();
  let parent = href;
  if (href) {
    try {
      parent = decodeURIComponent(href);
    } catch {
      // A literal percent in an export filename is valid.
    }
  }
  heading?.remove();
  main
    .querySelectorAll(
      "nav,footer,script,#breadcrumbs,.page-metadata,.pageSection,.footer-body,.breadcrumbs",
    )
    .forEach((el) => el.remove());
  main.querySelectorAll("a").forEach((a) => {
    if (!/^https?:\/\//i.test(a.getAttribute("href") || ""))
      a.removeAttribute("href");
  });
  const contentHtml = DOMPurify.sanitize(main.innerHTML, {
    ALLOWED_TAGS: [
      "p",
      "div",
      "span",
      "strong",
      "em",
      "b",
      "i",
      "u",
      "s",
      "code",
      "pre",
      "h1",
      "h2",
      "h3",
      "ul",
      "ol",
      "li",
      "blockquote",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td",
      "br",
      "a",
    ],
    ALLOWED_ATTR: ["href"],
    ALLOW_DATA_ATTR: false,
  });
  return { title, contentHtml, key: name, parent };
}
export async function confluence(files: File[]) {
  let size = 0;
  const pages: Entry[] = [];
  function count(n: number) {
    size += n;
    if (n > limits.page || size > limits.bytes || pages.length >= limits.files)
      throw Error("limit");
  }
  for (const file of files) {
    if (file.size > limits.bytes) throw Error("limit");
    if (/\.zip$/i.test(file.name)) {
      const { ZipReader, BlobReader, Uint8ArrayWriter } =
        await import("@zip.js/zip.js");
      const reader = new ZipReader(new BlobReader(file), {
        useWebWorkers: false,
      });
      try {
        for await (const entry of reader.getEntriesGenerator()) {
          if (
            entry.directory ||
            !/[.]html?$/i.test(entry.filename) ||
            entry.filename.includes("attachments/")
          )
            continue;
          count(entry.uncompressedSize);
          const bytes = await entry.getData(new Uint8ArrayWriter(), {
            checkSignature: true,
            checkOverlappingEntry: true,
          });
          if (bytes.length !== entry.uncompressedSize) throw Error("size");
          pages.push(
            readPage(
              new TextDecoder().decode(bytes),
              entry.filename.split("/").pop()!,
            ),
          );
        }
      } finally {
        await reader.close();
      }
    } else if (/\.html?$/i.test(file.name)) {
      count(file.size);
      pages.push(readPage(await file.text(), file.name));
    }
  }
  if (!pages.length) throw Error("empty");
  const ordered: Entry[] = [];
  const remaining = new Map(pages.map((p) => [p.key, p]));
  if (remaining.size !== pages.length) throw Error("duplicate");
  while (remaining.size) {
    const next =
      [...remaining.values()].find((x) => !remaining.has(x.parent || "")) ||
      [...remaining.values()][0];
    ordered.push(next);
    remaining.delete(next.key);
  }
  return ordered;
}
export function markdown(title: string, html: string) {
  const md = new Turndown({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });
  md.addRule("tables", {
    filter: "table",
    replacement: (_, el) => {
      const rows = Array.from((el as HTMLTableElement).rows, (r) =>
        Array.from(
          r.cells,
          (c) =>
            c.textContent?.trim().replaceAll("|", "\\|").replace(/\s+/g, " ") ||
            "",
        ),
      );
      if (!rows.length) return "";
      const width = Math.max(...rows.map((r) => r.length));
      rows.splice(1, 0, Array(width).fill("---"));
      return (
        "\n\n" +
        rows
          .map(
            (row) =>
              "| " +
              Array.from({ length: width }, (_, i) => row[i] || "").join(
                " | ",
              ) +
              " |",
          )
          .join("\n") +
        "\n\n"
      );
    },
  });
  return (
    "# " +
    md.escape(title.replace(/\s+/g, " ")) +
    "\n\n" +
    md.turndown(DOMPurify.sanitize(html)) +
    "\n"
  );
}
export function download(title: string, html: string) {
  const url = URL.createObjectURL(
    new Blob([markdown(title, html)], { type: "text/markdown;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download =
    (title.replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 120) || "page") + ".md";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
