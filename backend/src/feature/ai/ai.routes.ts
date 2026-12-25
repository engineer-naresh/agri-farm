import express, { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  approveAiRequest,
  createAiRequest,
  getAiRequestById,
  listCrops,
  listMyAiRequests,
} from "./ai.controllers.js";

const aiRouter: Router = Router();

aiRouter.get("/crops", requireAuth, listCrops);
aiRouter.get("/requests", requireAuth, requireRole("FARMER"), listMyAiRequests);
aiRouter.get("/requests/:id", requireAuth, requireRole("FARMER"), getAiRequestById);
aiRouter.post(
  "/requests",
  express.json({ limit: "15mb" }),
  requireAuth,
  requireRole("FARMER"),
  createAiRequest
);
aiRouter.patch("/requests/:id/approve", requireAuth, requireRole("FARMER"), approveAiRequest);

export { aiRouter };
