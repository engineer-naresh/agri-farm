import type { NextFunction, Request, Response } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "./env.js";
import type { UserRole } from "../feature/auth/user.model.js";

export interface SessionPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export interface AuthenticatedRequest extends Request {
  auth?: SessionPayload;
}

export function signSessionToken(payload: SessionPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as Exclude<SignOptions["expiresIn"], undefined>,
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET);
    if (
      typeof decoded === "object" &&
      decoded !== null &&
      typeof decoded.sub === "string" &&
      typeof decoded.role === "string" &&
      typeof decoded.email === "string" &&
      (decoded.role === "FARMER" ||
        decoded.role === "TECHNICIAN" ||
        decoded.role === "ADMIN")
    ) {
      return {
        sub: decoded.sub,
        role: decoded.role,
        email: decoded.email,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(env.COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.IS_PRODUCTION,
    sameSite: env.IS_PRODUCTION ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: env.IS_PRODUCTION,
    sameSite: env.IS_PRODUCTION ? "none" : "lax",
    path: "/",
  });
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const cookies = req.cookies as Record<string, unknown> | undefined;
  const cookieToken = cookies?.[env.COOKIE_NAME];
  const token = typeof cookieToken === "string" ? cookieToken : null;

  if (!token) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ message: "Invalid or expired session." });
    return;
  }

  req.auth = payload;
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    if (!req.auth) {
      res.status(401).json({ message: "Authentication required." });
      return;
    }
    if (!allowedRoles.includes(req.auth.role)) {
      res.status(403).json({ message: "Forbidden: insufficient role." });
      return;
    }
    next();
  };
}
