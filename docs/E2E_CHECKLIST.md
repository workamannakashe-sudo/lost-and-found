# End-to-End Launch Checklist — Campus Lost & Found

Use **fake test data only** on a **separate TEST project** (or pilot desk) before campus launch.

## 1. Lost Post (Student)
- [ ] Sign in at `/login` with a `@sipnaengg.ac.in` account.
- [ ] Open `/lost/new`, verify date picker blocks future dates.
- [ ] Fill full name, Student ID, optional 10-digit phone, item details, private identifying detail, and optional photo (< 300 KB JPEG).
- [ ] Submit once and verify Submit button disables while sending (no duplicate posts on double-tap).
- [ ] Open `/post/:id`: confirm email, Student ID, phone, and private detail are **not** shown publicly.
- [ ] Confirm **Share on WhatsApp** contains only item name, place, and link.
- [ ] Open `/me` and edit the post without changing the hidden detail — confirm the existing hidden detail is preserved.

## 2. Found Intake (Staff)
- [ ] Sign in as a staff account (invited via email; set their own password).
- [ ] Open `/staff/intake`, verify `ID card` and `Wallet` disable photo capture.
- [ ] Add a found item in `Electronics` matching the lost item's category, brand/colour, place, and date with a camera photo.
- [ ] Confirm the receipt number displays after save.
- [ ] Test denied camera permission: verify a clear error message appears and typed fields are kept.

## 3. Match Review (Staff)
- [ ] Confirm the orange badge count appears on **Matches** in the top/mobile nav and on the `/staff` alert banner.
- [ ] Open `/staff/matches`: verify lost and found thumbnails and details render side by side cleanly (360px mobile & desktop).
- [ ] Click **Confirm**, then verify the state can be changed to **Rejected** or **Reset to Suggested**, then back to **Confirmed**.
- [ ] *(Optional)* Click **Score photos (CLIP)** and verify the model loads lazily only on `/staff/matches` (and failures never break the app).

## 4. Email Notice (Staff → Student)
- [ ] On a **Confirmed** match, click **Notify owner**.
- [ ] Confirm the student sees the match notice with the desk location in `/alerts`.
- [ ] Confirm `send-notice` sends via Brevo (or marks `failed` cleanly when Brevo secrets are unset).
- [ ] Confirm resending an already `sent` notice is refused (`409`).
- [ ] Confirm retrying a `failed` notice is capped at **3 attempts** (`429`).

## 5. Return Wizard (Staff)
- [ ] Open `/staff/return/:id` from `/staff`.
- [ ] Step 1: check hidden detail and photo ID checkbox.
- [ ] Step 2: take a live photo of the receiver.
- [ ] Step 3: fill receiver name, department, college ID, 10-digit phone, email, verification note (>= 10 chars), both checkboxes, and optionally link the lost post.
- [ ] Step 4: review and submit once; verify the item moves to `returned` (and linked lost post moves to `returned`).
- [ ] Verify submitting twice / concurrently creates only **one** return record.

## 6. Admin Record & Access Control (Admin with `aal2` MFA)
- [ ] Confirm an admin **without** TOTP (`aal2`) is redirected to `/mfa` when opening `/admin`.
- [ ] Complete TOTP verification and verify `/admin/lost` and `/admin/found` show thumbnails and **Edit** / **Hide** (no hard **Delete** buttons).
- [ ] Open `/admin/returned` and verify the return record, receiver details, and verification note appear.
- [ ] Open `/admin/log`: verify audit entries exist and test CSV export (verify `=`, `+`, `-`, `@` cells are neutralized).
- [ ] Open `/admin/people`: confirm there is **no password field** and inviting an existing email returns a `409` error.

## 7. Reopen Return (Admin with `aal2` MFA)
- [ ] In `/admin/returned`, click **Reopen**, enter a reason (>= 5 chars), and confirm.
- [ ] Verify `cancelled_at`, `cancel_reason`, and `cancelled_by` are recorded on the return row (permanent record preserved).
- [ ] Verify the found item and linked lost post return to `open` and appear in matching again.
- [ ] Verify `audit_log` records `return_reopened` with the reason.
