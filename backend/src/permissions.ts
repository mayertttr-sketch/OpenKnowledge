import type { Request, Response, NextFunction } from "express";
import { db } from "./db.js";
const rank = { viewer: 1, editor: 2, admin: 3 } as const;
export function spaceAccess(required: keyof typeof rank) {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (req.user?.systemRole === "admin") return next();
    const id = req.params.spaceId || req.body.spaceId;
    const q = await db.query(
      `SELECT sp.role FROM space_permissions sp WHERE sp.space_id=$1 AND ((sp.principal_type='user' AND sp.principal_id=$2) OR (sp.principal_type='group' AND sp.principal_id IN (SELECT group_id FROM group_members WHERE user_id=$2)) OR sp.principal_type='company') ORDER BY CASE sp.role WHEN 'admin' THEN 3 WHEN 'editor' THEN 2 ELSE 1 END DESC LIMIT 1`,
      [id, req.user!.id],
    );
    const role = q.rows[0]?.role as keyof typeof rank | undefined;
    if (!role || rank[role] < rank[required])
      return res.status(403).json({ error: "Недостаточно прав" });
    next();
  };
}
export async function canReadPage(
  userId: string,
  isAdmin: boolean,
  pageId: unknown,
) {
  if (isAdmin) return true;
  const q = await db.query(
    `SELECT 1 FROM pages p JOIN spaces s ON s.id=p.space_id LEFT JOIN space_permissions sp ON sp.space_id=p.space_id WHERE p.id=$1 AND p.deleted_at IS NULL AND (s.visibility='company' OR (sp.principal_type='user' AND sp.principal_id=$2) OR (sp.principal_type='group' AND sp.principal_id IN(SELECT group_id FROM group_members WHERE user_id=$2))) LIMIT 1`,
    [pageId, userId],
  );
  return !!q.rowCount;
}
export async function canEditPage(
  userId: string,
  isAdmin: boolean,
  pageId: unknown,
) {
  if (isAdmin) return true;
  const q = await db.query(
    `SELECT 1 FROM pages p JOIN space_permissions sp ON sp.space_id=p.space_id WHERE p.id=$1 AND p.deleted_at IS NULL AND sp.role IN('editor','admin') AND ((sp.principal_type='user' AND sp.principal_id=$2) OR (sp.principal_type='group' AND sp.principal_id IN(SELECT group_id FROM group_members WHERE user_id=$2))) LIMIT 1`,
    [pageId, userId],
  );
  return !!q.rowCount;
}
