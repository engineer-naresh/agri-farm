import { Router } from "express";
import { requireAuth, requireRole } from "../../shared/auth.middleware.js";
import {
  changePasswordController,
  googleAuthController,
  loginController,
  logoutController,
  meController,
  onboardingRoleController,
  registerController,
  resendOtpController,
  verifyOtpController,
} from "./auth.controller.js";

const authRouter: Router = Router();

authRouter.post("/register", registerController);
authRouter.post("/otp/verify", verifyOtpController);
authRouter.post("/otp/resend", resendOtpController);
authRouter.post("/onboarding", requireAuth, onboardingRoleController);
authRouter.post("/login", loginController);
authRouter.post("/google", googleAuthController);
authRouter.patch(
  "/password",
  requireAuth,
  requireRole("FARMER", "TECHNICIAN"),
  changePasswordController
);
authRouter.get("/me", requireAuth, meController);
authRouter.post("/logout", logoutController);

export { authRouter };
