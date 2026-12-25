import { Router } from "express";
import { requireAuth, requireRole } from "../../../shared/auth.middleware.js";
import {
  getTechnicianAvailability,
  getTechnicianDocumentFile,
  getTechnicianProfile,
  saveTechnicianAvailability,
  submitTechnicianVerification,
  updateTechnicianProfile,
} from "./technician.controller.js";

const technicianRouter: Router = Router();

technicianRouter.use(requireAuth, requireRole("TECHNICIAN"));
technicianRouter.get("/profile", getTechnicianProfile);
technicianRouter.put("/profile", updateTechnicianProfile);
technicianRouter.post("/verification", submitTechnicianVerification);
technicianRouter.get("/documents/:docId", getTechnicianDocumentFile);
technicianRouter.get("/availability", getTechnicianAvailability);
technicianRouter.put("/availability", saveTechnicianAvailability);

export { technicianRouter };
