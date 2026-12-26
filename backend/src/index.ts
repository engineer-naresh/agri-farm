import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type Request, type Response } from "express";
import { connectionDB } from "./config/index.js";
import { aiRouter } from "./feature/ai/ai.routes.js";
import { authRouter } from "./feature/auth/auth.routes.js";
import { consultationRouter } from "./feature/consultation/consultation.routes.js";
import { farmerRouter } from "./feature/farmer/farmer.routes.js";
import { notificationsRouter } from "./feature/notifications/notifications.routes.js";
import { paymentsRouter } from "./feature/payments/payments.routes.js";
import { adminRouter } from "./feature/roles/admin/admin.routes.js";
import { technicianRouter } from "./feature/roles/technician/technician.routes.js";
import {
  requireAuth,
  requireRole,
  type AuthenticatedRequest,
} from "./shared/auth.middleware.js";
import { env } from "./shared/env.js";

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || origin === env.CLIENT_URL) {
        callback(null, true);
        return;
      }
      if (
        !env.IS_PRODUCTION &&
        /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+):3000$/.test(
          origin
        )
      ) {
        callback(null, true);
        return;
      }
      callback(new Error("CORS origin not allowed"));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "30mb" }));
app.use(cookieParser());

app.get("/api/v1/health", (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok", env: env.NODE_ENV });
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/admin", adminRouter);
app.use("/api/v1/farmer", farmerRouter);
app.use("/api/v1/technician", technicianRouter);
app.use("/api/v1/notifications", notificationsRouter);
app.use("/api/v1/ai", aiRouter);
app.use("/api/v1", paymentsRouter);
app.use("/api/v1", consultationRouter);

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
