import { z } from "zod";
const bool = z
  .string()
  .default("false")
  .transform((v) => v === "true");
export const config = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z.string().url(),
    APP_ORIGIN: z.string().url(),
    JWT_SECRET: z.string().min(32),
    COOKIE_SECURE: bool,
    UPLOAD_DIR: z.string().default("./uploads"),
    MAX_UPLOAD_MB: z.coerce.number().min(1).max(100).default(25),
    ADMIN_EMAIL: z.string().email().optional(),
    ADMIN_NAME: z.string().trim().min(2).max(120).default("Администратор"),
    ADMIN_PASSWORD: z.string().min(12).optional(),
  })
  .parse(process.env);
