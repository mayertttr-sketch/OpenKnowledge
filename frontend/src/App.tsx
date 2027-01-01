import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import Link from "@tiptap/extension-link";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import {
  Archive,
  AtSign,
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock3,
  File,
  FileDown,
  FilePlus2,
  FolderPlus,
  Hash,
  Heading1,
  Heading2,
  Image,
  Italic,
  List,
  ListOrdered,
  MessageSquare,
  MoreHorizontal,
  PanelLeftClose,
  Search,
  Settings,
  Share2,
  Sparkles,
  Table2,
  Users,
  Bold,
  Quote,
  Undo2,
  Redo2,
  Paperclip,
  Check,
  Menu,
  X,
} from "lucide-react";
import { io } from "socket.io-client";
import { api } from "./api";
type User = {
  id: string;
  email: string;
  displayName: string;
  systemRole: string;
};
type Space = {
  id: string;
  key: string;
  name: string;
  description: string;
  role: string;
};
type Page = {
  id: string;
  space_id: string;
  parent_id: string | null;
  title: string;
  status: string;
  updated_at: string;
  updated_by_name?: string;
  content_html?: string;
  is_template?: boolean;
};
const statusLabel: Record<string, string> = {
  draft: "Черновик",
  review: "На согласовании",
  current: "Актуально",
  archived: "Архив",
};
function Login({ onLogin }: { onLogin: (u: User) => void }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const d = new FormData(e.currentTarget);
    try {
      const r = await api<{
        user: User;
      }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({
          email: d.get("email"),
          password: d.get("password"),
        }),
      });
      onLogin(r.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <section className="login-card">
        <div className="brand brand-large">
          <span className="brand-mark">
            <BookOpen aria-hidden="true" />{" "}
          </span>
          <span>
            Open<b>Knowledge</b>
          </span>
        </div>
        <div>
          <p className="eyebrow">ЕДИНОЕ ПРОСТРАНСТВО ЗНАНИЙ</p>
          <h1>
            Вся документация —<br />в порядке и под рукой.
          </h1>
          <p className="lead">
            Проекты, решения и регламенты команды в защищённой базе знаний.
          </p>
        </div>
        <form onSubmit={submit}>
          <label>
            Рабочая почта
            <input
              name="email"
              type="email"
              autoComplete="username"
              placeholder="name@example.org"
              required
            />
          </label>
          <label>
            Пароль
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy ? "Входим…" : "Войти в систему"}
          </button>
        </form>
        <small>Доступ выдаёт администратор организации</small>
      </section>
      <aside className="login-art">
        <div className="quote-card">
          <Sparkles />
          <p>«Знания становятся ценными, когда ими легко пользоваться»</p>
          <span>База знаний OpenKnowledge</span>
        </div>
      </aside>
    </main>
  );
}
function Toolbar({ editor }: { editor: any }) {
  const btn = (
    title: string,
    icon: any,
    action: () => void,
    active = false,
  ) => (
    <button title={title} className={active ? "active" : ""} onClick={action}>
      {icon}
    </button>
  );
  return (
    <div className="toolbar">
      {btn("Отменить", <Undo2 />, () => editor.chain().focus().undo().run())}
      {btn("Повторить", <Redo2 />, () => editor.chain().focus().redo().run())}
      <i />
      {btn(
        "Заголовок 1",
        <Heading1 />,
        () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
        editor.isActive("heading", { level: 1 }),
      )}
      {btn(
        "Заголовок 2",
        <Heading2 />,
        () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        editor.isActive("heading", { level: 2 }),
      )}
      {btn(
        "Жирный",
        <Bold />,
        () => editor.chain().focus().toggleBold().run(),
        editor.isActive("bold"),
      )}
      {btn(
        "Курсив",
        <Italic />,
        () => editor.chain().focus().toggleItalic().run(),
        editor.isActive("italic"),
      )}
      {btn("Список", <List />, () =>
        editor.chain().focus().toggleBulletList().run(),
      )}
      {btn("Нумерация", <ListOrdered />, () =>
        editor.chain().focus().toggleOrderedList().run(),
      )}
      {btn("Цитата", <Quote />, () =>
        editor.chain().focus().toggleBlockquote().run(),
      )}
      {btn("Таблица", <Table2 />, () =>
        editor
          .chain()
          .focus()
          .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
          .run(),
      )}
    </div>
  );
}
function Tree({
  pages,
  current,
  onOpen,
}: {
  pages: Page[];
  current: string | null;
  onOpen: (id: string) => void;
}) {
  const roots = pages.filter((p) => !p.parent_id);
  const children = (id: string) => pages.filter((p) => p.parent_id === id);
  const Node = ({ p, depth = 0 }: { p: Page; depth?: number }) => {
    const kids = children(p.id);
    const [open, setOpen] = useState(true);
    return (
      <>
        <button
          className={`tree-row ${current === p.id ? "selected" : ""}`}
          style={{ paddingLeft: 12 + depth * 16 }}
          onClick={() => onOpen(p.id)}
        >
          {kids.length ? (
            <span
              onClick={(e) => {
                e.stopPropagation();
                setOpen(!open);
              }}
            >
              {open ? <ChevronDown /> : <ChevronRight />}
            </span>
          ) : (
            <span className="tree-gap" />
          )}
          <File />
          {p.title}
        </button>
        {open && kids.map((k) => <Node key={k.id} p={k} depth={depth + 1} />)}
      </>
    );
  };
  return (
    <div>
      {roots.map((p) => (
        <Node key={p.id} p={p} />
      ))}
    </div>
  );
}
export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [space, setSpace] = useState<Space | null>(null);
  const [pages, setPages] = useState<Page[]>([]);
  const [page, setPage] = useState<Page | null>(null);
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("draft");
  const [comments, setComments] = useState<any[]>([]);
  const [commentOpen, setCommentOpen] = useState(false);
  const [versions, setVersions] = useState<any[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<any[]>([]);
  const [presence, setPresence] = useState<string[]>([]);
  const [saveState, setSaveState] = useState("Сохранено");
  const [mobile, setMobile] = useState(false);
  const [spaceDialog, setSpaceDialog] = useState(false);
  const [spaceError, setSpaceError] = useState("");
  const saveTimer = useRef<number | undefined>(undefined);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: false }),
      Placeholder.configure({
        placeholder: "Начните писать документ или введите / для команд…",
      }),
      Link.configure({ openOnClick: false }),
      Table.configure({ resizable: true }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    content: "",
    onUpdate: () => {
      setSaveState("Есть изменения");
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(() => save(), 1200);
    },
  });
  useEffect(() => {
    api<{
      user: User;
    }>("/me")
      .then((r) => setUser(r.user))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (user)
      api<Space[]>("/spaces").then((s) => {
        setSpaces(s);
        if (s[0]) setSpace(s[0]);
      });
  }, [user]);
  useEffect(() => {
    if (!space) return;
    setPage(null);
    setPages([]);
    api<Page[]>(`/spaces/${space.id}/pages`).then((p) => {
      setPages(p);
      if (p[0]) openPage(p[0].id);
    });
  }, [space?.id]);
  useEffect(() => {
    if (!page) return;
    const s = io({ withCredentials: true });
    s.emit("page:join", page.id);
    s.on("presence", (e: any) =>
      setPresence((v) =>
        e.state === "joined"
          ? [...new Set([...v, e.name])]
          : v.filter((x) => x !== e.name),
      ),
    );
    s.on("page:updated", (e: any) => {
      if (e.user !== user?.displayName) setSaveState(`Изменено: ${e.user}`);
    });
    return () => {
      s.emit("page:leave", page.id);
      s.disconnect();
    };
  }, [page?.id]);
  async function openPage(id: string) {
    const p = await api<Page>(`/pages/${id}`);
    setPage(p);
    setTitle(p.title);
    setStatus(p.status);
    editor?.commands.setContent(p.content_html || "", { emitUpdate: false });
    setSaveState("Сохранено");
    api<any[]>(`/pages/${id}/comments`).then(setComments);
    api<any[]>(`/pages/${id}/versions`).then(setVersions);
    setMobile(false);
  }
  async function save() {
    if (!page || !editor) return;
    setSaveState("Сохранение…");
    try {
      const p = await api<Page>(`/pages/${page.id}`, {
        method: "PUT",
        body: JSON.stringify({
          title,
          contentHtml: editor.getHTML(),
          status,
          baseUpdatedAt: page.updated_at,
        }),
      });
      setPage(p);
      setSaveState("Сохранено");
    } catch (e) {
      setSaveState((e as Error).message);
    }
  }
  async function createPage() {
    if (!space) return;
    const p = await api<Page>(`/spaces/${space.id}/pages`, {
      method: "POST",
      body: JSON.stringify({
        title: "Новая страница",
        parentId: page?.id || null,
      }),
    });
    setPages((v) => [...v, p]);
    openPage(p.id);
  }
  async function createSpace(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    const key = String(data.get("key") || "")
      .trim()
      .toUpperCase();
    setSpaceError("");
    try {
      const s = await api<Space>("/spaces", {
        method: "POST",
        body: JSON.stringify({ name, key, description: "" }),
      });
      setSpaces((current) => [...current, s]);
      setSpace(s);
      setSpaceDialog(false);
    } catch (error) {
      setSpaceError((error as Error).message);
    }
  }
  function selectSpace(id: string) {
    const selected = spaces.find((item) => item.id === id);
    if (selected) setSpace(selected);
  }
  async function search(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setResults(await api(`/search?q=${encodeURIComponent(query)}`));
  }
  async function addComment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!page) return;
    const d = new FormData(e.currentTarget);
    const c = await api(`/pages/${page.id}/comments`, {
      method: "POST",
      body: JSON.stringify({ body: d.get("body") }),
    });
    setComments((v) => [...v, c]);
    e.currentTarget.reset();
  }
  if (!user) return <Login onLogin={setUser} />;
  return (
    <div className="shell">
      <header>
        <button className="mobile-menu" onClick={() => setMobile(!mobile)}>
          <Menu />
        </button>
        <div className="brand">
          <span className="brand-mark">
            <BookOpen aria-hidden="true" />{" "}
          </span>
          <span>
            Open<b>Knowledge</b>
          </span>
        </div>
        <form className="search" onSubmit={search}>
          <Search />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по базе знаний…"
          />
          <kbd>⌘ K</kbd>
          {results.length > 0 && (
            <div className="search-results">
              {results.map((r) => (
                <button
                  key={r.id}
                  onClick={() => {
                    openPage(r.id);
                    setResults([]);
                  }}
                >
                  <b>{r.title}</b>
                  <span>
                    {r.space_name} · {statusLabel[r.status]}
                  </span>
                </button>
              ))}
            </div>
          )}
        </form>
        <div className="header-actions">
          <button>
            <Bell />
            <span className="dot" />
          </button>
          <button className="avatar">
            {user.displayName.slice(0, 2).toUpperCase()}
          </button>
        </div>
      </header>
      <aside className={`sidebar ${mobile ? "show" : ""}`}>
        <div className="space-control">
          <div className="space-switch">
            <span>{space?.key || "—"}</span>
            <label>
              <small>Пространство</small>
              <select
                aria-label="Выбрать пространство"
                value={space?.id || ""}
                onChange={(event) => selectSpace(event.target.value)}
              >
                {spaces.length === 0 && (
                  <option value="">Нет доступных пространств</option>
                )}
                {spaces.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <ChevronDown />
          </div>
          {user.systemRole === "admin" && (
            <button
              className="space-add"
              title="Добавить пространство"
              aria-label="Добавить пространство"
              onClick={() => setSpaceDialog(true)}
            >
              <FolderPlus />
            </button>
          )}
        </div>
        <nav>
          <button className="nav-active">
            <BookOpen />
            Страницы
          </button>
          <button>
            <Sparkles />
            Шаблоны
          </button>
          <button>
            <AtSign />
            Упоминания
          </button>
          <button>
            <Archive />
            Архив
          </button>
        </nav>
        <div className="tree-head">
          <span>СОДЕРЖАНИЕ</span>
          <button onClick={createPage}>
            <FilePlus2 />
          </button>
        </div>
        <Tree
          pages={pages.filter((p) => !p.is_template)}
          current={page?.id || null}
          onOpen={openPage}
        />
        <div className="sidebar-bottom">
          <button>
            <Users />
            Участники
          </button>
          <button>
            <Settings />
            Настройки пространства
          </button>
          <div className="user">
            <span className="avatar">
              {user.displayName.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <b>{user.displayName}</b>
              <small>{user.email}</small>
            </div>
            <MoreHorizontal />
          </div>
        </div>
      </aside>
      <main className="workspace">
        {page ? (
          <>
            <div className="crumbs">
              <span>{space?.name}</span>
              <ChevronRight />
              <span>{page.title}</span>
            </div>
            <div className="page-actions">
              <div
                className={`save-state ${saveState === "Сохранено" ? "ok" : ""}`}
              >
                {saveState === "Сохранено" && <Check />}
                {saveState}
              </div>
              {presence.length > 0 && (
                <div className="presence">
                  {presence.slice(0, 3).map((n) => (
                    <span title={n}>{n.slice(0, 2)}</span>
                  ))}
                </div>
              )}
              <button onClick={() => setCommentOpen(!commentOpen)}>
                <MessageSquare />
                Комментарии <em>{comments.length}</em>
              </button>
              <button onClick={() => setHistoryOpen(!historyOpen)}>
                <Clock3 />
                История
              </button>
              <div className="export">
                <FileDown />
                Экспорт <a href={`/api/pages/${page.id}/export/html`}>HTML</a>
                <a href={`/api/pages/${page.id}/export/doc`}>Word</a>
              </div>
              <button className="share">
                <Share2 />
                Поделиться
              </button>
            </div>
            <article>
              <div className="page-meta">
                <Hash /> {space?.key}–{page.id.slice(0, 4).toUpperCase()}
              </div>
              <input
                className="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Заголовок страницы"
              />
              <div className="meta-row">
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className={`status ${status}`}
                >
                  <option value="draft">Черновик</option>
                  <option value="review">На согласовании</option>
                  <option value="current">Актуально</option>
                  <option value="archived">Архив</option>
                </select>
                <span>Обновил {page.updated_by_name || user.displayName}</span>
                <button>
                  <Paperclip />
                  Вложения
                </button>
              </div>
              <Toolbar editor={editor} />
              <EditorContent editor={editor} />
            </article>
          </>
        ) : (
          <div className="empty">
            <BookOpen />
            <h2>
              {space
                ? "Создайте первую страницу"
                : "Создайте первое пространство"}
            </h2>
            <button
              className="primary"
              onClick={space ? createPage : () => setSpaceDialog(true)}
            >
              {space ? "Создать страницу" : "Создать пространство"}
            </button>
          </div>
        )}
      </main>
      {(commentOpen || historyOpen) && (
        <aside className="drawer">
          <div className="drawer-head">
            <h3>{historyOpen ? "История версий" : "Комментарии"}</h3>
            <button
              onClick={() => {
                setCommentOpen(false);
                setHistoryOpen(false);
              }}
            >
              <X />
            </button>
          </div>
          {historyOpen ? (
            <div className="versions">
              {versions.length ? (
                versions.map((v) => (
                  <div key={v.id}>
                    <Clock3 />
                    <div>
                      <b>Версия {v.version_no}</b>
                      <span>
                        {v.author} ·{" "}
                        {new Date(v.created_at).toLocaleString("ru")}
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p>Предыдущих версий пока нет.</p>
              )}
            </div>
          ) : (
            <>
              <div className="comments">
                {comments.length ? (
                  comments.map((c) => (
                    <div className="comment" key={c.id}>
                      <span className="avatar">
                        {(c.author || "У").slice(0, 2)}
                      </span>
                      <div>
                        <b>{c.author || "Пользователь"}</b>
                        <time>
                          {new Date(c.created_at).toLocaleString("ru")}
                        </time>
                        <p>{c.body}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>Начните обсуждение этой страницы.</p>
                )}
              </div>
              <form className="comment-form" onSubmit={addComment}>
                <textarea
                  name="body"
                  placeholder="Комментарий… Используйте @email для упоминания"
                  required
                />
                <button className="primary">Отправить</button>
              </form>
            </>
          )}
        </aside>
      )}
      {spaceDialog && (
        <div className="modal-backdrop" role="presentation">
          <form className="space-modal" onSubmit={createSpace}>
            <div className="drawer-head">
              <h3>Новое пространство</h3>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={() => setSpaceDialog(false)}
              >
                <X />
              </button>
            </div>
            <label>
              Название
              <input
                name="name"
                placeholder="Например, Проекты"
                minLength={2}
                maxLength={120}
                required
                autoFocus
              />
            </label>
            <label>
              Код
              <input
                name="key"
                placeholder="PROJECTS"
                pattern="[A-Za-z0-9_-]{2,20}"
                minLength={2}
                maxLength={20}
                required
              />
            </label>
            {spaceError && <p className="error">{spaceError}</p>}
            <div className="modal-actions">
              <button type="button" onClick={() => setSpaceDialog(false)}>
                Отмена
              </button>
              <button className="primary">Создать</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
