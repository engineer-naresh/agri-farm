import { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  getPlatformPaymentQrFile,
  getPlatformPaymentSettings,
} from "./payment-settings.controller.js";
import {
  getPaymentScreenshotFile,
  getPayoutScreenshotFile,
  submitBookingPaymentProof,
} from "./payments.controller.js";

const paymentsRouter: Router = Router();

paymentsRouter.get("/payment-settings", requireAuth, getPlatformPaymentSettings);
paymentsRouter.get("/payment-settings/qr", requireAuth, getPlatformPaymentQrFile);

paymentsRouter.post(
  "/bookings/:id/payments",
  requireAuth,
  requireRole("FARMER"),
  submitBookingPaymentProof
);

paymentsRouter.get("/payments/:id/screenshot", requireAuth, getPaymentScreenshotFile);
paymentsRouter.get("/payouts/:id/screenshot", requireAuth, getPayoutScreenshotFile);

export { paymentsRouter };
