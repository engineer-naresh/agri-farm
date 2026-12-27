import express, { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  approveAiRequest,
  createAiRequest,
  deleteAiRequest,
  getAiRequestById,
  getAiRequestImageFile,
  listCrops,
  listMyAiRequests,
  postAiFollowUpMessage,
  speakAiText,
  transcribeAiAudio,
} from "./ai.controllers.js";

const aiRouter: Router = Router();

aiRouter.get("/crops", listCrops);
aiRouter.post(
  "/transcribe",
  express.json({ limit: "10mb" }),
  requireAuth,
  requireRole("FARMER"),
  transcribeAiAudio
);
aiRouter.post(
  "/speak",
  requireAuth,
  requireRole("FARMER"),
  speakAiText
);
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
aiRouter.post(
  "/requests/:id/messages",
  requireAuth,
  requireRole("FARMER"),
  postAiFollowUpMessage
);
aiRouter.patch("/requests/:id/approve", requireAuth, requireRole("FARMER"), approveAiRequest);
aiRouter.delete("/requests/:id", requireAuth, requireRole("FARMER", "ADMIN"), deleteAiRequest);

export { aiRouter };
