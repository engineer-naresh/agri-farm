## MODIFIED Requirements

### Requirement: Server-Enforced Booking State Machine
All booking state transitions MUST run inside backend service methods using database transactions, rejecting invalid client-requested jumps. Allowed flow: `PENDING_TECHNICIAN` -> `ACCEPTED_AWAITING_ADVANCE` -> `CONFIRMED` -> `IN_PROGRESS` -> `COMPLETED`, with alternate/terminal states `REJECTED`, `EXPIRED`, `CANCELLED`, and `DISPUTED`. See [architecture-overview.md](../architecture-overview.md) for the full transition diagram.

#### Scenario: Technician accepts booking
- **WHEN** an approved technician with payout account details configured accepts a `PENDING_TECHNICIAN` booking
- **THEN** inside a single transaction the system sets `status = ACCEPTED_AWAITING_ADVANCE`, records `accepted_at`, creates no `payments` row yet, and notifies the farmer to pay the 20% advance to the single admin receiving account

#### Scenario: Technician without payout account blocked from accepting booking
- **WHEN** an approved technician missing payout account details attempts to accept a `PENDING_TECHNICIAN` booking
- **THEN** the system rejects the request with `400 Bad Request` prompting the technician to configure their payout account in profile first

#### Scenario: Technician rejects booking
- **WHEN** the assigned technician rejects a `PENDING_TECHNICIAN` booking
- **THEN** the system sets `status = REJECTED`, records `rejected_at`, notifies the farmer, and creates no payment record

#### Scenario: Reject invalid state jump
- **WHEN** any client attempts to move a `PENDING_TECHNICIAN` booking directly to `CONFIRMED` or `COMPLETED`
- **THEN** the system rejects the transition with an error
