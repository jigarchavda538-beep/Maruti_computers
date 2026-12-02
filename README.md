# MARUTI COMPUTERS — Real Website Starter

This package connects the public website to a server-side booking API and SQLite database, and includes a session-protected admin dashboard.

## Included
- Appointment enquiry submission to the server
- Random booking reference
- Public status tracking by reference
- Admin login using environment-configured credentials
- Admin list, search, status changes and basic summary counts
- SQLite database, rate limits, secure HTTP headers and HTTP-only session cookie
- Call / WhatsApp / map links for the supplied business contact details

## Local setup
1. Install Node.js 20 LTS or newer.
2. Extract this folder.
3. Run `npm install`.
4. Copy `.env.example` to `.env`.
5. Generate a bcrypt hash for a strong admin password:
   `node scripts/hash-password.js "YOUR-VERY-STRONG-PASSWORD"`
6. Put the generated hash in `ADMIN_PASSWORD_HASH`; set a unique `ADMIN_USERNAME`.
7. Replace `SESSION_SECRET` with a long random secret.
8. Run `npm start`.
9. Open `http://localhost:3000`; admin login is at `http://localhost:3000/admin`.

## Before going live
- Deploy only behind HTTPS.
- Use a managed host with persistent disk/volume for SQLite, or migrate to managed PostgreSQL.
- Configure environment variables in the hosting dashboard; never upload `.env`.
- Set up backups, monitoring, access controls and a privacy/retention policy.
- Add a verified business email, service hours, final service fee list and appointment capacity rules.
- Test form validation, admin access, session expiry, backups and restore.
- The admin dashboard is not a substitute for a security audit.

## Sensitive documents
This starter intentionally does NOT upload or store Aadhaar/PAN scans, full identity numbers, OTPs or passwords. Keep the enquiry form limited to contact and appointment details. If document handling is genuinely required, obtain appropriate legal/privacy advice and use an authorised, purpose-limited, encrypted document workflow with restricted access and deletion controls. Do not collect Aadhaar information casually.

## Important
Maruti Computers is presented as a private facilitation service, not a government entity. Confirm all service eligibility, official workflows and fees with the relevant authority. This package is a deployable starter, not a live hosted website; you must connect a hosting account and configure the environment before customers can use it online.
