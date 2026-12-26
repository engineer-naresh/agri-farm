## ADDED Requirements

### Requirement: Technician Payout Account Details
Technicians MUST configure their receiving payout account (`payout_method` in `ESEWA | KHALTI | QR | BANK_TRANSFER`, `payout_account_name`, `payout_account_number`, optional `payout_bank_name` required when `BANK_TRANSFER`, and optional PNG/JPEG `payout_qr` image) during KYC verification submission and may update them later in their profile. Payout details MUST be visible only to the owning technician and `ADMIN` users.

#### Scenario: Reject KYC submission without payout details
- **WHEN** a technician submits KYC verification without `payout_method`, `payout_account_name`, or `payout_account_number`
- **THEN** the system rejects the submission with `400 Bad Request`

#### Scenario: Reject bank transfer payout without bank name
- **WHEN** a technician selects `BANK_TRANSFER` as `payout_method` without providing `payout_bank_name`
- **THEN** the system rejects the request with `400 Bad Request`

#### Scenario: Admin views technician payout account during payout transfer
- **WHEN** an `ADMIN` views an `ADMIN_CONFIRMED` payment ready for Hop 2 transfer
- **THEN** the system returns the assigned technician's payout details and private payout QR preview (when uploaded)

#### Scenario: Block non-admin and foreign user access to payout QR
- **WHEN** a farmer or another technician requests a technician's payout QR image endpoint
- **THEN** the system denies access with `403 Forbidden`
