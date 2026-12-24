import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { connectionDB } from "./config/index.js";
import { authRouter } from "./feature/auth/auth.routes.js";
import { adminRouter } from "./feature/roles/admin/admin.routes.js";
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from "./shared/auth.middleware.js";
import { env } from "./shared/env.js";

const app = express();

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use(cookieParser());

app.get("/api/v1/health", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok", env: env.NODE_ENV });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/admin", adminRouter);

app.get(
  "/api/v1/admin/ping",
  requireAuth,
  requireRole("ADMIN"),
  (req: AuthenticatedRequest, res: Response) => {
    res.status(200).json({
      ok: true,
      adminId: req.auth?.sub,
      email: req.auth?.email,
    });
  }
);

async function startServer(): Promise<void> {
  await connectionDB();
  app.listen(env.PORT, () => {
    console.log(`AgriFarm backend listening on http://localhost:${env.PORT}`);
  });
}

startServer().catch((error: unknown) => {
  console.error("Failed to start server:", error);
  process.exit(1);
});
