"use client";

import { useTranslations } from "next-intl";
import { FormEvent, useEffect, useState } from "react";
import { ApiError, changePasswordRequest } from "@/lib/api";

export function ChangePasswordCard() {
  const t = useTranslations("changePassword");
  const tc = useTranslations("common");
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
      setError(t("errCurrentRequired"));
      return;
    }
    if (newPassword.length < 8) {
      setError(t("errMinLength"));
      return;
    }
    if (newPassword === currentPassword) {
      setError(t("errSamePassword"));
      return;
    }
    if (confirmPassword !== newPassword) {
      setError(t("errMismatch"));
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
      setSuccessMessage(res.message || t("success"));
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : t("errUpdate")
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mt-8 rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
      <div className="mb-4">
        <h2 className="text-base font-bold text-foreground">{t("title")}</h2>
        <p className="mt-1 text-xs text-muted">
          {t("subtitle")}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="cp-current-password"
              className="block text-xs font-semibold text-muted"
            >
              {t("currentLabel")}
            </label>
            <button
              type="button"
              onClick={() => setShowCurrent((prev) => !prev)}
              aria-pressed={showCurrent}
              className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-tint"
            >
              {showCurrent ? tc("hide") : tc("show")}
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
            placeholder={t("currentPlaceholder")}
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
                {t("newLabel")}
              </label>
              <button
                type="button"
                onClick={() => setShowNew((prev) => !prev)}
                aria-pressed={showNew}
                className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-tint"
              >
                {showNew ? tc("hide") : tc("show")}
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
              placeholder={t("newPlaceholder")}
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="cp-confirm-password"
                className="block text-xs font-semibold text-muted"
              >
                {t("confirmLabel")}
              </label>
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-pressed={showConfirm}
                className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-tint"
              >
                {showConfirm ? tc("hide") : tc("show")}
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
              placeholder={t("confirmPlaceholder")}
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
          {isSubmitting ? t("updating") : t("updateButton")}
        </button>
      </form>
    </section>
  );
}
