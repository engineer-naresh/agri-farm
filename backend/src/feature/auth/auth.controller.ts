import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import type { Request, Response } from "express";
import { OAuth2Client } from "google-auth-library";
import { Op } from "sequelize";
import { PhoneOtp } from "./phoneOtp.model.js";
import { User, type UserRole } from "./user.model.js";
import {
  clearSessionCookie,
  setSessionCookie,
  signSessionToken,
  type AuthenticatedRequest,
} from "../../shared/auth.middleware.js";
import { env } from "../../shared/env.js";

const GMAIL_REGEX = /^[^\s@]+@gmail\.com$/i;
const NEPAL_PHONE_REGEX = /^\+977-?\d{10}$/;
const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

const googleOAuthClient = new OAuth2Client(
  env.GOOGLE_CLIENT_ID,
  env.GOOGLE_CLIENT_SECRET,
  "postmessage"
);

function serializeUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? null,
    phoneVerifiedAt: user.phoneVerifiedAt ?? null,
    avatarUrl: user.avatarUrl ?? null,
  };
}

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("977") && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+977${digits}`;
  }
  return raw.replace(/\s+/g, "");
}

function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

async function createOtpChallenge(userId: string, phone: string): Promise<string> {
  const code = generateOtpCode();
  const codeHash = await bcrypt.hash(code, 10);
  await PhoneOtp.create({
    userId,
    phone,
    codeHash,
    purpose: "SIGNUP_VERIFY",
    expiresAt: new Date(Date.now() + OTP_TTL_MS),
    attemptCount: 0,
  });

  if (!env.IS_PRODUCTION) {
    console.log(`[DEV OTP] phone=${phone} code=${code} (expires in 10m)`);
  }
  return code;
}

export async function registerController(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const body = req.body as
      | { email?: unknown; password?: unknown; phone?: unknown; name?: unknown; role?: unknown }
      | undefined;

    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const rawPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
    const requestedRole = typeof body?.role === "string" ? body.role.toUpperCase() : "FARMER";

    if (!email || !GMAIL_REGEX.test(email)) {
      res.status(400).json({ message: "Only @gmail.com email addresses are allowed." });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ message: "Password must be at least 8 characters long." });
      return;
    }
    if (!NEPAL_PHONE_REGEX.test(rawPhone.replace(/\s+/g, ""))) {
      res.status(400).json({ message: "Enter a valid Nepal phone number (+977-XXXXXXXXXX)." });
      return;
    }
    if (requestedRole === "ADMIN") {
      res.status(403).json({ message: "ADMIN accounts cannot be registered publicly." });
      return;
    }

    const role: UserRole = requestedRole === "TECHNICIAN" ? "TECHNICIAN" : "FARMER";
    const phone = normalizePhone(rawPhone);
    const defaultName =
      typeof body?.name === "string" && body.name.trim()
        ? body.name.trim()
        : email.split("@")[0] ?? "AgriFarm User";

    const existingEmail = await User.findOne({ where: { email } });
    if (existingEmail) {
      res.status(409).json({ message: "An account with this Gmail already exists. Please log in." });
      return;
    }

    const existingPhone = await User.findOne({ where: { phone } });
    if (existingPhone) {
      res.status(409).json({ message: "This phone number is already linked to another account." });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name: defaultName,
      email,
      passwordHash,
      phone,
      role,
      isActive: true,
    });

    await createOtpChallenge(user.id, phone);

    res.status(201).json({
      message: "Account created. OTP sent for phone verification.",
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("Register error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function verifyOtpController(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const body = req.body as { email?: unknown; phone?: unknown; code?: unknown } | undefined;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body?.code === "string" ? body.code.replace(/\D/g, "") : "";

    if (!email || !GMAIL_REGEX.test(email)) {
      res.status(400).json({ message: "Valid @gmail.com email is required." });
      return;
    }
    if (code.length !== 6) {
      res.status(400).json({ message: "Please enter all 6 digits of the OTP." });
      return;
    }

    const user = await User.findOne({ where: { email } });
    if (!user) {
      res.status(404).json({ message: "Account not found." });
      return;
    }

    const challenge = await PhoneOtp.findOne({
      where: {
        userId: user.id,
        consumedAt: { [Op.is]: null },
      },
      order: [["createdAt", "DESC"]],
    });

    if (!challenge) {
      res.status(400).json({ message: "No active OTP challenge found. Please resend OTP." });
      return;
    }
    if (challenge.expiresAt.getTime() < Date.now()) {
      res.status(400).json({ message: "OTP has expired. Please resend a new code." });
      return;
    }
    if (challenge.attemptCount >= MAX_OTP_ATTEMPTS) {
      res.status(429).json({ message: "Too many failed attempts. Please resend a new OTP." });
      return;
    }

    const matches = await bcrypt.compare(code, challenge.codeHash);
    if (!matches) {
      await challenge.update({ attemptCount: challenge.attemptCount + 1 });
      res.status(400).json({ message: "Incorrect OTP code. Please try again." });
      return;
    }

    const now = new Date();
    await challenge.update({ consumedAt: now });
    await user.update({ phoneVerifiedAt: now });

    const token = signSessionToken({
      sub: user.id,
      role: user.role,
      email: user.email,
    });
    setSessionCookie(res, token);

    res.status(200).json({
      message: "Phone verified successfully.",
      user: serializeUser(user),
    });
  } catch (error) {
    console.error("Verify OTP error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function resendOtpController(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const body = req.body as { email?: unknown } | undefined;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !GMAIL_REGEX.test(email)) {
      res.status(400).json({ message: "Valid @gmail.com email is required." });
      return;
    }

    const user = await User.findOne({ where: { email } });
    if (!user || !user.phone) {
      res.status(404).json({ message: "Account or phone number not found." });
      return;
    }

    await createOtpChallenge(user.id, user.phone);
    res.status(200).json({ message: "A new OTP code has been sent." });
  } catch (error) {
    console.error("Resend OTP error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function onboardingRoleController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.auth) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }

    const body = req.body as { role?: unknown } | undefined;
    const requestedRole = typeof body?.role === "string" ? body.role.toUpperCase() : "";

    if (requestedRole !== "FARMER" && requestedRole !== "TECHNICIAN") {
      res.status(400).json({ message: "Role must be either FARMER or TECHNICIAN." });
      return;
    }

    const user = await User.findByPk(req.auth.sub);
    if (!user) {
      res.status(404).json({ message: "User not found." });
      return;
    }
    if (user.role === "ADMIN") {
      res.status(403).json({ message: "ADMIN role cannot be changed via onboarding." });
      return;
    }

    await user.update({ role: requestedRole });
    const token = signSessionToken({
      sub: user.id,
      role: requestedRole,
      email: user.email,
    });
    setSessionCookie(res, token);

    res.status(200).json({ user: serializeUser(user) });
  } catch (error) {
    console.error("Onboarding role error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function loginController(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const body = req.body as { email?: unknown; password?: unknown } | undefined;
    const rawEmail = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!rawEmail) {
      res.status(400).json({ message: "Email is required." });
      return;
    }
    if (!GMAIL_REGEX.test(rawEmail)) {
      res.status(400).json({ message: "Only @gmail.com email addresses are allowed." });
      return;
    }
    if (!password) {
      res.status(400).json({ message: "Password is required." });
      return;
    }

    const user = await User.findOne({ where: { email: rawEmail } });
    if (!user || !user.passwordHash) {
      res.status(401).json({ message: "Invalid email or password." });
      return;
    }
    if (!user.isActive) {
      res.status(403).json({ message: "This account has been deactivated." });
      return;
    }

    const passwordMatch = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatch) {
      res.status(401).json({ message: "Invalid email or password." });
      return;
    }

    const token = signSessionToken({
      sub: user.id,
      role: user.role,
      email: user.email,
    });
    setSessionCookie(res, token);

    res.status(200).json({ user: serializeUser(user) });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function meController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.auth) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }

    const user = await User.findByPk(req.auth.sub);
    if (!user || !user.isActive) {
      clearSessionCookie(res);
      res.status(401).json({ message: "Account not found or inactive." });
      return;
    }

    res.status(200).json({ user: serializeUser(user) });
  } catch (error) {
    console.error("Auth /me error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function changePasswordController(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    if (!req.auth) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }

    const body = req.body as
      | { currentPassword?: unknown; newPassword?: unknown; confirmPassword?: unknown }
      | undefined;

    const currentPassword =
      typeof body?.currentPassword === "string" ? body.currentPassword : "";
    const newPassword =
      typeof body?.newPassword === "string" ? body.newPassword : "";
    const confirmPassword =
      typeof body?.confirmPassword === "string" ? body.confirmPassword : undefined;

    if (!currentPassword) {
      res.status(400).json({ message: "Current password is required." });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ message: "New password must be at least 8 characters long." });
      return;
    }
    if (confirmPassword !== undefined && confirmPassword !== newPassword) {
      res.status(400).json({ message: "New password and confirmation do not match." });
      return;
    }
    if (newPassword === currentPassword) {
      res
        .status(400)
        .json({ message: "New password must be different from your current password." });
      return;
    }

    const user = await User.findByPk(req.auth.sub);
    if (!user || !user.isActive) {
      clearSessionCookie(res);
      res.status(401).json({ message: "Account not found or inactive." });
      return;
    }
    if (user.role !== "FARMER" && user.role !== "TECHNICIAN") {
      res.status(403).json({ message: "Forbidden: insufficient role." });
      return;
    }
    if (!user.passwordHash) {
      res.status(400).json({ message: "Password login is not configured for this account." });
      return;
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      res.status(401).json({ message: "Current password is incorrect." });
      return;
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await user.update({ passwordHash });

    const token = signSessionToken({
      sub: user.id,
      role: user.role,
      email: user.email,
    });
    setSessionCookie(res, token);

    res.status(200).json({ message: "Password updated successfully." });
  } catch (error) {
    console.error("Change password error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export async function googleAuthController(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const body = req.body as
      | { code?: unknown; role?: unknown }
      | undefined;

    const code = typeof body?.code === "string" ? body.code.trim() : "";
    const requestedRole =
      typeof body?.role === "string" ? body.role.trim().toUpperCase() : "";

    if (!code) {
      res.status(400).json({ message: "Google authorization code is required." });
      return;
    }

    let idToken: string | null | undefined;
    try {
      const { tokens } = await googleOAuthClient.getToken({
        code,
        redirect_uri: "postmessage",
      });
      idToken = tokens.id_token;
    } catch (oauthError) {
      console.error("Google code exchange error:", oauthError);
      res.status(401).json({
        message: "Google sign-in failed or expired. Please try again.",
      });
      return;
    }

    if (!idToken) {
      res.status(401).json({
        message: "Google did not return an identity token. Please try again.",
      });
      return;
    }

    let payload;
    try {
      const ticket = await googleOAuthClient.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch (verifyError) {
      console.error("Google ID token verification error:", verifyError);
      res.status(401).json({
        message: "Could not verify your Google account. Please try again.",
      });
      return;
    }

    const email = payload?.email?.trim().toLowerCase() ?? "";
    if (!email || !payload?.email_verified) {
      res.status(401).json({
        message: "A verified Google email address is required.",
      });
      return;
    }
    if (!GMAIL_REGEX.test(email)) {
      res.status(400).json({
        message: "Only @gmail.com email addresses are allowed.",
      });
      return;
    }

    const avatarUrl =
      typeof payload.picture === "string" && payload.picture.trim()
        ? payload.picture.trim()
        : null;

    let user = await User.findOne({ where: { email } });
    let isNewUser = false;

    if (user) {
      if (!user.isActive) {
        res.status(403).json({ message: "This account has been deactivated." });
        return;
      }
      if (!user.avatarUrl && avatarUrl) {
        await user.update({ avatarUrl });
      }
    } else {
      if (requestedRole === "ADMIN") {
        res.status(403).json({
          message: "ADMIN accounts cannot be registered publicly.",
        });
        return;
      }

      const role: UserRole =
        requestedRole === "TECHNICIAN" ? "TECHNICIAN" : "FARMER";
      const displayName =
        typeof payload.name === "string" && payload.name.trim()
          ? payload.name.trim().slice(0, 150)
          : email.split("@")[0] ?? "AgriFarm User";

      user = await User.create({
        name: displayName,
        email,
        passwordHash: null,
        phone: null,
        avatarUrl,
        role,
        isActive: true,
      });
      isNewUser = true;
    }

    const token = signSessionToken({
      sub: user.id,
      role: user.role,
      email: user.email,
    });
    setSessionCookie(res, token);

    res.status(isNewUser ? 201 : 200).json({
      user: serializeUser(user),
      isNewUser,
    });
  } catch (error) {
    console.error("Google auth error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
}

export function logoutController(_req: Request, res: Response): void {
  clearSessionCookie(res);
  res.status(200).json({ message: "Logged out successfully." });
}
