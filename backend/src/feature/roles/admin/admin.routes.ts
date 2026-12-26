import { Router } from "express";
import { requireAuth, requireRole } from "../../../shared/auth.middleware.js";
import {
  confirmAdminPayment,
  getAdminAnalytics,
  getAdminTechnicianDocumentFile,
  getAdminTechnicianPayoutQrFile,
  listAdminBookings,
  listAdminPayments,
  listAdminTechnicians,
  listAdminUsers,
  rejectAdminPayment,
  resolveBookingDispute,
  sendAdminPayout,
  toggleAdminUserActive,
  updateTechnicianStatus,
} from "./admin.controller.js";
import { updatePlatformPaymentSettings } from "../../payments/payment-settings.controller.js";

const adminRouter: Router = Router();

adminRouter.use(requireAuth, requireRole("ADMIN"));

adminRouter.get("/analytics", getAdminAnalytics);
adminRouter.get("/technicians", listAdminTechnicians);
adminRouter.get(
  "/technicians/:id/documents/:docId",
  getAdminTechnicianDocumentFile
);
adminRouter.get(
  "/technicians/:id/payout-qr",
  getAdminTechnicianPayoutQrFile
);
adminRouter.patch("/technicians/:id/status", updateTechnicianStatus);
adminRouter.get("/users", listAdminUsers);
adminRouter.patch("/users/:id/status", toggleAdminUserActive);
adminRouter.get("/bookings", listAdminBookings);
adminRouter.patch("/bookings/:id/resolve", resolveBookingDispute);
adminRouter.get("/payments", listAdminPayments);
adminRouter.patch("/payments/:id/confirm", confirmAdminPayment);
adminRouter.patch("/payments/:id/reject", rejectAdminPayment);
adminRouter.post("/payments/:id/payout", sendAdminPayout);
adminRouter.put("/payment-settings", updatePlatformPaymentSettings);

export { adminRouter };
