import { Router } from "express";
import { hash, verify } from "@node-rs/argon2";
import { z } from "zod";
import { clean } from "./clean.js";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdir, unlink } from "node:fs/promises";
import { resolve } from "node:path";
import { db, tx } from "./db.js";
import { config } from "./config.js";
import { issueSession, requireAuth } from "./auth.js";
import { canEditPage, canReadPage, spaceAccess } from "./permissions.js";

export const api = Router();
const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const audit = (
  actor: string | undefined,
  action: string,
  type: string,
  id: unknown,
  req: any,
  metadata = {},
) =>
  db
    .query(
      "INSERT INTO audit_log(actor_id,action,entity_type,entity_id,metadata,ip) VALUES($1,$2,$3,$4,$5,$6)",
      [actor, action, type, id ?? null, metadata, req.ip],
    )
    .catch(console.error);

api.post("/auth/login", async (req, res) => {
  const p = z
    .object({ email: z.string().email(), password: z.string().min(1).max(200) })
    .safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Проверьте данные" });
  const q = await db.query(
    "SELECT id,email,display_name,password_hash,system_role,session_version FROM users WHERE email=lower($1) AND is_active",
    [p.data.email],
  );
  const u = q.rows[0];
  if (!u || !(await verify(u.password_hash, p.data.password))) {
    await audit(u?.id, "login_failed", "session", null, req);
    return res.status(401).json({ error: "Неверная почта или пароль" });
  }
  const user = {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    systemRole: u.system_role,
    version: u.session_version,
  };
  await issueSession(res, user);
  await audit(u.id, "login", "session", null, req);
  res.json({ user });
});
api.post("/auth/logout", requireAuth, async (req, res) => {
  res.clearCookie("openknowledge_session", { path: "/" });
  await audit(req.user!.id, "logout", "session", null, req);
  res.status(204).end();
});
api.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

api.get("/spaces", requireAuth, async (req, res) => {
  const q = await db.query(
    `SELECT DISTINCT s.*,COALESCE(sp.role,CASE WHEN s.visibility='company' THEN 'viewer' END) role FROM spaces s LEFT JOIN space_permissions sp ON sp.space_id=s.id AND sp.principal_type='user' AND sp.principal_id=$1 WHERE $2 OR s.visibility='company' OR sp.role IS NOT NULL ORDER BY s.name`,
    [req.user!.id, req.user!.systemRole === "admin"],
  );
  res.json(q.rows);
});
api.post("/spaces", requireAuth, async (req, res) => {
  if (req.user!.systemRole !== "admin")
    return res.status(403).json({
      error: "Создавать пространства может только системный администратор",
    });
  const p = z
    .object({
      key: z.string().regex(/^[A-Z0-9_-]{2,20}$/),
      name: z.string().trim().min(2).max(120),
      description: z.string().max(1000).default(""),
    })
    .safeParse(req.body);
  if (!p.success)
    return res.status(400).json({ error: "Некорректное пространство" });
  const row = await tx(async (c) => {
    const s = (
      await c.query(
        "INSERT INTO spaces(key,name,description,created_by) VALUES($1,$2,$3,$4) RETURNING *",
        [p.data.key, p.data.name, p.data.description, req.user!.id],
      )
    ).rows[0];
    await c.query(
      `INSERT INTO space_permissions(space_id,principal_type,principal_id,role) VALUES($1,'user',$2,'admin')`,
      [s.id, req.user!.id],
    );
    return s;
  });
  await audit(req.user!.id, "create", "space", row.id, req);
  res.status(201).json(row);
});
api.get(
  "/spaces/:spaceId/pages",
  requireAuth,
  spaceAccess("viewer"),
  async (req, res) => {
    const q = await db.query(
      `SELECT p.id,p.space_id,p.parent_id,p.title,p.status,p.position,p.is_template,p.updated_at,u.display_name updated_by_name FROM pages p JOIN users u ON u.id=p.updated_by WHERE p.space_id=$1 AND p.deleted_at IS NULL ORDER BY p.position,p.title`,
      [req.params.spaceId],
    );
    res.json(q.rows);
  },
);
api.post(
  "/spaces/:spaceId/pages",
  requireAuth,
  spaceAccess("editor"),
  async (req, res) => {
    const p = z
      .object({
        title: z.string().trim().min(1).max(240),
        parentId: z.string().uuid().nullable().default(null),
        contentHtml: z.string().max(1500000).optional(),
        templateId: z.string().uuid().optional(),
      })
      .safeParse(req.body);
    if (!p.success)
      return res.status(400).json({ error: "Некорректная страница" });
    if (
      p.data.parentId &&
      !(
        await db.query(
          "SELECT 1 FROM pages WHERE id=$1 AND space_id=$2 AND deleted_at IS NULL",
          [p.data.parentId, req.params.spaceId],
        )
      ).rowCount
    )
      return res.status(400).end();
    let content = clean(p.data.contentHtml ?? "<p></p>");
    if (p.data.templateId) {
      const t = await db.query(
        "SELECT content_html FROM pages WHERE id=$1 AND is_template AND space_id=$2",
        [p.data.templateId, req.params.spaceId],
      );
      if (t.rows[0]) content = t.rows[0].content_html;
    }
    const q = await db.query(
      `INSERT INTO pages(space_id,parent_id,title,content_html,plain_text,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING *`,
      [
        req.params.spaceId,
        p.data.parentId,
        p.data.title,
        content,
        text(content),
        req.user!.id,
      ],
    );
    await audit(req.user!.id, "create", "page", q.rows[0].id, req);
    res.status(201).json(q.rows[0]);
  },
);
api.get("/pages/:pageId", requireAuth, async (req, res) => {
  if (
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.status(403).json({ error: "Нет доступа" });
  const q = await db.query(
    `SELECT p.*,u.display_name updated_by_name,COALESCE(json_agg(json_build_object('id',t.id,'name',t.name,'color',t.color)) FILTER(WHERE t.id IS NOT NULL),'[]') tags FROM pages p JOIN users u ON u.id=p.updated_by LEFT JOIN page_tags pt ON pt.page_id=p.id LEFT JOIN tags t ON t.id=pt.tag_id WHERE p.id=$1 AND p.deleted_at IS NULL GROUP BY p.id,u.display_name`,
    [req.params.pageId],
  );
  if (!q.rows[0]) return res.status(404).json({ error: "Страница не найдена" });
  res.json(q.rows[0]);
});
api.put("/pages/:pageId", requireAuth, async (req, res) => {
  const p = z
    .object({
      title: z.string().trim().min(1).max(240),
      contentHtml: z.string().max(2_000_000),
      status: z.enum(["draft", "review", "current", "archived"]),
      baseUpdatedAt: z.string().datetime().optional(),
    })
    .safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Некорректные данные" });
  const page = await db.query(
    "SELECT space_id,updated_at FROM pages WHERE id=$1 AND deleted_at IS NULL",
    [req.params.pageId],
  );
  if (!page.rows[0])
    return res.status(404).json({ error: "Страница не найдена" });
  if (
    !(await canEditPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.status(403).end();
  const html = clean(p.data.contentHtml);
  const row = await tx(async (c) => {
    const current = (
      await c.query(
        "SELECT updated_at FROM pages WHERE id=$1 AND deleted_at IS NULL FOR UPDATE",
        [req.params.pageId],
      )
    ).rows[0];
    if (
      !current ||
      !p.data.baseUpdatedAt ||
      current.updated_at.getTime() !== Date.parse(p.data.baseUpdatedAt)
    )
      return null;
    const v = (
      await c.query(
        "SELECT COALESCE(max(version_no),0)+1 n FROM page_versions WHERE page_id=$1",
        [req.params.pageId],
      )
    ).rows[0].n;
    await c.query(
      `INSERT INTO page_versions(page_id,version_no,title,content_html,status,author_id) SELECT id,$2,title,content_html,status,$3 FROM pages WHERE id=$1`,
      [req.params.pageId, v, req.user!.id],
    );
    return (
      await c.query(
        "UPDATE pages SET title=$2,content_html=$3,plain_text=$4,status=$5,updated_by=$6,updated_at=GREATEST(clock_timestamp(),updated_at+interval '1 millisecond') WHERE id=$1 RETURNING *",
        [
          req.params.pageId,
          p.data.title,
          html,
          text(html),
          p.data.status,
          req.user!.id,
        ],
      )
    ).rows[0];
  });
  if (!row) return res.status(409).json({ error: "Version conflict" });
  await audit(req.user!.id, "update", "page", req.params.pageId, req);
  req.app.get("io").to(`page:${req.params.pageId}`).emit("page:updated", {
    pageId: req.params.pageId,
    updatedAt: row.updated_at,
    user: req.user!.displayName,
  });
  res.json(row);
});
api.delete("/pages/:pageId", requireAuth, async (req, res) => {
  const q = await db.query(
    `UPDATE pages p SET deleted_at=now() FROM space_permissions sp WHERE p.id=$1 AND sp.space_id=p.space_id AND sp.principal_type='user' AND sp.principal_id=$2 AND sp.role='admin' RETURNING p.id`,
    [req.params.pageId, req.user!.id],
  );
  if (!q.rowCount && req.user!.systemRole !== "admin")
    return res.status(403).json({ error: "Недостаточно прав" });
  if (!q.rowCount)
    await db.query("UPDATE pages SET deleted_at=now() WHERE id=$1", [
      req.params.pageId,
    ]);
  await audit(req.user!.id, "delete", "page", req.params.pageId, req);
  res.status(204).end();
});
api.get("/pages/:pageId/versions", requireAuth, async (req, res) => {
  if (
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.status(403).end();
  res.json(
    (
      await db.query(
        `SELECT v.id,v.version_no,v.title,v.status,v.created_at,u.display_name author FROM page_versions v JOIN users u ON u.id=v.author_id WHERE page_id=$1 ORDER BY version_no DESC`,
        [req.params.pageId],
      )
    ).rows,
  );
});
api.get("/versions/:versionId", requireAuth, async (req, res) => {
  const q = await db.query(
    "SELECT v.*,p.id page_id FROM page_versions v JOIN pages p ON p.id=v.page_id WHERE v.id=$1",
    [req.params.versionId],
  );
  if (
    !q.rows[0] ||
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      q.rows[0].page_id,
    ))
  )
    return res.status(403).end();
  res.json(q.rows[0]);
});
api.post("/pages/:pageId/restore/:versionId", requireAuth, async (req, res) => {
  const q = await db.query(
    `UPDATE pages p SET title=v.title,content_html=v.content_html,plain_text=regexp_replace(v.content_html,'<[^>]+>',' ','g'),status=v.status,updated_by=$3,updated_at=now() FROM page_versions v,space_permissions sp WHERE p.id=$1 AND v.id=$2 AND v.page_id=p.id AND sp.space_id=p.space_id AND sp.principal_id=$3 AND sp.role IN('editor','admin') RETURNING p.*`,
    [req.params.pageId, req.params.versionId, req.user!.id],
  );
  if (!q.rows[0]) return res.status(403).json({ error: "Нет доступа" });
  await audit(req.user!.id, "restore", "page", req.params.pageId, req, {
    versionId: req.params.versionId,
  });
  res.json(q.rows[0]);
});

api.get("/pages/:pageId/comments", requireAuth, async (req, res) => {
  if (
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.status(403).end();
  res.json(
    (
      await db.query(
        `SELECT c.*,u.display_name author FROM comments c JOIN users u ON u.id=c.author_id WHERE page_id=$1 ORDER BY created_at`,
        [req.params.pageId],
      )
    ).rows,
  );
});
api.post("/pages/:pageId/comments", requireAuth, async (req, res) => {
  if (
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.status(403).end();
  const p = z
    .object({
      body: z.string().trim().min(1).max(5000),
      selectionText: z.string().max(500).nullable().default(null),
    })
    .safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Комментарий пуст" });
  const row = (
    await db.query(
      "INSERT INTO comments(page_id,author_id,body,selection_text) VALUES($1,$2,$3,$4) RETURNING *",
      [req.params.pageId, req.user!.id, p.data.body, p.data.selectionText],
    )
  ).rows[0];
  const emails = [...p.data.body.matchAll(/@([\w.+-]+@[\w.-]+\.[A-Za-z]{2,})/g)]
    .map((m) => m[1]?.toLowerCase())
    .filter(Boolean);
  if (emails.length)
    await db.query(
      `INSERT INTO notifications(user_id,type,title,body,page_id) SELECT id,'mention','Mention',left($2,240), $1 FROM users WHERE email=ANY($3) AND id<>$4 AND EXISTS(SELECT 1 FROM pages p JOIN space_permissions sp ON sp.space_id=p.space_id WHERE p.id=$1 AND sp.principal_type='user' AND sp.principal_id=users.id)`,
      [req.params.pageId, p.data.body, emails, req.user!.id],
    );
  await audit(req.user!.id, "comment", "page", req.params.pageId, req);
  req.app
    .get("io")
    .to(`page:${req.params.pageId}`)
    .emit("comment:created", row);
  res.status(201).json(row);
});
api.get("/notifications", requireAuth, async (req, res) =>
  res.json(
    (
      await db.query(
        "SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100",
        [req.user!.id],
      )
    ).rows,
  ),
);
api.post("/notifications/:id/read", requireAuth, async (req, res) => {
  await db.query(
    "UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2",
    [req.params.id, req.user!.id],
  );
  res.status(204).end();
});
api.get("/search", requireAuth, async (req, res) => {
  const p = z
    .object({
      q: z.string().trim().min(2).max(200),
      spaceId: z.string().uuid().optional(),
      status: z.enum(["draft", "review", "current", "archived"]).optional(),
    })
    .safeParse(req.query);
  if (!p.success)
    return res.status(400).json({ error: "Введите минимум 2 символа" });
  const q = await db.query(
    `SELECT p.id,p.title,p.status,p.space_id,s.name space_name,ts_headline('russian',p.plain_text,websearch_to_tsquery('russian',$1),'MaxWords=24') excerpt FROM pages p JOIN spaces s ON s.id=p.space_id LEFT JOIN space_permissions sp ON sp.space_id=s.id AND sp.principal_type='user' AND sp.principal_id=$2 WHERE p.deleted_at IS NULL AND ($3::uuid IS NULL OR p.space_id=$3) AND ($4::text IS NULL OR p.status=$4) AND p.search_vector @@ websearch_to_tsquery('russian',$1) AND ($5 OR s.visibility='company' OR sp.role IS NOT NULL) ORDER BY ts_rank(p.search_vector,websearch_to_tsquery('russian',$1)) DESC LIMIT 50`,
    [
      p.data.q,
      req.user!.id,
      p.data.spaceId || null,
      p.data.status || null,
      req.user!.systemRole === "admin",
    ],
  );
  res.json(q.rows);
});
api.get("/pages/:pageId/export/:format", requireAuth, async (req, res) => {
  if (
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.status(403).end();
  const p = (
    await db.query("SELECT title,content_html FROM pages WHERE id=$1", [
      req.params.pageId,
    ])
  ).rows[0];
  if (!p) return res.status(404).end();
  const safeTitle = clean(
    String(p.title)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;"),
  );
  const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title></head><body><h1>${safeTitle}</h1>${p.content_html}</body></html>`;
  const isWord = req.params.format === "doc";
  res
    .type(isWord ? "application/msword" : "text/html")
    .attachment(
      `${p.title.replace(/[^\p{L}\p{N}_-]+/gu, "_")}.${isWord ? "doc" : "html"}`,
    )
    .send(doc);
});

await mkdir(config.UPLOAD_DIR, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: config.UPLOAD_DIR,
    filename: (_r, _f, cb) => cb(null, randomUUID()),
  }),
  limits: { fileSize: config.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (_r, f, cb) =>
    cb(
      null,
      ![
        "application/x-msdownload",
        "application/x-sh",
        "text/x-shellscript",
      ].includes(f.mimetype),
    ),
});
api.post(
  "/pages/:pageId/attachments",
  requireAuth,
  async (req, res, next) => {
    if (
      await canEditPage(
        req.user!.id,
        req.user!.systemRole === "admin",
        req.params.pageId,
      )
    )
      next();
    else res.sendStatus(403);
  },
  upload.single("file"),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Файл не выбран" });
    if (
      !(await canEditPage(
        req.user!.id,
        req.user!.systemRole === "admin",
        req.params.pageId,
      ))
    ) {
      await unlink(req.file.path);
      return res.status(403).end();
    }
    const row = (
      await db.query(
        "INSERT INTO attachments(page_id,uploaded_by,original_name,stored_name,mime_type,size_bytes) VALUES($1,$2,$3,$4,$5,$6) RETURNING *",
        [
          req.params.pageId,
          req.user!.id,
          req.file.originalname,
          req.file.filename,
          req.file.mimetype,
          req.file.size,
        ],
      )
    ).rows[0];
    await audit(req.user!.id, "upload", "attachment", row.id, req, {
      pageId: req.params.pageId,
      size: req.file.size,
    });
    res.status(201).json({ id: row.id, original_name: row.original_name });
  },
);
api.get("/attachments/:id", requireAuth, async (req, res) => {
  const q = await db.query(
    "SELECT a.*,p.id page_id FROM attachments a JOIN pages p ON p.id=a.page_id WHERE a.id=$1",
    [req.params.id],
  );
  const a = q.rows[0];
  if (
    !a ||
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      a.page_id,
    ))
  )
    return res.status(403).end();
  res
    .type(a.mime_type)
    .download(resolve(config.UPLOAD_DIR, a.stored_name), a.original_name);
});

api.get("/admin/users", requireAuth, async (req, res) => {
  if (req.user!.systemRole !== "admin") return res.status(403).end();
  res.json(
    (
      await db.query(
        "SELECT id,email,display_name,system_role,is_active,created_at FROM users ORDER BY display_name",
      )
    ).rows,
  );
});
api.get("/admin/audit", requireAuth, async (req, res) => {
  if (req.user!.systemRole !== "admin") return res.status(403).end();
  res.json(
    (
      await db.query(
        `SELECT a.*,u.display_name actor FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 500`,
      )
    ).rows,
  );
});
api.get("/pages/:pageId/attachments", requireAuth, async (req, res) => {
  if (
    !(await canReadPage(
      req.user!.id,
      req.user!.systemRole === "admin",
      req.params.pageId,
    ))
  )
    return res.sendStatus(403);
  res.json(
    (
      await db.query(
        "SELECT id,original_name,size_bytes FROM attachments WHERE page_id=$1 ORDER BY created_at",
        [req.params.pageId],
      )
    ).rows,
  );
});
api.get(
  "/spaces/:spaceId/members",
  requireAuth,
  spaceAccess("admin"),
  async (req, res) => {
    res.json(
      (
        await db.query(
          "SELECT u.id,u.email,u.display_name,sp.role,u.system_role FROM space_permissions sp JOIN users u ON u.id=sp.principal_id WHERE sp.principal_type='user' AND sp.space_id=$1 ORDER BY display_name",
          [req.params.spaceId],
        )
      ).rows,
    );
  },
);
api.put(
  "/spaces/:spaceId/members",
  requireAuth,
  spaceAccess("admin"),
  async (req, res) => {
    const input = z
      .object({
        email: z.string().trim().email().max(254).toLowerCase(),
        role: z.enum(["viewer", "editor", "admin", "remove"]),
        name: z.string().trim().min(1).max(120).optional(),
        password: z.string().min(14).max(128).optional(),
      })
      .safeParse(req.body);
    if (!input.success) return res.sendStatus(400);
    const { email, role, name, password } = input.data;
    let memberId: string | undefined;
    const result = await tx(async (c) => {
      let target = (
        await c.query("SELECT id,system_role FROM users WHERE email=$1", [
          email,
        ])
      ).rows[0];
      if (
        !target &&
        role !== "remove" &&
        name &&
        password &&
        req.user!.systemRole === "admin"
      ) {
        target = (
          await c.query(
            "INSERT INTO users(email,display_name,password_hash) VALUES($1,$2,$3) RETURNING id,system_role",
            [email, name, await hash(password)],
          )
        ).rows[0];
      }
      if (!target) return 404;
      if (target.id === req.user!.id || target.system_role === "admin")
        return 403;
      memberId = target.id;
      if (role === "remove")
        await c.query(
          "DELETE FROM space_permissions WHERE space_id=$1 AND principal_type='user' AND principal_id=$2",
          [req.params.spaceId, target.id],
        );
      else
        await c.query(
          "INSERT INTO space_permissions(space_id,principal_type,principal_id,role) VALUES($1,'user',$2,$3) ON CONFLICT(space_id,principal_type,principal_id) DO UPDATE SET role=excluded.role",
          [req.params.spaceId, target.id, role],
        );
      return 204;
    });
    if (result === 204) {
      await audit(
        req.user!.id,
        "membership",
        "space",
        req.params.spaceId,
        req,
        { role },
      );
      req.app
        .get("io")
        .in("user:" + memberId)
        .disconnectSockets(true);
    }
    res.sendStatus(result);
  },
);
api.patch(
  "/spaces/:spaceId",
  requireAuth,
  spaceAccess("admin"),
  async (req, res) => {
    const parsed = z.string().trim().min(2).max(120).safeParse(req.body?.name);
    if (!parsed.success) return res.sendStatus(400);
    await db.query("UPDATE spaces SET name=$2,updated_at=now() WHERE id=$1", [
      req.params.spaceId,
      parsed.data,
    ]);
    res.sendStatus(204);
  },
);
api.post("/auth/password", requireAuth, async (req, res) => {
  const parsed = z
    .object({
      current: z.string().min(1).max(200),
      password: z.string().min(14).max(128),
    })
    .safeParse(req.body);
  if (!parsed.success) return res.sendStatus(400);
  const id = req.user!.id;
  const account = (
    await db.query(
      "SELECT password_hash FROM users WHERE id=$1 AND is_active",
      [id],
    )
  ).rows[0];
  if (!account || !(await verify(account.password_hash, parsed.data.current)))
    return res.sendStatus(403);
  const updated = await db.query(
    "UPDATE users SET password_hash=$2,session_version=session_version+1 WHERE id=$1 AND password_hash=$3 RETURNING session_version",
    [id, await hash(parsed.data.password), account.password_hash],
  );
  if (!updated.rowCount) return res.sendStatus(409);
  req.app
    .get("io")
    .in("user:" + id)
    .disconnectSockets(true);
  const { email, displayName, systemRole } = req.user!;
  await issueSession(res, {
    id,
    email,
    displayName,
    systemRole,
    version: updated.rows[0].session_version,
  });
  await audit(id, "password_changed", "user", id, req);
  res.status(204).end();
});
