import { Router } from "express";
import { requireAuth, requireRole } from "../../../shared/auth.middleware.js";
import {
  getTechnicianAvailability,
  getTechnicianDocumentFile,
  getTechnicianPayoutQrFile,
  getTechnicianProfile,
  saveTechnicianAvailability,
  submitTechnicianVerification,
  updateTechnicianProfile,
} from "./technician.controller.js";
import {
  confirmTechnicianPayout,
  disputeTechnicianPayout,
  listTechnicianPayouts,
} from "../../payments/payments.controller.js";

const technicianRouter: Router = Router();

technicianRouter.use(requireAuth, requireRole("TECHNICIAN"));
technicianRouter.get("/profile", getTechnicianProfile);
technicianRouter.put("/profile", updateTechnicianProfile);
technicianRouter.post("/verification", submitTechnicianVerification);
technicianRouter.get("/documents/:docId", getTechnicianDocumentFile);
technicianRouter.get("/payout-qr", getTechnicianPayoutQrFile);
technicianRouter.get("/payouts", listTechnicianPayouts);
technicianRouter.patch("/payouts/:id/confirm", confirmTechnicianPayout);
technicianRouter.patch("/payouts/:id/dispute", disputeTechnicianPayout);
technicianRouter.get("/availability", getTechnicianAvailability);
technicianRouter.put("/availability", saveTechnicianAvailability);

export { technicianRouter };
