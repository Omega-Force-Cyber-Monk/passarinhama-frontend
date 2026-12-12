# Edit Member field reliability fix

Date: 2026-12-12

## Confirmed causes and implementations

`/directory` and `/admin` have separate forms in `MemberDirectory.tsx` and `AdminPanel.tsx`. They share the generic `Modal`, Redux store, member endpoints, multipart serializer, and translations. Directory initializes from a member list row when opened. Admin opens with the list row, then loads `getUserById` details before enabling editing.

**In this checkout, Payment Validated and Superuser are native checkboxes, not Yes/No selects.** Role and Status are native selects. The correction preserves this UI. A deployed version with different controls has not been verified.

Two Admin defects were reproduced in regression tests before the fix:

1. The detail synchronization effect depends on category arrays whose empty fallbacks have new references on each render. It builds a new member object on every effect run. `reconcileDraft` returns that new object for a pristine form, and `next.value !== formData` then schedules another state update. Repeated effect execution produced six replacements in six calls instead of settling after initialization. This creates a render/update loop while the form is pristine, including when a boolean is reverted to its original value. Dirty-draft reconciliation did preserve established dirty edits; it did not prevent this pristine update loop.
2. Save compared edited fields with `editingItem`, the original list row, even after initializing from newer member details. Example: list Superuser=false, details Superuser=true, administrator selects false. The old comparison omitted false because it equaled the stale list value. Both boolean directions reproduced this omission. The same comparison also affected other editable fields, including role and text fields.

An additional confirmed interaction issue was that a failed background detail refresh disabled Admin's form and Save despite retaining usable current-member data. Initial unavailable data and wrong-member data must still block editing.

No corresponding boolean reset or incorrect boolean serializer was found in Directory. Its existing form already initializes only on open and preserves edits through list refetches. Browser tests verified both boolean directions there. The report does not attribute an unobserved Directory/deployment symptom to the Admin effect.

## Corrected initialization and save behavior

- Admin initializes its member draft once when matching usable details become available. The existing draft snapshot identifies `members:<id>`; the existing opener clears it on every open, including reopening the same member.
- Same-member query refreshes, category/role updates, parent renders, and other field changes preserve the entire open draft. Switching members initializes the new target. Closing without saving discards edits on the next open.
- Admin compares submitted values with the initialized detail snapshot, rather than the list row. Only changed fields are sent. An intentionally selected false remains a change when the initialized value was true.
- A failed background member refresh retains editability when matching details exist. Missing or mismatched details remain blocked. Other Admin entity readiness rules are unchanged.
- Directory continues to initialize from the current list row on each open. Its form does not subscribe to detail-driven resets.
- Successful saves retain the existing user/list/projection/statistics invalidation. Browser tests observed the updated correct member and persisted values on reopen. Failed saves leave both dialogs and drafts intact.

## Boolean handling and request contract

Both forms use boolean draft fields, controlled `checked` values, and native `event.target.checked`. Functional boolean state updates preserve other current fields. Initialization explicitly accepts `=== true`; absent/null flags display unchecked. The existing API contract expects booleans, not numeric or string boolean response fields. No string-truthiness conversion was introduced.

The existing `buildUpdateUserFormData` already handles false correctly: it skips only null/undefined, selects `payment_validated ?? is_payment_validated`, and appends `String(value)`. The serializer and backend contract are unchanged. The wire field is **payment_validated**; the editable model field is **is_payment_validated**.

Sanitized examples captured from real multipart requests in the local browser fixture:

```text
PATCH /user/users/fixture-a
first_name: Admin edited A
phone: <empty string>
role_id: role-other
payment_validated: true
is_superuser: true
```

```text
PATCH /user/users/fixture-a
role_id: role-member
payment_validated: false
is_superuser: false
```

These are multipart text parts (`"true"` / `"false"`), produced from boolean drafts. Directory's existing full editable-field update also sent both flags explicitly in both directions. Admin's rejected true save and Directory's rejected false save contained the intended values and were preserved for retry.

## Other editable-field audit

| Field | Findings and action |
| --- | --- |
| Role | Local controlled string ID; no role-derived authorization. Admin's stale comparison could omit an intended role change; corrected by the detail baseline. Existing explicit Directory role mapping is retained. |
| Status | Local controlled string. Directory retains active/pending/suspended. Admin retains active/suspended plus its existing neutral display of other stored statuses. No status redesign. |
| Payment Validated / Superuser | Boolean checkboxes; corrected Admin initialization/baseline behavior and consistent explicit boolean bindings. |
| First/last name | Controlled and required; benefit from Admin's corrected baseline and stable draft. |
| Email | Directory already disables it during editing. Admin previously allowed typing an email change, but the existing update contract/serializer has no email update field. Admin now also disables edit-mode email; creation remains editable. |
| Phone/mobile/city/society/department/address | Directory previously converted cleared strings to undefined, so the serializer omitted them and old values survived. Updates now send trimmed empty strings. Creation's existing optional-field behavior is retained. Admin already sends cleared strings; its baseline now uses loaded details. |
| Profile photo | Existing File objects, previews, original URLs, upload acceptance, and replacement/removal behavior retained. No confirmed additional defect. |
| Country/postal/company fields | Present in Admin's details display/API type, not editable controls in these forms. No new fields added. |

No `defaultValue`/controlled mixture or string boolean conversion was found. No pointer-events/overlay restriction on these flags was found. Admin's initial-data fieldset and mutation-loading Save protection remain; Directory's existing save-loading protection remains. No new security restriction or untranslated error message was added.

## Authorization and preserved workflows

Account editing and the protected flags still require the existing active-Superuser/admin access check. The frontend mutation preflight and server-provided final `permissions` handling are unchanged. No `role_permissions`, `user_permissions`, or `effective_permissions` grants were merged into authorization. Existing account restrictions are retained; no self-demotion or production privilege operation was performed during testing.

Member permission checkboxes, Save Permissions, individual permission POST/PATCH, inherited null-ID placeholders, creation/deletion, counts, profile modals, search, authentication, and cache invalidation code were not changed. Their existing automated regressions passed. Existing English/French labels are reused.

## Native browser results

Browser DOM automation was unavailable, so native Chrome was controlled through the computer-use tool. The fixture mounted **the production `MemberDirectory` and `AdminPanel` components**, production Modal, Redux store, RTK middleware/endpoints, translations, and toast provider. Every fetch terminated in an in-memory fixture; no live backend request or production privilege change occurred.

Testing used native clicks and keyboard navigation, including the Role select. A fixture inspection button read actual mounted DOM values/`checked` state and `matches(':disabled')`. The fetch boundary parsed the actual outgoing `Request.formData()` after production request serialization. Inspection snapshots were refreshed before assessing results.

| Scenario | Directory | Admin |
| --- | --- | --- |
| Both flags false -> true; immediate checked UI | Passed | Passed |
| Parent rerender + held background reads | Draft retained, fields enabled; two reads held | Draft retained, fields enabled; four reads held |
| Release refetch; save true; inspect payload; reopen | Both true persisted | Both true persisted |
| Both flags true -> false; save; inspect payload; reopen | Both false persisted | Both false persisted |
| Role + payment + Superuser together | Other role + true flags saved | Other + true, then Member + false saved |
| Several fields before save | Cleared phone and role/flags persisted | Edited first name, cleared phone and role/flags persisted |
| Repeated boolean changes | Native payment on/off/on retained | Repeated transitions covered by automated production-handler tests |
| Stale list differs from detail baseline | No separate detail source | Both directions submitted correctly despite list values equaling the intended edits |
| Save failure | Rejected false save retained unchecked draft; retry succeeded | Rejected true save retained checked draft/text; retry succeeded |
| Background detail refresh failure with cached data | No detail query | Both flags and Save remained enabled |
| Member switching | B showed B's name/email/phone after A was closed | B showed its own name and both true flags, separate from saved A's false flags |
| Discard without saving | A's unsaved changes closed without an extra request | Unsaved true changes discarded; subsequent Directory reopen showed saved A false/false and request count unchanged |
| English/French | True scenario in English, reverse/failure in French | True scenario in English, reverse scenario in French |
| Ordinary actor | Edit/protected-field access absent | Redirected to access-denied fixture route |

Native inspection reported no console errors. The test tab and temporary server were closed after verification.

To repeat locally in PowerShell:

```powershell
$env:VITE_API_BASE_URL='http://127.0.0.1:5180/fixture-api'
node tests/fixtures/edit-member-server.mjs
```

Open `http://127.0.0.1:5180/directory` and `/admin`. The clearly marked fixture controls support rerenders, held/released refetches, rejected saves, stale list data, background read errors, language changes, and a disposable actor authorization toggle. The fixture is not included in the production entry or build.

## Files modified

- `src/pages/AdminPanel.tsx`
- `src/pages/MemberDirectory.tsx`
- `tests/cache-ui-regressions.test.mjs`
- `tests/members-admin-modals.test.mjs`
- `tests/fixtures/edit-member.jsx`
- `tests/fixtures/edit-member-server.mjs`
- `docs/edit-member-select-field-fix.md`

## Automated verification

- TypeScript: `npx.cmd --no-install tsc --noEmit` passed.
- Existing lint script: `npm.cmd run lint` passed (this repository's lint script is TypeScript checking).
- Targeted regression suite: **69 passed, 0 failed, 0 skipped** (`cache-ui-regressions`, `members-admin-modals`, `admin-permissions`, and `admin-agenda-member-permissions`).
- Full `npm.cmd test`: **253 passed, 0 failed, 0 skipped**, including the final readiness/reopen regressions.
- `npm.cmd run build`: passed. Existing >500 kB chunk advisory remains. Installed Vite/esbuild required approved execution outside the filesystem sandbox to resolve the config; the sandboxed attempt failed on directory access.
- `git diff --check`: passed. New fixture/report whitespace was also checked separately.

New regressions execute production field handlers, synchronization effects and submit logic: pristine initialization settling, stale list/detail differences in both boolean directions, repeated checked/unchecked transitions and boolean payload types on both pages, failed-save retention, cleared optional values, email policy, usable-data readiness and same-member reopen reset. Existing permission, inherited-placeholder, target isolation, authorization and other modal regressions remain included.

## Remaining limitations

The corrected production components were browser-verified against disposable local API data. No authorized live/staging test member or credentials were supplied, and the corrected code has not been deployed. Live backend persistence after this change therefore remains unverified. The checkout's controls are checkboxes; a deployed Yes/No-select implementation would require separate verification against its matching source. No production privileges, backend endpoints, database schemas, or API contracts were changed. No commit, push, or deployment was performed.
