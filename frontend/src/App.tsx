import { FormEvent, useEffect, useRef, useState } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Table } from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import {
  Bell,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock3,
  FileDown,
  Heading1,
  Heading2,
  Italic,
  List,
  ListOrdered,
  MessageSquare,
  Search,
  Settings,
  Share2,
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
import { api as remote } from "./api";
import { demo, reset } from "./demo";
import { download, confluence } from "./transfer";
import {
  Columns3,
  Star,
  Plus,
  LogOut,
  Languages,
  RotateCcw,
  FileText,
  Import,
  Link2,
  ClipboardList,
  Notebook,
  ArrowUpRight,
  BookOpenCheck,
} from "lucide-react";
const offline = import.meta.env.MODE === "demo";
const api: typeof remote = offline ? demo : remote;
const send = (path: string, data: unknown, method = "POST") =>
  api(path, { method, body: JSON.stringify(data) });
const statuses = ["draft", "review", "current", "archived"];
type Txt = (en: string, ru: string) => string;
const linkFor = (p: Page) => "#" + p.space_id + "/" + p.id;
function Brand() {
  return (
    <div className="brand">
      <BookOpenCheck />
      OpenKnowledge
    </div>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog aria-label={title} ref={ref} onCancel={close}>
      <header>
        <h2>{title}</h2>
        <button aria-label="×" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function Login({
  t,
  lang,
  done,
}: {
  t: Txt;
  lang: React.ReactNode;
  done: (u: User) => void;
}) {
  const [error, setError] = useState(false);
  return (
    <main className="login">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            done(
              (
                await send(
                  "/auth/login",
                  Object.fromEntries(new FormData(e.currentTarget)),
                )
              ).user,
            );
          } catch {
            setError(true);
          }
        }}
      >
        <Brand />
        <h1>{t("Sign in", "Вход")}</h1>
        <label>
          {t("Email", "Почта")}
          <input type="email" name="email" required autoComplete="username" />
        </label>
        <label>
          {t("Password", "Пароль")}
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
          />
        </label>
        {error && (
          <p role="alert">
            {t(
              "Sign-in failed. Check your details.",
              "Не удалось войти. Проверьте данные.",
            )}
          </p>
        )}
        <button className="primary">{t("Sign in", "Войти")}</button>
        {lang}
      </form>
    </main>
  );
}
function Toolbar({ editor, t }: { editor: any; t: Txt }) {
  const cmd = (
    name: string,
    icon: React.ReactNode,
    run: () => void,
    active = false,
  ) => (
    <button title={name} aria-label={name} aria-pressed={active} onClick={run}>
      {icon}
    </button>
  );
  const chain = () => editor.chain().focus();
  return (
    <div className="toolbar">
      {cmd(t("Undo", "Отменить"), <Undo2 />, () => chain().undo().run())}
      {cmd(t("Redo", "Повторить"), <Redo2 />, () => chain().redo().run())}
      <i />
      {cmd(t("Heading", "Заголовок"), <Heading1 />, () =>
        chain().toggleHeading({ level: 1 }).run(),
      )}
      {cmd(t("Subheading", "Подзаголовок"), <Heading2 />, () =>
        chain().toggleHeading({ level: 2 }).run(),
      )}
      {cmd(
        t("Bold", "Жирный"),
        <Bold />,
        () => chain().toggleBold().run(),
        editor.isActive("bold"),
      )}
      {cmd(
        t("Italic", "Курсив"),
        <Italic />,
        () => chain().toggleItalic().run(),
        editor.isActive("italic"),
      )}
      {cmd(t("Link", "Ссылка"), <Link2 />, () => {
        const href = prompt(
          "https://",
          editor.getAttributes("link").href || "",
        );
        if (href === "") chain().unsetLink().run();
        else if (href && /^https?:\/\//i.test(href))
          chain().extendMarkRange("link").setLink({ href }).run();
      })}
      <i />
      {cmd(t("Bullets", "Список"), <List />, () =>
        chain().toggleBulletList().run(),
      )}
      {cmd(t("Numbers", "Нумерация"), <ListOrdered />, () =>
        chain().toggleOrderedList().run(),
      )}
      {cmd(t("Quote", "Цитата"), <Quote />, () =>
        chain().toggleBlockquote().run(),
      )}
      {cmd(t("Table", "Таблица"), <Table2 />, () =>
        chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
      )}
      {editor.isActive("table") && (
        <>
          <button onClick={() => chain().addRowAfter().run()}>
            + {t("Row", "Строка")}
          </button>
          <button onClick={() => chain().addColumnAfter().run()}>
            + {t("Column", "Столбец")}
          </button>
          <button onClick={() => chain().deleteTable().run()}>
            {t("Remove table", "Убрать таблицу")}
          </button>
        </>
      )}
    </div>
  );
}
export function App() {
  const [ru, language] = useState(localStorage.getItem("language") === "ru");
  const t: Txt = (en, rus) => (ru ? rus : en);
  const lang = (
    <button
      type="button"
      onClick={() => {
        localStorage.setItem("language", ru ? "en" : "ru");
        language(!ru);
      }}
    >
      <Languages />
      {ru ? "English" : "Русский"}
    </button>
  );
  const [user, login] = useState<User | null>(null),
    [loading, load] = useState(true);
  useEffect(() => {
    document.documentElement.lang = ru ? "ru" : "en";
  }, [ru]);
  useEffect(() => {
    api("/me")
      .then((r) => login(r.user))
      .catch(() => {})
      .finally(() => load(false));
  }, []);
  if (loading) return <Brand />;
  return user ? (
    <Workspace user={user} t={t} lang={lang} />
  ) : (
    <Login t={t} lang={lang} done={login} />
  );
}
function Workspace({
  user,
  t,
  lang,
}: {
  user: User;
  t: Txt;
  lang: React.ReactNode;
}) {
  const [spaces, setSpaces] = useState<Space[]>([]),
    [space, setSpace] = useState<Space>();
  const [pages, setPages] = useState<Page[]>([]),
    [page, setPage] = useState<Page>();
  const [view, setView] = useState("page"),
    [panel, setPanel] = useState(""),
    [modal, show] = useState("");
  const [query, search] = useState(""),
    [matches, results] = useState<Page[]>([]);
  const [mobile, menu] = useState(false),
    [busy, block] = useState(false),
    [notice, notify] = useState("");
  const [items, list] = useState<any[]>([]),
    [members, roster] = useState<any[]>([]);
  const [title, name] = useState(""),
    [status, mark] = useState("draft"),
    [dirty, change] = useState(false);
  const [stars, star] = useState<string[]>(
    JSON.parse(localStorage.getItem("stars:" + user.id) || "[]"),
  );
  const [folded, fold] = useState<string[]>([]);
  const admin = user.systemRole === "admin",
    manage = admin || space?.role === "admin",
    edit = manage || space?.role === "editor";
  const labels: Record<string, string> = {
    draft: t("Draft", "Черновик"),
    review: t("In review", "На проверке"),
    current: t("Published", "Опубликовано"),
    archived: t("Archived", "Архив"),
  };
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ link: { openOnClick: false } }),
      Table,
      TableRow,
      TableHeader,
      TableCell,
    ],
    editable: false,
    shouldRerenderOnTransaction: true,
    onUpdate: () => change(true),
  });
  const pending = useRef(false);
  const [saving, savingNow] = useState(false);
  const conflict = useRef(false);
  const latest = useRef<Page | undefined>(undefined);
  const failure = (err: unknown) => {
    notify(
      err instanceof Error && err.message === "Version conflict"
        ? t(
            "Newer version on server. Export your edits before reloading.",
            "Есть более новая версия. Экспортируйте правки перед перезагрузкой.",
          )
        : t(
            "Could not complete the action. Check input, permissions and connection.",
            "Не удалось выполнить действие. Проверьте данные, права и подключение.",
          ),
    );
  };
  async function run(fn: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    block(true);
    notify("");
    try {
      await fn();
    } catch (err) {
      failure(err);
    } finally {
      pending.current = false;
      block(false);
    }
  }
  const rev = useRef(0);
  useEffect(() => {
    rev.current++;
  }, [title, status, dirty]);
  useEffect(() => {
    if (!editor) return;
    const tick = () => {
      rev.current++;
    };
    editor.on("update", tick);
    return () => {
      editor.off("update", tick);
    };
  }, [editor]);
  function apply(p: Page) {
    latest.current = p;
    setPage(p);
    name(p.title);
    mark(p.status);
    change(false);
    conflict.current = false;
    editor
      ?.chain()
      .setContent(p.content_html || "", { emitUpdate: false })
      .setTextSelection(1)
      .run();
    document.title = p.title + " · OpenKnowledge";
  }
  useEffect(() => {
    editor?.setEditable(!!edit && !busy, false);
  }, [edit, busy, editor]);
  function update(p: Page) {
    setPages((all) => all.map((x) => (x.id === p.id ? p : x)));
  }
  const lock = useRef(false);
  async function save() {
    if (!dirty || !page || !editor) return true;
    if (lock.current || conflict.current) return false;
    if (!title.trim()) {
      notify(t("Enter a page title", "Введите заголовок"));
      return false;
    }
    lock.current = true;
    savingNow(true);
    const snapshot = rev.current;
    try {
      const p = await send(
        "/pages/" + page.id,
        {
          title,
          status,
          contentHtml: editor.getHTML(),
          baseUpdatedAt: page.updated_at,
        },
        "PUT",
      );
      latest.current = p;
      setPage(p);
      update(p);
      document.title = p.title + " · OpenKnowledge";
      if (snapshot === rev.current) change(false);
      notify("");
      return snapshot === rev.current;
    } catch (err) {
      conflict.current = true;
      failure(err);
      return false;
    } finally {
      lock.current = false;
      savingNow(false);
    }
  }
  useEffect(() => {
    if (!dirty || saving || busy || conflict.current) return;
    const timer = setTimeout(save, 1100);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  function navigate(fn: () => Promise<unknown>) {
    return run(async () => {
      if (!(await save())) {
        if (conflict.current) failure(Error("Version conflict"));
        return;
      }
      menu(false);
      show("");
      setPanel("");
      await fn();
    });
  }
  async function open(id: string) {
    const p = await api<Page>("/pages/" + id);
    apply(p);
    setView("page");
    setPanel("");
    history.replaceState(null, "", linkFor(p));
  }
  async function choose(s: Space, id?: string) {
    const all = await api<Page[]>("/spaces/" + s.id + "/pages");
    const first =
      all.find((p) => p.id === id) ||
      all.find((p) => p.status !== "archived" && !p.parent_id) ||
      all[0];
    if (first) await open(first.id);
    else {
      setPage(undefined);
      setView("page");
      history.replaceState(null, "", location.pathname);
    }
    setPages(all);
    setSpace(s);
  }
  useEffect(() => {
    if (!editor) return;
    run(async () => {
      const all = await api<Space[]>("/spaces");
      setSpaces(all);
      const [sid, pid] = location.hash.slice(1).split("/");
      if (all.length)
        await choose(all.find((s) => s.id === sid) || all[0], pid);
    });
  }, [editor]);
  useEffect(() => {
    if (!query.trim()) {
      results([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const q = query.trim().toLowerCase();
        const found =
          offline || q.length < 2
            ? pages.filter((p) =>
                (
                  p.title +
                  " " +
                  (p.content_html || "").replace(/<[^>]*>/g, " ")
                )
                  .toLowerCase()
                  .includes(q),
              )
            : await api(
                "/search?q=" + encodeURIComponent(q) + "&spaceId=" + space?.id,
              );
        if (active) results(found);
      } catch (err) {
        failure(err);
      }
    }, 160);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, pages, space]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show("search");
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
      if (e.key === "Escape") {
        menu(false);
        setPanel("");
      }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });

  const endpoint = (kind: string) =>
    kind === "notifications"
      ? "/notifications"
      : "/pages/" + page?.id + "/" + kind;
  useEffect(() => {
    list([]);
    if (!panel) return;
    let active = true;
    const fetchItems = () =>
      api(endpoint(panel))
        .then((r) => {
          if (active) list(r);
        })
        .catch(failure);
    fetchItems();
    const timer = setInterval(fetchItems, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [panel, page?.id, page?.updated_at]);
  useEffect(() => {
    if (!page || offline) return;
    const s = io();
    s.on("connect", () => s.emit("page:join", page.id));
    s.on("page:updated", (data) => {
      if (!lock.current && data.updatedAt !== page.updated_at)
        notify(
          t(
            "Page changed. Reopen to see the latest version.",
            "Страница изменилась. Откройте её заново.",
          ),
        );
    });
    s.on("comment:created", () => {
      if (panel === "comments")
        api(endpoint("comments")).then(list).catch(failure);
    });
    return () => {
      s.disconnect();
    };
  }, [page, panel]);
  const create = async (
    title: string,
    contentHtml = "",
    parentId: string | null = null,
  ) =>
    send("/spaces/" + space?.id + "/pages", { title, contentHtml, parentId });
  function add(title: string, html = "", parent?: string) {
    navigate(async () => {
      const p = await create(title, html, parent);
      setPages((a) => [...a, p]);
      fold((a) => a.filter((x) => x !== parent));
      await open(p.id);
    });
  }
  function favorite(p: Page) {
    const next = stars.includes(p.id)
      ? stars.filter((id) => id !== p.id)
      : [...stars, p.id];
    localStorage.setItem("stars:" + user.id, JSON.stringify(next));
    star(next);
  }
  function pick(p: Page) {
    navigate(async () => {
      if (p.space_id !== space?.id) {
        const s = spaces.find((x) => x.id === p.space_id);
        if (s) await choose(s, p.id);
      } else await open(p.id);
    });
  }
  function tree(parent: string | null = null, depth = 0): React.ReactNode {
    return pages
      .filter(
        (p) =>
          p.status !== "archived" &&
          (parent
            ? p.parent_id === parent
            : !pages.some(
                (a) => a.id === p.parent_id && a.status !== "archived",
              )),
      )
      .map((p) => {
        const has = pages.some(
            (a) => a.parent_id === p.id && a.status !== "archived",
          ),
          collapsed = folded.includes(p.id);
        return (
          <div key={p.id}>
            <div
              className={
                "row " + (p.id === page?.id && view === "page" ? "active" : "")
              }
              style={{ paddingLeft: Math.min(depth, 5) * 14 + 4 }}
            >
              {has ? (
                <button
                  aria-label={t("Expand or collapse", "Свернуть или раскрыть")}
                  aria-expanded={!collapsed}
                  onClick={() =>
                    fold(
                      collapsed
                        ? folded.filter((x) => x !== p.id)
                        : [...folded, p.id],
                    )
                  }
                >
                  {collapsed ? <ChevronRight /> : <ChevronDown />}
                </button>
              ) : (
                <FileText />
              )}
              <button className="truncate" onClick={() => pick(p)}>
                {p.title}
              </button>
              {edit && (
                <button
                  className="child"
                  title={t("New subpage", "Добавить подстраницу")}
                  onClick={() => add(t("Untitled", "Без названия"), "", p.id)}
                >
                  <Plus />
                </button>
              )}
            </div>
            {!collapsed && has && tree(p.id, depth + 1)}
          </div>
        );
      });
  }
  const openMembers = () =>
    run(async () => {
      roster(await api("/spaces/" + space?.id + "/members"));
      show("members");
    });
  const toggle = (s: string) => {
    setView("page");
    setPanel(panel === s ? "" : s);
    menu(false);
  };
  const action = (
    text: string,
    icon: React.ReactNode,
    fn: () => void,
    active = false,
  ) => (
    <button
      title={text}
      aria-label={text}
      className={active ? "active" : ""}
      onClick={fn}
    >
      {icon}
    </button>
  );
  const templates = [
    [
      t("Meeting notes", "Протокол встречи"),
      t(
        "<h2>Agenda</h2><ul><li>Topic</li></ul><h2>Decisions</h2><p></p><h2>Next steps</h2><p>Owner and deadline</p>",
        "<h2>Повестка</h2><ul><li>Тема</li></ul><h2>Решения</h2><p></p><h2>Дальнейшие шаги</h2><p>Ответственный и срок</p>",
      ),
    ],
    [
      t("Project brief", "Описание проекта"),
      t(
        "<h2>Goal</h2><p></p><h2>Scope</h2><p></p><h2>Milestones</h2><ol><li>First delivery</li></ol>",
        "<h2>Цель</h2><p></p><h2>Объём работ</h2><p></p><h2>Этапы</h2><ol><li>Первый результат</li></ol>",
      ),
    ],
    [
      t("Decision record", "Карточка решения"),
      t(
        "<h2>Context</h2><p></p><h2>Options</h2><p></p><h2>Decision</h2><p></p><h2>Impact</h2><p></p>",
        "<h2>Контекст</h2><p></p><h2>Варианты</h2><p></p><h2>Решение</h2><p></p><h2>Последствия</h2><p></p>",
      ),
    ],
  ];
  const headings: Record<string, string> = {
    search: t("Search pages", "Поиск страниц"),
    templates: t("Templates", "Шаблоны"),
    members: t("Members", "Участники"),
    space: t("New space", "Новое пространство"),
    password: t("Change password", "Сменить пароль"),
    settings: t("Space settings", "Настройки пространства"),
    import: t("Import from Confluence", "Импорт из Confluence"),
    comments: t("Comments", "Комментарии"),
    versions: t("Version history", "История версий"),
    attachments: t("Attachments", "Вложения"),
    notifications: t("Mentions", "Упоминания"),
  };
  const go = (s: string) => navigate(async () => setView(s));
  const board = t("Board", "Доска"),
    docs = t("Pages", "Страницы");
  return (
    <div className="shell">
      {mobile && <div className="scrim" onClick={() => menu(false)} />}
      <aside className={mobile ? "visible" : ""}>
        <Brand />
        <div className="switch">
          <span>{space?.name[0] || "+"}</span>
          <select
            aria-label={t("Space", "Пространство")}
            value={space?.id || ""}
            onChange={(e) => {
              const s = spaces.find((x) => x.id === e.target.value);
              if (s) navigate(() => choose(s));
            }}
          >
            {spaces.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          {admin && action(headings.space, <Plus />, () => show("space"))}
        </div>
        <nav>
          <button
            onClick={() => {
              search("");
              show("search");
            }}
          >
            <Search />
            {t("Search", "Поиск")}
            <kbd>⌘ K</kbd>
          </button>
          {space && (
            <>
              <button
                className={view === "board" ? "active" : ""}
                onClick={() => go("board")}
              >
                <Columns3 />
                {board}
              </button>
              {edit && (
                <button onClick={() => show("templates")}>
                  <ClipboardList />
                  {headings.templates}
                </button>
              )}
              {!offline && (
                <button onClick={() => toggle("notifications")}>
                  <Bell />
                  {headings.notifications}
                </button>
              )}
              {edit && (
                <button onClick={() => show("import")}>
                  <Import />
                  {headings.import}
                </button>
              )}
            </>
          )}
        </nav>
        <div className="scroll">
          {pages.some((p) => stars.includes(p.id)) && (
            <>
              <h4>{t("Favorites", "Избранное")}</h4>
              {pages
                .filter((p) => stars.includes(p.id))
                .map((p) => (
                  <button key={p.id} onClick={() => pick(p)}>
                    <Star />
                    {p.title}
                  </button>
                ))}
            </>
          )}
          {space && (
            <>
              <h4>
                {docs}
                {edit &&
                  action(t("New page", "Новая страница"), <Plus />, () =>
                    add(t("Untitled", "Без названия")),
                  )}
              </h4>
              {tree()}
            </>
          )}
        </div>
        <footer>
          {space && manage && (
            <div className="split">
              {!offline && (
                <button onClick={openMembers}>
                  <Users />
                  {headings.members}
                </button>
              )}
              {action(headings.settings, <Settings />, () => show("settings"))}
            </div>
          )}
          {lang}
          {!offline && (
            <button onClick={() => show("password")}>
              <Settings />
              {headings.password}
            </button>
          )}
          {offline ? (
            <>
              <button
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "Reset all local demo data?",
                        "Сбросить все локальные данные демо?",
                      ),
                    )
                  )
                    reset();
                }}
              >
                <RotateCcw />
                {t("Reset demo", "Сбросить демо")}
              </button>
              <a
                href="https://github.com/mayertttr-sketch/OpenKnowledge/issues/new"
                target="_blank"
                rel="noreferrer"
              >
                {t("Send feedback", "Оставить отзыв")}
                <ArrowUpRight />
              </a>
            </>
          ) : (
            <button
              onClick={() =>
                navigate(async () => {
                  await send("/auth/logout", {});
                  location.reload();
                })
              }
            >
              <LogOut />
              {t("Sign out", "Выйти")}
            </button>
          )}
        </footer>
      </aside>
      <main className="work">
        <header className="top">
          <button
            className="mobile"
            onClick={() => menu(true)}
            aria-label={t("Menu", "Меню")}
          >
            <Menu />
          </button>
          <div className="crumb">
            <BookOpen />
            {space?.name}
            <ChevronRight />
            <strong>{view === "board" ? board : page?.title || docs}</strong>
          </div>
          {offline && (
            <span
              className="demo"
              title={t("Stored in this browser only", "Только в этом браузере")}
            >
              {t("Local demo", "Демо")}
            </span>
          )}
          {page && view === "page" && (
            <>
              <button
                className="saved"
                disabled={!dirty || saving}
                onClick={() => {
                  conflict.current = false;
                  save();
                }}
              >
                {saving ? (
                  t("Saving…", "Сохранение…")
                ) : dirty ? (
                  t("Save", "Сохранить")
                ) : (
                  <>
                    <Check />
                    {t("Saved", "Сохранено")}
                  </>
                )}
              </button>
              {action(
                t("Favorite", "В избранное"),
                <Star fill={stars.includes(page.id) ? "#edb44d" : "none"} />,
                () => favorite(page),
              )}
              {action(
                headings.comments,
                <MessageSquare />,
                () => toggle("comments"),
                panel === "comments",
              )}
              {action(
                headings.versions,
                <Clock3 />,
                () => toggle("versions"),
                panel === "versions",
              )}
              {!offline &&
                action(
                  headings.attachments,
                  <Paperclip />,
                  () => toggle("attachments"),
                  panel === "attachments",
                )}
              {action(
                t("Export Markdown", "Экспорт Markdown"),
                <FileDown />,
                () => download(title, editor?.getHTML() || ""),
              )}
              {action(t("Copy link", "Копировать ссылку"), <Share2 />, () =>
                navigator.clipboard
                  .writeText(location.href)
                  .then(() => notify(t("Link copied", "Ссылка скопирована")))
                  .catch(failure),
              )}
            </>
          )}
          <span className="avatar" title={user.displayName}>
            {user.displayName[0]}
          </span>
        </header>
        {notice && (
          <div className="notice" role="status">
            {notice}
            <button onClick={() => notify("")}>
              <X />
            </button>
          </div>
        )}
        <div className="area">
          {view === "board" ? (
            <section className="board">
              <header>
                <h1>{board}</h1>
                {edit && (
                  <button
                    className="primary"
                    onClick={() => add(t("Untitled", "Без названия"))}
                  >
                    <Plus />
                    {t("New page", "Новая страница")}
                  </button>
                )}
              </header>
              <div className="columns">
                {statuses.map((s) => (
                  <section
                    key={s}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const p = pages.find(
                        (p) => p.id === e.dataTransfer.getData("text/plain"),
                      );
                      if (p && edit) move(p, s);
                    }}
                  >
                    <h3 className={s}>
                      {labels[s]}{" "}
                      <small>
                        {pages.filter((p) => p.status === s).length}
                      </small>
                    </h3>
                    {pages
                      .filter((p) => p.status === s)
                      .map((p) => (
                        <article
                          key={p.id}
                          draggable={edit}
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text/plain", p.id)
                          }
                        >
                          <button onClick={() => pick(p)}>
                            <FileText />
                            {p.title}
                          </button>
                          {edit && (
                            <select
                              aria-label={p.title}
                              value={p.status}
                              onChange={(e) => move(p, e.target.value)}
                            >
                              {statuses.map((x) => (
                                <option key={x} value={x}>
                                  {labels[x]}
                                </option>
                              ))}
                            </select>
                          )}
                        </article>
                      ))}
                  </section>
                ))}
              </div>
            </section>
          ) : page ? (
            <section className="paper" key={page.id}>
              <div className="cover" aria-hidden="true" />
              <div className="body">
                <div className="icon">
                  <BookOpen />
                </div>
                <input
                  className="title"
                  aria-label={t("Title", "Заголовок")}
                  maxLength={240}
                  value={title}
                  disabled={!edit || busy}
                  onChange={(e) => {
                    name(e.target.value);
                    change(true);
                  }}
                />
                <div className="meta">
                  <select
                    className={status}
                    aria-label={t("Status", "Статус")}
                    disabled={!edit || busy}
                    value={status}
                    onChange={(e) => {
                      mark(e.target.value);
                      change(true);
                    }}
                  >
                    {statuses.map((s) => (
                      <option key={s} value={s}>
                        {labels[s]}
                      </option>
                    ))}
                  </select>
                  <span>{page.updated_by_name || user.displayName}</span>·
                  <span>
                    {new Date(page.updated_at).toLocaleDateString(
                      document.documentElement.lang,
                      { day: "numeric", month: "short", year: "numeric" },
                    )}
                  </span>
                </div>
                {edit && editor && <Toolbar editor={editor} t={t} />}
                <EditorContent editor={editor} />
              </div>
            </section>
          ) : (
            <div className="empty">
              <BookOpen />
              <h2>
                {space
                  ? t("Start your first page", "Создайте первую страницу")
                  : headings.space}
              </h2>
              {(space ? edit : admin) && (
                <button
                  className="primary"
                  onClick={() =>
                    space ? add(t("Untitled", "Без названия")) : show("space")
                  }
                >
                  <Plus />
                  {space ? t("New page", "Новая страница") : headings.space}
                </button>
              )}
            </div>
          )}

          {panel && (
            <section className="panel">
              <header>
                <h2>{headings[panel]}</h2>
                <button onClick={() => setPanel("")}>
                  <X />
                </button>
              </header>
              {items.length === 0 && (
                <p>{t("Nothing here yet", "Здесь пока пусто")}</p>
              )}
              {items.map((i) => (
                <article key={i.id}>
                  {panel === "comments" ? (
                    <>
                      <strong>{i.author}</strong>
                      <p>{i.body}</p>
                    </>
                  ) : panel === "attachments" ? (
                    <a href={"/api/attachments/" + i.id} download>
                      {i.original_name}
                    </a>
                  ) : panel === "notifications" ? (
                    <button
                      onClick={() =>
                        navigate(async () => {
                          const p = await api("/pages/" + i.page_id);
                          const s = spaces.find((x) => x.id === p.space_id);
                          if (s) await choose(s, p.id);
                          await send("/notifications/" + i.id + "/read", {});
                        })
                      }
                    >
                      {!i.read_at && "● "}
                      {i.body}
                    </button>
                  ) : (
                    <>
                      <strong>{i.title}</strong>
                      <p>
                        {i.author} · {new Date(i.created_at).toLocaleString()}
                      </p>
                      {edit && (
                        <button
                          onClick={() => {
                            if (
                              confirm(
                                t(
                                  "Restore as a new revision?",
                                  "Восстановить как новую версию?",
                                ),
                              )
                            )
                              navigate(async () => {
                                const v = await api("/versions/" + i.id);
                                const p = await write(
                                  latest.current!,
                                  v.title,
                                  v.content_html,
                                  v.status,
                                );
                                apply(p);
                              });
                          }}
                        >
                          <RotateCcw />
                          {t("Restore", "Восстановить")}
                        </button>
                      )}
                    </>
                  )}
                </article>
              ))}
              {panel === "comments" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    run(async () => {
                      await send(endpoint(panel), {
                        body: new FormData(form).get("body"),
                      });
                      form.reset();
                      list(await api(endpoint(panel)));
                    });
                  }}
                >
                  <textarea
                    required
                    name="body"
                    maxLength={5000}
                    placeholder={t("Write a comment", "Добавить комментарий")}
                  />
                  <button className="primary">{t("Post", "Отправить")}</button>
                </form>
              )}
              {panel === "attachments" && edit && (
                <input
                  type="file"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f)
                      run(async () => {
                        const data = new FormData();
                        data.append("file", f);
                        await api(endpoint(panel), {
                          method: "POST",
                          body: data,
                        });
                        list(await api(endpoint(panel)));
                      });
                  }}
                />
              )}
            </section>
          )}
        </div>
      </main>
      {modal && (
        <Modal title={headings[modal]} close={() => show("")}>
          {notice && <p role="status">{notice}</p>}
          {modal === "search" && (
            <>
              <input
                autoFocus
                placeholder={headings.search}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {matches.map((p) => (
                <button key={p.id} onClick={() => pick(p)}>
                  <FileText />
                  {p.title}
                </button>
              ))}
              {query && !matches.length && (
                <p>{t("No matching pages", "Совпадений нет")}</p>
              )}
            </>
          )}
          {modal === "templates" &&
            templates.map(([title, html]) => (
              <button key={title} onClick={() => add(title, html)}>
                <Notebook />
                {title}
              </button>
            ))}
          {modal === "import" && (
            <>
              <p>
                {t(
                  "Choose Confluence HTML files or an HTML export ZIP. Up to 100 pages, 1.5 MB per page, 12 MB total. Attachments and macros are skipped.",
                  "Выберите HTML-файлы Confluence или ZIP с экспортом HTML. До 100 страниц, 1,5 МБ на страницу и 12 МБ всего. Вложения и макросы пропускаются.",
                )}
              </p>
              <input
                type="file"
                multiple
                accept=".html,.htm,.zip"
                disabled={busy}
                onChange={(e) => {
                  const files = Array.from(e.target.files || []);
                  e.target.value = "";
                  if (!files.length) return;
                  run(async () => {
                    if (!(await save())) return;
                    const entries = await confluence(files);
                    const seen = new Set<string>();
                    let detached = 0;
                    for (const entry of entries) {
                      if (entry.parent && !seen.has(entry.parent)) detached++;
                      seen.add(entry.key);
                    }
                    const warning = detached
                      ? "\n\n" + t(
                          "Missing or circular parent links. Pages that will move to the top level: ",
                          "Родитель не найден или есть цикл. На верхний уровень попадёт страниц: ",
                        ) + detached
                      : "";
                    if (
                      !confirm(
                        t("Create pages", "Создать страницы") +
                          " (" +
                          entries.length +
                          ")?" + warning,
                      )
                    )
                      return;
                    const made = new Map<string, string>();
                    try {
                      for (const entry of entries) {
                        const p = await create(
                          entry.title,
                          entry.contentHtml,
                          made.get(entry.parent || ""),
                        );
                        made.set(entry.key, p.id);
                        setPages((prev) => [...prev, p]);
                      }
                    } catch {
                      notify(
                        t(
                          "Import stopped. Pages created: ",
                          "Импорт остановлен. Создано страниц: ",
                        ) + made.size,
                      );
                      return;
                    }
                    show("");
                    menu(false);
                    await open([...made.values()][0]);
                    notify(
                      t("Imported pages: ", "Импортировано страниц: ") +
                        made.size,
                    );
                  });
                }}
              />
            </>
          )}
          {(modal === "space" || modal === "settings") && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                navigate(async () => {
                  if (modal === "space") {
                    const s = await send("/spaces", data);
                    setSpaces((a) => [...a, s]);
                    await choose(s);
                  } else {
                    await send("/spaces/" + space?.id, data, "PATCH");
                    const s = { ...space!, name: String(data.name) };
                    setSpaces((a) => a.map((x) => (x.id === s.id ? s : x)));
                    setSpace(s);
                  }
                });
              }}
            >
              <label>
                {t("Name", "Название")}
                <input
                  autoFocus
                  required
                  minLength={2}
                  maxLength={120}
                  name="name"
                  defaultValue={modal === "settings" ? space?.name : ""}
                />
              </label>
              {modal === "space" && (
                <label>
                  {t("Key", "Ключ")}
                  <input
                    required
                    name="key"
                    pattern="[A-Z0-9_\-]{2,20}"
                    placeholder="TEAM"
                    onChange={(e) =>
                      (e.target.value = e.target.value.toUpperCase())
                    }
                  />
                </label>
              )}
              <button className="primary">{t("Save", "Сохранить")}</button>
            </form>
          )}
          {modal === "password" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const data = Object.fromEntries(new FormData(e.currentTarget));
                run(async () => {
                  await send("/auth/password", data);
                  show("");
                  notify(t("Password updated", "Пароль изменён"));
                });
              }}
            >
              <label>
                {t("Current password", "Текущий пароль")}
                <input
                  type="password"
                  name="current"
                  required
                  autoComplete="current-password"
                />
              </label>
              <label>
                {t(
                  "New password (14+ characters)",
                  "Новый пароль (от 14 символов)",
                )}
                <input
                  type="password"
                  name="password"
                  minLength={14}
                  maxLength={128}
                  required
                  autoComplete="new-password"
                />
              </label>
              <button className="primary">{headings.password}</button>
            </form>
          )}
          {modal === "members" && (
            <>
              {members.map((m) => (
                <p key={m.id}>
                  {m.display_name} · {m.email} · {m.role}
                </p>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const data = Object.fromEntries(
                    [...new FormData(form)].filter(([, v]) => v),
                  );
                  run(async () => {
                    const url = "/spaces/" + space?.id + "/members";
                    await send(url, data, "PUT");
                    roster(await api(url));
                    form.reset();
                  });
                }}
              >
                <label>
                  Email
                  <input type="email" name="email" required />
                </label>
                <select aria-label={t("Role", "Роль")} name="role">
                  <option value="viewer">{t("Viewer", "Читатель")}</option>
                  <option value="editor">{t("Editor", "Редактор")}</option>
                  <option value="admin">
                    {t("Space admin", "Администратор пространства")}
                  </option>
                  <option value="remove">
                    {t("Remove access", "Отозвать доступ")}
                  </option>
                </select>
                {admin && (
                  <details>
                    <summary>
                      {t("Create a new account", "Создать учётную запись")}
                    </summary>
                    <input name="name" placeholder={t("Name", "Имя")} />
                    <input
                      autoComplete="new-password"
                      type="password"
                      name="password"
                      minLength={14}
                      placeholder={t(
                        "Password (14+ characters)",
                        "Пароль (от 14 символов)",
                      )}
                    />
                  </details>
                )}
                <button className="primary">{t("Apply", "Применить")}</button>
              </form>
            </>
          )}
        </Modal>
      )}
    </div>
  );
  async function write(
    p: Page,
    title: string,
    contentHtml: string,
    status: string,
  ) {
    const updated = await send(
      "/pages/" + p.id,
      { title, contentHtml, status, baseUpdatedAt: p.updated_at },
      "PUT",
    );
    update(updated);
    return updated;
  }
  function move(p: Page, status: string) {
    run(async () => {
      const current = await api("/pages/" + p.id);
      const updated = await write(
        p,
        current.title,
        current.content_html,
        status,
      );
      if (p.id === page?.id) apply(updated);
    });
  }
}
