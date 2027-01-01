import http from "node:http";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { Server } from "socket.io";
import { config } from "./config.js";
import { optionalAuth, csrf } from "./auth.js";
import { api } from "./routes.js";
import { db } from "./db.js";
import { canReadPage } from "./permissions.js";
const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: config.APP_ORIGIN, credentials: true },
});
app.set("io", io);
app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin: config.APP_ORIGIN, credentials: true }));
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());
app.use(optionalAuth);
app.use(csrf);
app.use(
  ["/api/auth/login", "/api/auth/password"],
  rateLimit({
    windowMs: 15 * 60_000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
  }),
);
app.use("/api", api);
app.get("/health", async (_req, res) => {
  try {
    await db.query("SELECT 1");
    res.json({ status: "ok" });
  } catch {
    res.status(503).json({ status: "unavailable" });
  }
});
io.use(async (socket, next) => {
  try {
    const cookie = socket.handshake.headers.cookie || "";
    const response: any = { cookie: () => {} };
    const request: any = {
      cookies: Object.fromEntries(
        cookie.split(";").map((x) => x.trim().split("=")),
      ),
      headers: socket.handshake.headers,
    };
    await optionalAuth(request, response, () => {});
    if (!request.user) return next(new Error("unauthorized"));
    socket.data.user = request.user;
    next();
  } catch {
    next(new Error("unauthorized"));
  }
});
io.on("connection", (socket) => {
  socket.join("user:" + socket.data.user.id);
  socket.on("page:join", async (pageId: string) => {
    if (
      typeof pageId !== "string" ||
      !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pageId)
    )
      return;
    const user = socket.data.user;
    if (await canReadPage(user.id, user.systemRole === "admin", pageId)) {
      socket.join(`page:${pageId}`);
      io.to(`page:${pageId}`).emit("presence", {
        userId: user.id,
        name: user.displayName,
        state: "joined",
      });
    }
  });
  socket.on("page:leave", (pageId: string) => {
    if (typeof pageId !== "string" || !socket.rooms.has(`page:${pageId}`))
      return;
    socket.leave(`page:${pageId}`);
    io.to(`page:${pageId}`).emit("presence", {
      userId: socket.data.user.id,
      name: socket.data.user.displayName,
      state: "left",
    });
  });
});
app.use((_req, res) => res.status(404).json({ error: "Маршрут не найден" }));
app.use((err: any, _req: any, res: any, _next: any) => {
  console.error("Request failed", err?.name);
  res.status(err?.code === "LIMIT_FILE_SIZE" ? 413 : 500).json({
    error:
      err?.code === "LIMIT_FILE_SIZE"
        ? "Файл слишком большой"
        : "Внутренняя ошибка",
  });
});
server.listen(config.PORT, process.env.HOST || "127.0.0.1", () =>
  console.log(`API listening on ${config.PORT}`),
);
