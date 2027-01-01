import DOMPurify from "dompurify";
const key = "openknowledge.sandbox.v2";
const user = { id: "local", displayName: "Alex Morgan", systemRole: "admin" };
const now = () => new Date().toISOString();
const id = () => crypto.randomUUID();
function seed() {
  const spaces = [{ id: "studio", name: "Northline Studio", role: "admin" }];
  const pages = [
    [
      "welcome",
      "Team handbook",
      "current",
      "<p>Welcome to Northline, a small design studio working across cities and time zones. This handbook is where we keep decisions, routines and the little things that help us work together.</p><h2>Your first week</h2><ul><li><strong>Meet your buddy.</strong> Book a short call to walk through your first brief.</li><li><strong>Explore the studio.</strong> Read our design principles and open the project board.</li><li><strong>Make a first edit.</strong> Add a note to this page or leave a comment.</li></ul><blockquote>Write for the next person who will need to find the answer.</blockquote><h2>Our weekly rhythm</h2><table><tr><th>Day</th><th>Session</th><th>Owner</th></tr><tr><td>Monday</td><td>Studio planning</td><td>Alex</td></tr><tr><td>Thursday</td><td>Design review</td><td>Mina</td></tr></table>",
    ],
    [
      "principles",
      "Design principles",
      "current",
      "<h2>Start with the reader</h2><p>Use plain language. Make the next action clear. Design for the smallest screen first.</p>",
      "welcome",
    ],
    [
      "remote",
      "Working remotely",
      "current",
      "<h2>Office hours</h2><p>Keep 13:00–15:00 UTC open for team calls. Share decisions in writing.</p>",
      "welcome",
    ],
    [
      "product",
      "Product roadmap",
      "review",
      "<h2>Spring release</h2><ol><li>Test the prototype with five readers</li><li>Review accessibility</li><li>Publish the migration guide</li></ol>",
    ],
    [
      "research",
      "Research notes",
      "draft",
      "<h2>Interview guide</h2><p>Tell us about the last time you looked for a decision your team made.</p>",
    ],
    [
      "launch",
      "Launch checklist",
      "draft",
      "<ul><li>Proofread the release notes</li><li>Test a clean installation</li></ul>",
    ],
    [
      "sync",
      "Weekly meeting",
      "review",
      "<h2>Agenda</h2><p>What changed this week? What needs a decision?</p>",
    ],
    [
      "archive",
      "Winter retrospective",
      "archived",
      "<p>We reduced our review time by pairing early on rough drafts.</p>",
    ],
  ].map(([id, title, status, content_html, parent_id]) => ({
    id,
    title,
    status,
    content_html,
    parent_id,
    space_id: "studio",
    updated_at: now(),
    updated_by_name: "Alex Morgan",
  }));
  return {
    spaces,
    pages,
    comments: [
      {
        id: "1",
        author: "Mina Park",
        body: "I added our Thursday review to the schedule.",
        page_id: "welcome",
        created_at: now(),
      },
    ],
    versions: [],
  };
}
export async function demo(path: string, options: RequestInit = {}) {
  const state = JSON.parse(localStorage.getItem(key) || "null") || seed();
  const { spaces, pages, comments, versions } = state;
  const [kind, item, sub] = path.slice(1).split("/");
  const data = JSON.parse(String(options.body || "{}"));
  const method = options.method || "GET";
  const page = pages.find((p: any) => p.id === item);
  let result;
  if (path === "/me") return { user };
  if (path === "/spaces" && method === "POST") {
    result = { ...data, id: id(), role: "admin" };
    spaces.push(result);
  } else if (path === "/spaces") result = spaces;
  else if (kind === "spaces" && method === "PATCH")
    Object.assign(
      spaces.find((s: any) => s.id === item),
      data,
    );
  else if (sub === "pages" && method === "POST") {
    result = {
      id: id(),
      space_id: item,
      parent_id: data.parentId,
      title: data.title,
      content_html: DOMPurify.sanitize(data.contentHtml || "<p></p>"),
      status: "draft",
      updated_at: now(),
      updated_by_name: user.displayName,
    };
    pages.push(result);
  } else if (sub === "pages")
    result = pages.filter((p: any) => p.space_id === item);
  else if (sub === "comments" && method === "POST") {
    result = {
      id: id(),
      body: data.body,
      page_id: item,
      author: user.displayName,
      created_at: now(),
    };
    comments.push(result);
  } else if (sub === "comments")
    result = comments.filter((c: any) => c.page_id === item);
  else if (sub === "versions")
    result = versions.filter((v: any) => v.page_id === item);
  else if (kind === "versions")
    result = versions.find((v: any) => v.id === item);
  else if (page && method === "PUT") {
    if (page.updated_at !== data.baseUpdatedAt) throw Error("Version conflict");
    versions.unshift({
      ...page,
      id: id(),
      page_id: item,
      author: user.displayName,
      created_at: now(),
    });
    state.versions = versions.slice(0, 100);
    result = Object.assign(page, {
      title: data.title,
      status: data.status,
      content_html: DOMPurify.sanitize(data.contentHtml),
      updated_at: now(),
    });
  } else if (page) result = page;
  else throw Error("Unsupported");
  if (method !== "GET" || !localStorage.getItem(key))
    localStorage.setItem(key, JSON.stringify(state));
  return structuredClone(result);
}
export function reset() {
  localStorage.removeItem(key);
  localStorage.removeItem("stars:local");
  history.replaceState(null, "", location.pathname);
  location.reload();
}
