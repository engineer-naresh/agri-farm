"use client";

import { FormEvent, useEffect, useState } from "react";
import { ApiError, changePasswordRequest } from "@/lib/api";

export function ChangePasswordCard() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      setIsSubmitting(false);
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!currentPassword) {
      setError("Please enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword === currentPassword) {
      setError("New password must be different from your current password.");
      return;
    }
    if (confirmPassword !== newPassword) {
      setError("New password and confirmation do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await changePasswordRequest({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setSuccessMessage(res.message || "Password updated successfully.");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to update password. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mt-8 rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
      <div className="mb-4">
        <h2 className="text-base font-bold text-foreground">Change Password</h2>
        <p className="mt-1 text-xs text-muted">
          Update your account password. Use at least 8 characters.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="cp-current-password"
              className="block text-xs font-semibold text-muted"
            >
              Current Password
            </label>
            <button
              type="button"
              onClick={() => setShowCurrent((prev) => !prev)}
              aria-pressed={showCurrent}
              className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-tint"
            >
              {showCurrent ? "Hide" : "Show"}
            </button>
          </div>
          <input
            id="cp-current-password"
            type={showCurrent ? "text" : "password"}
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => {
              setCurrentPassword(e.target.value);
              setError(null);
              setSuccessMessage(null);
            }}
            placeholder="Enter your current password"
            className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="cp-new-password"
                className="block text-xs font-semibold text-muted"
              >
                New Password
              </label>
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-pressed={showNew}
                className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-tint"
              >
                {showNew ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="cp-new-password"
              type={showNew ? "text" : "password"}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setError(null);
                setSuccessMessage(null);
              }}
              placeholder="At least 8 characters"
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="cp-confirm-password"
                className="block text-xs font-semibold text-muted"
              >
                Confirm New Password
              </label>
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-pressed={showConfirm}
                className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-tint"
              >
                {showConfirm ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="cp-confirm-password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setError(null);
                setSuccessMessage(null);
              }}
              placeholder="Re-enter your new password"
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        {successMessage && (
          <p
            role="status"
            className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2.5 text-xs font-medium text-primary"
          >
            {successMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-agri btn-agri-primary px-8 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          {isSubmitting ? "Updating..." : "Update Password"}
        </button>
      </form>
    </section>
  );
}
