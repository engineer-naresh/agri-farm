"use client";

import { ChangeEvent, useRef } from "react";
import type { PaymentProviderType } from "@/lib/api";
import { ProtectedImage } from "@/components/ProtectedImage";
import { normalizeImageForUpload } from "@/lib/image";

export const PAYOUT_METHOD_OPTIONS: Array<{
  value: PaymentProviderType;
  label: string;
}> = [
  { value: "ESEWA", label: "eSewa" },
  { value: "KHALTI", label: "Khalti" },
  { value: "QR", label: "QR Code" },
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
];

export function PayoutAccountFields({
  idPrefix,
  payoutMethod,
  onMethodChange,
  accountName,
  onAccountNameChange,
  accountNumber,
  onAccountNumberChange,
  bankName,
  onBankNameChange,
  existingQrUrl,
  hasExistingQr,
  pendingQr,
  onPendingQrChange,
  onRemoveQr,
  onError,
}: {
  idPrefix: string;
  payoutMethod: PaymentProviderType | "";
  onMethodChange: (value: PaymentProviderType | "") => void;
  accountName: string;
  onAccountNameChange: (value: string) => void;
  accountNumber: string;
  onAccountNumberChange: (value: string) => void;
  bankName: string;
  onBankNameChange: (value: string) => void;
  existingQrUrl?: string;
  hasExistingQr?: boolean;
  pendingQr: { name: string; dataUrl: string } | null;
  onPendingQrChange: (val: { name: string; dataUrl: string } | null) => void;
  onRemoveQr?: () => void;
  onError: (msg: string) => void;
}) {
  const qrInputRef = useRef<HTMLInputElement>(null);

  async function handleQrSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const normalized = await normalizeImageForUpload(file);
      onPendingQrChange(normalized);
    } catch (err) {
      onError(err instanceof Error ? err.message : "Failed to read QR image.");
    }
  }

  return (
    <div className="space-y-4 rounded-3xl border border-primary/20 bg-surface-tint/35 p-5">
      <div>
        <h3 className="text-sm font-bold text-foreground">
          Receiving Payout Account <span className="text-red-600">*</span>
        </h3>
        <p className="mt-0.5 text-xs text-muted">
          Required so the admin can transfer your advance (100%) and final (80%) payouts transparently. Only visible to you and admins.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label
            htmlFor={`${idPrefix}-method`}
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Payout Method
          </label>
          <select
            id={`${idPrefix}-method`}
            value={payoutMethod}
            onChange={(e) => onMethodChange(e.target.value as PaymentProviderType | "")}
            className="w-full rounded-2xl border border-border bg-surface-solid px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="">Select Payment Method</option>
            {PAYOUT_METHOD_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-acc-name`}
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Account Holder Name
          </label>
          <input
            id={`${idPrefix}-acc-name`}
            type="text"
            value={accountName}
            onChange={(e) => onAccountNameChange(e.target.value)}
            placeholder="e.g. Dr. Ramesh Adhikari"
            className="w-full rounded-2xl border border-border bg-surface-solid px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-acc-number`}
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Wallet ID / Account Number
          </label>
          <input
            id={`${idPrefix}-acc-number`}
            type="text"
            value={accountNumber}
            onChange={(e) => onAccountNumberChange(e.target.value)}
            placeholder="e.g. 98XXXXXXXX or bank account no."
            className="w-full rounded-2xl border border-border bg-surface-solid px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {payoutMethod === "BANK_TRANSFER" && (
          <div>
            <label
              htmlFor={`${idPrefix}-bank`}
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Bank Name
            </label>
            <input
              id={`${idPrefix}-bank`}
              type="text"
              value={bankName}
              onChange={(e) => onBankNameChange(e.target.value)}
              placeholder="e.g. NIC Asia / Nabil Bank"
              className="w-full rounded-2xl border border-border bg-surface-solid px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4 pt-1">
        <input
          ref={qrInputRef}
          type="file"
          accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp"
          onChange={handleQrSelected}
          className="sr-only"
        />
        <button
          type="button"
          onClick={() => qrInputRef.current?.click()}
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-primary hover:bg-surface-tint"
        >
          {pendingQr || hasExistingQr ? "Replace Payout QR" : "Upload Payout QR (optional)"}
        </button>

        {pendingQr && (
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingQr.dataUrl}
              alt="Pending payout QR"
              className="h-14 w-14 rounded-xl border border-border bg-white object-contain p-0.5"
            />
            <span className="max-w-[160px] truncate text-xs font-medium text-foreground">
              {pendingQr.name}
            </span>
            <button
              type="button"
              onClick={() => onPendingQrChange(null)}
              className="text-xs font-semibold text-red-700 underline"
            >
              Clear
            </button>
          </div>
        )}

        {!pendingQr && hasExistingQr && existingQrUrl && (
          <div className="flex items-center gap-2">
            <ProtectedImage
              url={existingQrUrl}
              alt="Saved payout QR"
              hasFile={true}
              className="h-14 w-14 rounded-xl border border-border bg-white object-contain p-0.5"
              fallbackText="QR"
            />
            <span className="text-xs text-muted">Saved QR</span>
            {onRemoveQr && (
              <button
                type="button"
                onClick={onRemoveQr}
                className="text-xs font-semibold text-red-700 underline"
              >
                Remove
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
