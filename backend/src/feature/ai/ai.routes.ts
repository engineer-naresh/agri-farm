import express, { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  approveAiRequest,
  createAiRequest,
  getAiRequestById,
  getAiRequestImageFile,
  listCrops,
  listMyAiRequests,
} from "./ai.controllers.js";

const aiRouter: Router = Router();

aiRouter.get("/crops", requireAuth, listCrops);
aiRouter.get("/requests", requireAuth, requireRole("FARMER"), listMyAiRequests);
aiRouter.get("/requests/:id", requireAuth, requireRole("FARMER"), getAiRequestById);
aiRouter.get(
  "/requests/:id/images/:imageId",
  requireAuth,
  getAiRequestImageFile
);
aiRouter.post(
  "/requests",
  express.json({ limit: "30mb" }),
  requireAuth,
  requireRole("FARMER"),
  createAiRequest
);
aiRouter.patch("/requests/:id/approve", requireAuth, requireRole("FARMER"), approveAiRequest);

export { aiRouter };
