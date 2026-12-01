# Administration Logs, search results, and online member profiles

Date: 2026-12-02

## Executive summary and status

| Task | Classification | Scope verified |
| --- | --- | --- |
| Administration Logs | **FRONTEND IMPLEMENTED — LIVE VERIFICATION REQUIRED** | Confirmed query/render mismatch corrected; rendered state and real RTK request/cache tests pass. Authenticated log contents/browser behavior remain unverified. |
| Dedicated search page | **FRONTEND IMPLEMENTED — LIVE VERIFICATION REQUIRED** | URL submission, permissions, returned-result filters/pagination, navigation, translations, and shared RTK caching tested. Public API accepts limit 100 and supports Members. |
| Search beyond the first 100 matches | **BLOCKED BY BACKEND CONTRACT** | Maximum limit 100 confirmed; no offset/cursor/page contract found. No pagination parameters invented. |
| Clickable Members Online / profile modal | **FRONTEND IMPLEMENTED — LIVE VERIFICATION REQUIRED** | On-demand, selected-ID member query; permission checks, safe contact links, missing values, and stale-target suppression tested. Username uses the combined first and last name, as confirmed by the owner. |

The changes reuse the current layout, shared Modal, translations, permission hook, and RTK endpoints. No authentication policy, role/direct-permission merging, dependencies, production startup/build configuration, commit, push, or deployment changed. Existing permission checkboxes, null-ID placeholder handling, POST/PATCH save behavior, counts, Calendar/Agenda, Home, document handling, and security regressions remain covered by the full suite.

## Confirmed Logs root cause and correction

`AdminPanel.tsx` renders the Logs panel outside the active-tab conditional, making it visible on Members and other tabs. However, `useGetAdminSystemLogsQuery` previously used `skip: !canAccessAdminPanel || activeTab !== 'settingsBackups'`. On the initial Members tab, no log request ran. The UI converted absent data to `[]` and displayed “No log lines found.” The query also did not expose its error state to the panel, so failures could appear empty.

The visible panel's query now skips only when the user cannot access Administration. Existing RTK caching shares the request across tab switches. Initial/no-current-data requests show a labelled loading state; successful empty responses alone show the empty message. Failed or incompatible responses show an error and Retry. Refresh, filter, existing increasing-limit Load More, download, and clear controls remain; clear is unavailable while no valid response exists. Background loading is visible. The cache performance test now expects the one additional visible-log GET on initial Members entry, with zero extra requests when returning to cached tabs.

Lines remain React text children. Common password/token/authorization/cookie patterns and URL credentials are redacted for display. This is defense in depth, not a guarantee that arbitrary backend secrets can be detected. The backend must return sanitized logs and downloads. No production logs were read, downloaded, cleared, or fabricated.

## Existing endpoints and contracts inspected

| Endpoint | Existing contract / evidence | Implementation |
| --- | --- | --- |
| `GET /settings/admin/logs?limit=8&search=...` | `AdminSystemLogsParams`: optional limit/search; response has `lines:string[]`, size/date, downloadable flag. Unauthenticated live request returned HTTP 401. | Existing hook, parameters, and Admin cache tag retained. |
| `GET /settings/admin/logs/download`; `DELETE /settings/admin/logs` | Existing administrative download/clear endpoints. | Existing flows preserved; no live mutations performed. |
| `GET /home/?q=...&limit=...&type=...` | Existing shared search query; live HTTP 200 for limit 10 and 100, HTTP 422 for limits above 100. Members type confirmed. | Full page requests limit 100 once per trimmed query; existing normalized cache key and Search invalidation retained. |
| `GET /user/users/online` | Existing presence count and stable IDs, names, initials, avatar, last-seen fields. No contact details. | Presence query unchanged; no new polling or eager profile reads. |
| `GET /user/users/{id}` | Existing regular member-detail query, also used by Member Directory. Client request policy requires Members View; known profile fields include first/last name, email, phone/mobile, avatar, city/country, online status. | Queried only for a selected authorized member. No new administrative/public profile endpoint. |

Read-only network checks used no credentials. The public OpenAPI response was HTTP 200 with `"paths":{}`, so it did not establish additional contracts. Web browsing could not retrieve the API URL; direct PowerShell HTTP checks outside the network sandbox succeeded. Browser and HTTP checks are distinguished below.

## Search architecture and behavior

The protected DashboardLayout now contains `/search`. Query text is stored in `q`; category and returned-result page use URL state as well. Empty/whitespace queries issue no search request. `URLSearchParams` preserves accented French text and special characters. Direct links, refresh, and history use the existing browser router rather than an isolated layout.

Header Search clicks and Enter share one handler, navigating to the same encoded URL. The former header dropdown/debounce query was removed because submission now opens the full page. Typing no longer issues a preliminary quick-search request; the results page owns fetching. The header remains a Search Input + Search Button row without Clear/Cancel/X additions. The existing RTK normalized query serialization, caching, concurrent deduplication, and mutation invalidation remain unchanged. Repeated same-query subscriptions/cache reopening issue one HTTP search read in the real-store test.

Results use existing icons, a vertical list, plain-text title/excerpt, available creation dates formatted for the selected language, and existing detail destinations. Forums, topics, and posts retain their parent locators; file results use folder/file routes, while folder results use folder routes and do not trigger a download. IDs are encoded as path segments. Missing navigation metadata renders a non-actionable explanation instead of inventing a destination. Members results open the same authorized profile modal used by Members Online; contact-bearing member snippets/extras are not rendered in search cards.

Filters include All and accessible supported modules: Articles, Forums, Training, Agenda, TechnicoPro, Documents, Members. Generic Categories results have no established navigation contract and remain excluded. Filters and pagination operate on the current returned set. Twenty visible rows appear per page; there is no second API request for a local page/category change. Counts explicitly say “results in this response,” not global matches. A scope note explains that additional matches may exist. A response containing more than 100 matches cannot currently be fully retrieved through the established contract.

Empty query, initial/background loading, API error/Retry, incompatible payload, no results, and no selected-category results have distinct states. Raw server totals are never presented as permission-filtered global totals.

## Search authorization and privacy

Visibility continues to derive only from the server `permissions` array through the existing hook. Unknown types and inaccessible modules are excluded, including from displayed counts. An explicit `extra.can_view:false` is excluded. Existing active Superuser and inactive/deleted restrictions remain unchanged. Direct detail routes and their resource/folder/category handling are retained.

The search endpoint must itself enforce session, module, resource, folder, category, and field-level visibility. The frontend cannot establish resource access where the search response contains no authorization metadata. It does not fetch every detail or invent a permission merge to simulate server ACLs. **The unauthenticated Members result finding below requires backend security review before release.**

## Members Online profile implementation

Existing online entries now use native buttons with hover, cursor, keyboard focus, accessible names, current avatars, names, and online indicators. Entries without Members View remain disabled with an access explanation. Presence alone never grants profile access.

`MemberProfileModal.tsx` uses the shared responsive Modal and its existing close, Escape, scrolling, focus-trap, and focus-restoration lifecycle. It displays the selected member's name, photo or initials, backend online status, and permitted contact/location fields. Invalid/missing/broken avatar sources fall back to initials. Valid email and telephone values use safe mailto/tel links; location comes only from the member's existing city/country fields. Empty fields show translated Not provided.

In Archicopro, Username is the member's combined `first_name` and `last_name`: filter out missing values, join with a space, and trim the result. Either name alone is sufficient. The existing translated Not provided fallback applies only when the combined value is empty. No separate username property, backend change, database change, or new endpoint is needed. The profile photo, email, phone, location, online status, authorization, and privacy guards are unchanged.

The existing `useGetUserByIdQuery` is skipped until a stable member ID is selected and Members View is granted. It uses RTK `currentData` and also checks the returned ID before rendering, preventing A's details from appearing for B. Closing removes the active selection. Errors show Retry, 403 retains Access Restricted, and authorization loss withholds the entire modal. No eager detail query per online member or additional presence polling was added. Full private profile objects are never sourced from the public search payload.

## Sanitized live evidence and backend handover

### Search limits / full-result retrieval

Observed without authentication:

```text
GET /home/?q=kdjfka&limit=10   -> HTTP 200, results: [], meta.limit: 10
GET /home/?q=kdjfka&limit=100  -> HTTP 200, results: [], meta.limit: 100
GET /home/?q=kdjfka&limit=101  -> HTTP 422
```

Actual validation response:

```json
{"detail":[{"type":"less_than_equal","loc":["query","limit"],"msg":"Input should be less than or equal to 100","input":"101","ctx":{"le":100}}]}
```

Expected: authorized users can retrieve every permitted matching result. Minimal backend work/contract: document a supported continuation/page/cursor mechanism and its permission-scoped count semantics, or provide that capability if absent. No offset/page/cursor was guessed or sent. Confirm whether `meta.total_results` is global or already limited before using it as a global total.

### Unauthenticated Members search response

Observed `GET /home/?q=archi&limit=100&type=members` without a token returned HTTP 200 with six Members rows. Only count, type, and field names were printed during contract inspection; member names, addresses, emails, IDs, and profile values were not copied into this report.

Observed row keys: `index, score, type, id, title, matched_fields, snippet, created_at, extra`. Observed `extra` keys: `email, first_name, last_name, role, society, city, avatar_url`. The current response also reports Members and Categories totals. This establishes unauthenticated member-result availability; nonempty personal-field counts were not subsequently quantified.

Expected: access to member identities and personal fields must follow the intended authenticated member visibility/field policy. Minimal backend handover: enforce that policy in `/home/` before building result titles, snippets, extras, and totals; exclude or redact unauthorized member information, and add unauthenticated/denied-module/denied-resource tests. Frontend filtering cannot secure a publicly callable endpoint. No unsupported claim about additional undisclosed backend behavior is made.

Automatic approval review rejected a follow-up request to count nonempty email/city fields because it would unnecessarily retrieve sensitive member records. That request was not executed. The safe limit-validation checks were completed separately using the supplied zero-result query; no workaround was used to retrieve the rejected data.

### Logs and profile contracts

Unauthenticated `GET /settings/admin/logs?limit=8` returned HTTP 401. That is not evidence of a backend fault; authenticated log lines and response compatibility still require verification. No backend change for Logs is confirmed necessary. If its authorized response differs from `lines:string[]`, supply a sanitized example so the mapping can be corrected without fabricating logs.

For `GET /user/users/{id}`, confirm intended contact visibility for ordinary members. Username needs no additional contract: it uses the existing first/last name fields. If Members Online profiles must be accessible to users lacking Members View, provide a restricted, authorized public-profile contract; do not expose the existing full profile or relax the current client guard. No such new endpoint is invented here.

## Files created or modified

- `src/pages/AdminPanel.tsx`: Logs query trigger, response/error/loading states, Retry/Refresh, text redaction.
- `src/pages/SearchResults.tsx`: full results page and URL/filter/pagination states.
- `src/layouts/DashboardLayout.tsx`: shared Search submission and clickable online entries.
- `src/components/MemberProfileModal.tsx`: authorized on-demand profile display.
- `src/utils/search.ts`: extracted existing route/feature mapping, encoded navigation, result filtering.
- `src/utils/systemLogs.ts`: display redaction helper.
- `src/redux/features/dashboard/dashboardApi.ts`: adds the live-confirmed Members result type; endpoint/cache behavior unchanged.
- `src/routes/index.tsx`: protected-layout search route.
- `src/i18n/locales/en.json`, `src/i18n/locales/fr.json`: Search Results/query/categories/returned counts/pagination/states, Member Profile/contact/access/fallback, Logs Refresh/invalid response; shared Retry/Previous/Next reused.
- `tests/admin-logs-search-profiles.test.mjs`: new rendered component, routing, privacy, request/cache and log regressions.
- `tests/cache-performance.test.ts`: includes the newly enabled visible-log request in the Administration baseline.
- `tests/cache-ui-regressions.test.mjs`: replaces obsolete quick-dropdown expectations with shared full-page submission/retry coverage.
- `tests/home-search-permissions.test.mjs`: tests the shared search filter instead of its previous inline declaration; denied/unknown content/count coverage retained.
- `tests/fixtures/features-server.mjs`, `tests/fixtures/features.jsx`: optional local QA server/page mounting the actual application router/components with explicitly test-only HTTP data. No production request is forwarded; mutations are blocked. Not imported by production startup/build scripts or the app bundle.
- `docs/admin-logs-search-member-profile-implementation.md`: this report.

## Verification results

| Verification | Result |
| --- | --- |
| TypeScript | `npx.cmd --no-install tsc --noEmit`: passed, exit 0 |
| Existing lint | `npm.cmd run lint`: passed, exit 0 |
| Targeted regressions | **37 passed, 0 failed** across Logs/search/profiles, cache/UI/performance, Home/permissions |
| Full automated suite | `npm.cmd test`: **242 passed, 0 failed, 0 skipped** |
| Production build | `npm.cmd run build`: passed, exit 0; existing large-chunk advisory |
| Git diff | `git diff --check`: passed |
| Local browser QA server | Started successfully with the installed Vite/configuration; stopped after browser work was stopped. Port 5179 confirmed no longer listening. |
| Actual browser testing / screenshots | **Not completed.** Browser host unavailable; native Chrome initially encountered concurrent user input. Computer Use then reported the user stopped it with physical Escape, so no further Computer Use calls were made. No screenshots of the new interfaces were captured. |
| Live HTTP | Read-only public search/OpenAPI/unauthenticated Logs checks above. No authenticated log/profile read or production mutation performed. |

Automated tests invoke current rendered JSX/handlers and query skip decisions with controlled data, exercise real RTK serialization/concurrent request deduplication/cache reopening, and test the existing final authorization policy. They are not substitutes for native browser rendering, responsive layout, focus restoration, or live backend ACL validation. The existing full suite also retains checkbox saves, role changes, Administration/Agenda counts, date behavior, Home/sidebar visibility, documents, and rich-content sanitization regressions.

## Remaining release checks

1. Resolve/review unauthenticated Members search visibility server-side; verify module/resource/field ACLs and totals with authorized accounts.
2. Establish pagination/continuation for queries exceeding the confirmed 100-result cap.
3. Verify authenticated Logs data, filtering, Load More, Refresh and Retry against the actual backend; do not clear production logs for testing.
4. Verify profile contact visibility with an authorized disposable member. Username is already defined as the combined first and last name.
5. Complete desktop/mobile native browser checks for Search click/Enter, accented queries, refresh/back/forward, result navigation, errors, member selection/switch/close/reopen, images, keyboard/focus restoration, and English/French switching. No feature is classified as live/browser verified in this report.

## Username correction — 2026-12-02

The owner confirmed that Archicopro Username is the combined first and last name. `MemberProfileModal.tsx` now displays that value using the existing name fields, with no lookup of a separate username property. Only an empty combined value uses the existing localized fallback. English/French labels, other profile fields, and authorization/privacy restrictions are preserved.

This follow-up changes only the modal, its focused regression test file, and this report. Tests cover both names, either name alone, surrounding whitespace, empty/missing names, ignoring a separate username property, both languages, and unchanged photo/contact/location/online details. TypeScript and the existing lint script passed (exit 0); the relevant profile/search/Home regression run passed **19 tests, 0 failures**. `git diff --check` passed. No backend, database, endpoint, or translation changes were required.
