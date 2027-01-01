import { db } from "./db.js";
import type { Request, Response, NextFunction } from "express";
import { SignJWT, jwtVerify } from "jose";
import { config } from "./config.js";
const key = new TextEncoder().encode(config.JWT_SECRET);
export type User = {
  version: number;
  id: string;
  email: string;
  displayName: string;
  systemRole: "user" | "admin";
};
declare global {
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}
export async function issueSession(res: Response, user: User) {
  const token = await new SignJWT(user)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(key);
  res.cookie("openknowledge_session", token, {
    httpOnly: true,
    secure: config.COOKIE_SECURE,
    sameSite: "lax",
    maxAge: 8 * 3600_000,
    path: "/",
  });
}
export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  try {
    const token = req.cookies?.openknowledge_session;
    if (token) {
      const claims = (await jwtVerify(token, key, { algorithms: ["HS256"] }))
        .payload as unknown as User;
      const current = await db.query(
        "SELECT system_role FROM users WHERE id=$1 AND session_version=$2 AND is_active",
        [claims.id, claims.version ?? 0],
      );
      if (current.rowCount)
        req.user = { ...claims, systemRole: current.rows[0].system_role };
    }
  } catch {}
  next();
}
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "Требуется вход" });
  next();
}
export function csrf(req: Request, res: Response, next: NextFunction) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  try {
    if (
      new URL(req.get("origin") || "").origin !==
      new URL(config.APP_ORIGIN).origin
    )
      return res.status(403).json({ error: "Недопустимый источник запроса" });
  } catch {
    return res.status(403).json({ error: "Отсутствует Origin" });
  }
  next();
}
