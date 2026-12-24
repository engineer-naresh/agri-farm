import { Router } from "express";
import { requireAuth } from "../../shared/auth.middleware.js";
import {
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
authRouter.get("/me", requireAuth, meController);
authRouter.post("/logout", logoutController);

export { authRouter };
