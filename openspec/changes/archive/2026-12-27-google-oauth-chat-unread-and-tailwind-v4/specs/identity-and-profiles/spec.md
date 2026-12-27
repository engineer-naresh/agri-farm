## MODIFIED Requirements

### Requirement: Email/Password, Google OAuth, and Session Cookie Authentication
The system SHALL authenticate users via email + bcrypt-hashed `password_hash` or via Google OAuth (`POST /api/v1/auth/google` using Google Identity Services `postmessage` authorization code exchange) and issue an HTTP-only signed JWT session cookie. Google OAuth MUST verify the ID token audience against `GOOGLE_CLIENT_ID`, require `email_verified = true` and a `@gmail.com` email address, block deactivated accounts and `ADMIN` self-registration, create new `users` rows with `password_hash = null` and optional `avatar_url`, and return `{ user, isNewUser }` (`201` for new users routed to `/onboarding`, `200` for existing users routed to their dashboard). Auth form buttons MUST reset their pending/disabled state on navigation and cleanup, and logout MUST clear cached client-side role state so users can immediately sign in again without manually refreshing the page.

#### Scenario: Sign in or sign up with verified Google account
- **WHEN** a user clicks **Continue with Google** on `/login` or `/signup`, completes the Google popup, and sends the authorization code to `POST /api/v1/auth/google`
- **THEN** the backend exchanges the code, verifies the ID token and `@gmail.com` email, sets the signed HTTP-only session cookie, returns `201` with `isNewUser = true` for a new user (routed to `/onboarding`) or `200` with `isNewUser = false` for an existing user (routed to their role dashboard)

#### Scenario: Cancel Google popup gracefully
- **WHEN** a user closes the Google sign-in popup or denies access (`popup_closed` / `access_denied`)
- **THEN** the form re-enables its buttons without showing an error banner
