# Design

## Key Decisions

- **Consistent transitional private media pattern**: Diagnosis photos (`ai_request_images.file_data`), chat photos (`messages.image_data`), payment/payout screenshots, and QR codes all follow the same pattern introduced for KYC documents: preserve `storage_bucket` / `storage_key` columns for future Supabase Storage migration, validate PNG/JPEG MIME type + magic bytes + 10 MB limit server-side, and stream bytes only through RBAC-protected endpoints with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- **Multi-image chat sending**: `ChatComposer` lets users queue up to 5 PNG/JPEG photos, attaches any caption text to the final image message, and reports `remainingImages` on partial failure so users can retry only unsent photos.
- **Rebook via URL pre-selection**: Closed chats and settled bookings link to `/dashboard/farmer/book-technician?technicianId=<id>`. `BookTechnicianView` pre-selects that technician with clean date/slot/note/photo inputs. Because `bookings_no_overlap` only covers `ACCEPTED_AWAITING_ADVANCE`, `CONFIRMED`, and `IN_PROGRESS`, repeat bookings against the same technician require zero schema changes.
- **Password change session continuity**: `PATCH /api/v1/auth/password` verifies the current bcrypt hash, stores the new bcrypt hash (cost 12), and re-issues the signed HTTP-only session cookie so the user stays signed in.
- **Immutable payout recipient snapshots**: Storing `recipient_account_name`, `recipient_account_number`, and `recipient_bank_name` directly on `payment_payouts` preserves historical transfer auditability even when technicians later edit their profile payout account.
