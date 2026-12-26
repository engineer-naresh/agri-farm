"use client";

import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  ApiError,
  PaymentProviderType,
  fetchPlatformPaymentSettings,
  getPlatformPaymentQrUrl,
  updateAdminPaymentSettingsApi,
} from "@/lib/api";
import { PAYOUT_METHOD_OPTIONS } from "@/components/PayoutAccountFields";
import { ProtectedImage } from "@/components/ProtectedImage";
import { normalizeImageForUpload } from "@/lib/image";

export function AdminPaymentSettingsView() {
  const fileRef = useRef<HTMLInputElement>(null);

  const [receivingMethod, setReceivingMethod] =
    useState<PaymentProviderType>("QR");
  const [accountName, setAccountName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [finalCommissionPercent, setFinalCommissionPercent] = useState("20");
  const [hasExistingQr, setHasExistingQr] = useState(false);
  const [removeQr, setRemoveQr] = useState(false);
  const [pendingQr, setPendingQr] = useState<{
    name: string;
    dataUrl: string;
  } | null>(null);
  const [qrVersion, setQrVersion] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchPlatformPaymentSettings()
      .then(({ settings }) => {
        if (!active) return;
        setReceivingMethod(settings.receivingMethod);
        setAccountName(settings.accountName);
        setAccountNumber(settings.accountNumber);
        setBankName(settings.bankName);
        setFinalCommissionPercent(String(settings.finalCommissionPercent));
        setHasExistingQr(settings.hasQrImage);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : "Failed to load settings."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleQrSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const normalized = await normalizeImageForUpload(file);
      setPendingQr(normalized);
      setRemoveQr(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read QR image.");
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);

    if (!accountName.trim() || !accountNumber.trim()) {
      setError("Account holder name and account number/ID are required.");
      return;
    }
    if (receivingMethod === "BANK_TRANSFER" && !bankName.trim()) {
      setError("Bank name is required for Bank Transfer.");
      return;
    }
    const pct = Number(finalCommissionPercent);
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
      setError("Final commission % must be a whole number between 0 and 100.");
      return;
    }

    setSaving(true);
    try {
      await updateAdminPaymentSettingsApi({
        receivingMethod,
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        bankName: bankName.trim() || undefined,
        finalCommissionPercent: pct,
        ...(pendingQr ? { qrImage: pendingQr } : {}),
        ...(removeQr && !pendingQr ? { removeQr: true } : {}),
      });
      if (pendingQr) {
        setHasExistingQr(true);
        setPendingQr(null);
        setQrVersion((v) => v + 1);
      } else if (removeQr) {
        setHasExistingQr(false);
      }
      setRemoveQr(false);
      setFeedback("Single admin receiving account and commission settings saved (audit logged).");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="h-72 animate-pulse rounded-3xl bg-surface-tint" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Payment Settings
        </h1>
        <p className="mt-1 text-sm text-muted">
          Configure the single official admin receiving account shown to all farmers and the commission percentage kept on final payments.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5 rounded-3xl border border-border bg-surface-solid/95 p-6 shadow-xs">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="admin-method" className="mb-1.5 block text-xs font-semibold text-muted">
              Primary Receiving Method
            </label>
            <select
              id="admin-method"
              value={receivingMethod}
              onChange={(e) => setReceivingMethod(e.target.value as PaymentProviderType)}
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              {PAYOUT_METHOD_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="admin-commission" className="mb-1.5 block text-xs font-semibold text-muted">
              Admin Commission on FINAL Payment (%)
            </label>
            <input
              id="admin-commission"
              type="number"
              min="0"
              max="100"
              step="1"
              value={finalCommissionPercent}
              onChange={(e) => setFinalCommissionPercent(e.target.value)}
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <p className="mt-1 text-[11px] text-muted">
              Advance (20%) has 0% fee. Existing payments keep their snapshotted rate.
            </p>
          </div>

          <div>
            <label htmlFor="admin-acc-name" className="mb-1.5 block text-xs font-semibold text-muted">
              Account Holder Name
            </label>
            <input
              id="admin-acc-name"
              type="text"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="AgriFarm Official Account"
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label htmlFor="admin-acc-num" className="mb-1.5 block text-xs font-semibold text-muted">
              Wallet ID / Account Number
            </label>
            <input
              id="admin-acc-num"
              type="text"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="e.g. 98XXXXXXXX or bank account no."
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {receivingMethod === "BANK_TRANSFER" && (
            <div className="md:col-span-2">
              <label htmlFor="admin-bank" className="mb-1.5 block text-xs font-semibold text-muted">
                Bank Name
              </label>
              <input
                id="admin-bank"
                type="text"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. Nabil Bank"
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>
          )}
        </div>

        <div className="rounded-2xl border-2 border-dashed border-primary/25 bg-surface-tint/35 p-5">
          <p className="text-sm font-semibold text-foreground">
            Official Admin Payment QR Image
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Displayed to farmers on the payment screen (PNG or JPEG, max 10 MB).
          </p>

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp"
            onChange={handleQrSelected}
            className="sr-only"
          />

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid px-5 py-2 text-xs font-semibold text-primary hover:bg-surface-tint"
            >
              {pendingQr || hasExistingQr ? "Replace QR Image" : "Upload QR Image"}
            </button>

            {pendingQr && (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pendingQr.dataUrl}
                  alt="Pending admin QR"
                  className="h-24 w-24 rounded-2xl border border-border bg-white object-contain p-1"
                />
                <button
                  type="button"
                  onClick={() => setPendingQr(null)}
                  className="text-xs font-semibold text-red-700 underline"
                >
                  Clear
                </button>
              </div>
            )}

            {!pendingQr && hasExistingQr && !removeQr && (
              <div className="flex items-center gap-3">
                <ProtectedImage
                  key={qrVersion}
                  url={getPlatformPaymentQrUrl()}
                  alt="Current admin QR"
                  hasFile={true}
                  className="h-24 w-24 rounded-2xl border border-border bg-white object-contain p-1"
                  fallbackText="QR"
                />
                <button
                  type="button"
                  onClick={() => setRemoveQr(true)}
                  className="text-xs font-semibold text-red-700 underline"
                >
                  Remove QR
                </button>
              </div>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
            {error}
          </p>
        )}

        {feedback && (
          <p role="status" className="rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2.5 text-xs font-medium text-primary">
            {feedback}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="btn-agri btn-agri-primary px-8 py-3.5 text-sm font-semibold text-white disabled:opacity-70"
        >
          {saving ? "Saving..." : "Save Payment Settings"}
        </button>
      </form>
    </div>
  );
}
