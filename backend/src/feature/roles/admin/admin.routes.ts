import { Router } from "express";
import { requireAuth, requireRole } from "../../../shared/auth.middleware.js";
import {
  getAdminAnalytics,
  getAdminTechnicianDocumentFile,
  listAdminBookings,
  listAdminPayments,
  listAdminTechnicians,
  listAdminUsers,
  resolveBookingDispute,
  toggleAdminUserActive,
  updateTechnicianStatus,
  verifyQrPayment,
} from "./admin.controller.js";

const adminRouter: Router = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.get("/analytics", getAdminAnalytics);
adminRouter.get("/technicians", listAdminTechnicians);
adminRouter.get(
  "/technicians/:id/documents/:docId",
  getAdminTechnicianDocumentFile
);
adminRouter.patch("/technicians/:id/status", updateTechnicianStatus);
adminRouter.get("/users", listAdminUsers);
adminRouter.patch("/users/:id/status", toggleAdminUserActive);
adminRouter.get("/bookings", listAdminBookings);
adminRouter.patch("/bookings/:id/resolve", resolveBookingDispute);
adminRouter.get("/payments", listAdminPayments);
adminRouter.patch("/payments/:id/verify-qr", verifyQrPayment);

export { adminRouter };
