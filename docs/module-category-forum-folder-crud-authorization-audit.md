# Module, category, forum and folder CRUD authorization audit

Date: 2026-12-12

## Outcome and scope

Confirmed frontend Superuser-only restrictions were corrected for all four supported category systems, forum container creation/editing and eligible empty-container deletion, and document folder metadata changes. The existing module controls/dialogs are reused. Folder cascade deletion remains protected because its safe ordinary-member authorization cannot be established from this frontend's API contract.

The production pages were exercised in native Chrome with disposable local data. This verifies frontend behavior and request serialization, **not live backend authorization**. No production content, privileges, dependencies, backend endpoints, or API contracts were changed. No commit, push, or deployment was performed. The preceding Edit Member changes remain intact and are covered by the full regression suite.

## Existing architecture

- `permissionUtils.ts` consumes only server `permissions`, with independent `can_view`, `can_create`, `can_edit`, `can_delete`. No role/direct/effective permission arrays are merged. Role names grant no CRUD or administrative access.
- `usePermissions` observes the resolved authenticated session; active/non-deleted account rules and active-Superuser bypass remain unchanged.
- `PermissionRoute`, module guards, Home/navigation filtering, and read authorization use View. Granting Create/Edit/Delete does not expose a module without View. Existing content mutation contracts still use independent action grants; a direct Create call does not implicitly grant read/navigation access.
- `canModifyResource` retains canonical owner requirements for existing articles, events, trainings, TechnicoPro, documents, topics and posts. `can_post`, explicit unlocked-topic state, parent `can_upload`, and explicit `can_write` restrictions remain resource-level constraints.
- Protected writes fetch fresh `/user/users/me`, validate identity/session/account state, run endpoint-specific preflight, then call the existing endpoint. Ordinary changes re-read applicable targets. Unknown endpoints deny. Administrative read/write policies remain separate.
- Request errors propagate through `unwrap`; success/close happens after acknowledgment. 401 refresh/logout handling, 403 propagation, and targeted RTK invalidation remain in place.

## Confirmed defects: previous and corrected conditions

| Area | Before | After |
| --- | --- | --- |
| Article, Training, TechnicoPro category button/dialog | `canManageCategories = isSuperuser`; all three child actions used that flag | View plus any CRUD action opens management; each child action gets its independent matching grant |
| Agenda category controls | Button, open guard and all dialog actions used `isSuperuser` | Event View plus any CRUD action opens management; Create/Edit/Delete checked separately |
| All 12 category handlers/preflights | Page handlers returned for non-Superusers; endpoints were in `administrative` | Corresponding module View/action required in handler and mutation preflight; denied handler throws a translated error |
| Create-only category rows | Empty row-action wrapper remained | Wrapper rendered only when Edit or Delete is allowed |
| Forum containers | Create/Edit/Delete booleans and mutation preflight required Superuser | Forum View plus matching action; canonical accessible target for edit/delete; ordinary delete requires `topic_count === 0 && post_count === 0` |
| Forum rich-text image upload | New/edit forum path required Superuser; ordinary uploader treated forum containers as topic/post editors | Uses the container's Create/Edit policy and a client-only resource-kind locator; topic/post upload policies remain unchanged |
| Folder rename/name-color PATCH | UI `canEditDocument`, target guard and `updateFolder` preflight required Superuser | Document View/Edit plus target in the accessible folder tree; ordinary body restricted to existing `name`/`color_code` fields |
| Article edit during background detail fetch | `isFetchingDetail` hid the form/footer and made submit return even with matching loaded details | Matching usable data retains the editor and Save; missing/mismatched detail, denied authorization, active mutation and errors still block as before |

Folder upload capability is not reused as a rename permission: the business requirement permits document Edit holders to rename accessible folders. Upload/nested creation still require explicit parent upload capability. Forum containers are shared module resources; display `author_name` is not an ownership identifier. If canonical owner metadata is present, ordinary cross-owner changes are denied; existing topic/post ownership is always checked independently.

## Complete operation inventory and classification

Statuses describe the frontend implementation. Live server acceptance remains a release verification dependency for changed ordinary-member operations.

| Module | Operation | Status | Authorization / evidence |
| --- | --- | --- | --- |
| Articles | Create article, including initial draft/published | ALREADY WORKING | Article Create; route requires View. Existing create payload and RTK regressions pass. |
| Articles | Edit/publish/change status | FRONTEND FIXED | Article Edit + canonical author + resource restriction; existing policy retained, background-fetch UI blocker corrected and tested. |
| Articles | Delete article | ALREADY WORKING | Article Delete + canonical author; ordinary nonowner/missing-owner requests denied. |
| Articles | Category Create / Edit / Delete | FRONTEND FIXED | Article View + independent action; all three native browser requests verified. |
| Training | Create content | ALREADY WORKING | Training Create; existing create mapping and tests retained. |
| Training | Edit / Delete content | ALREADY WORKING | Independent action + `created_by.id`; positive/negative RTK and form tests retained. |
| Training | Category Create / Edit / Delete | FRONTEND FIXED | Training View + matching action; native POST/PATCH/DELETE, rejection/retry verified. |
| TechnicoPro | Create content | ALREADY WORKING | TechnicoPro Create; existing payload and tests retained. |
| TechnicoPro | Edit/publish / Delete content | ALREADY WORKING | Corresponding action + canonical author identity; conflicting/missing owner denies. |
| TechnicoPro | Category Create / Edit / Delete | FRONTEND FIXED | TechnicoPro View + matching action; native French POST/PATCH/DELETE verified. |
| Agenda / Events | Create event | ALREADY WORKING | Event Create; existing Agenda/Events handlers, payload and invalidation retained. |
| Agenda / Events | Edit / Delete event | ALREADY WORKING | Independent action + `created_by.id`; existing owner/resource tests retained. |
| Agenda | Category Create / Edit / Delete | FRONTEND FIXED | Event View + matching action; native French requests including existing color field verified. |
| Agenda | Register/unregister / participant access | ALREADY WORKING | Existing View/self-service and participant privacy/owner/admin rules retained. |
| Forums | Create forum container | FRONTEND FIXED | Forum View/Create; native Create-only POST verified. |
| Forums | Edit forum container | FRONTEND FIXED | Forum View/Edit + accessible canonical container; native Edit-only PATCH and refresh persistence verified. |
| Forums | Delete empty forum | FRONTEND FIXED | Forum View/Delete + accessible target + explicit zero topic/post counts; native Delete-only DELETE verified. |
| Forums | Delete nonempty/unresolved container | INTENTIONALLY RESTRICTED | Ordinary cascade deletion denied; Superuser path preserved. Counts missing/unknown also deny. |
| Forums | Create topic | ALREADY WORKING | Forum Create + explicit forum `can_post`; existing final handler/RTK tests retained. |
| Forums | Edit topic | ALREADY WORKING | Forum Edit + canonical topic author/resource restrictions. |
| Forums | Delete topic | ALREADY WORKING | Forum Delete + owner; ordinary target also needs `reply_count === 0`. Nonempty-topic cascade remains restricted. |
| Forums | Create reply/post | ALREADY WORKING | Forum Create + `can_post` + explicitly unlocked topic. |
| Forums | Edit / Delete reply/post | ALREADY WORKING | Independent action + canonical post author; no general moderation grant. |
| Forums | Pin / cross-owner moderation | INTENTIONALLY RESTRICTED | Existing active-Superuser policies retained. |
| Documents | Create root folder | ALREADY WORKING | Document Create; existing root handler/endpoint; native ordinary POST verified. |
| Documents | Create nested folder | ALREADY WORKING | Create + verified parent `can_upload`; native POST includes parent ID; denied parent exposes no controls. |
| Documents | Rename root/nested folder | FRONTEND FIXED | View/Edit + accessible tree target; both native PATCH requests verified. |
| Documents | Other existing folder metadata PATCH (color) | FRONTEND FIXED | Same endpoint policy, restricted ordinary body; direct RTK color PATCH tested. Existing UI exposes rename, not a new color editor. |
| Documents | Delete root/nested folder as ordinary member | INTENTIONALLY RESTRICTED | No trusted cascade-delete capability in contract. See backend limitation below; `document.delete` still permits eligible owned-file deletion. |
| Documents | Folder deletion as active Superuser | ALREADY WORKING | Existing confirmation, cascade invalidation and RTK tests retained; no production deletion performed. |
| Documents | Upload file | ALREADY WORKING | Document Create + verified destination upload capability; original file/multipart handling retained. |
| Documents | Rename file / Delete file | ALREADY WORKING | Corresponding action + canonical `uploaded_by.id`, verified folder/target association; direct RTK owner/nonowner tests retained. |
| Documents | Preview/download | ALREADY WORKING | Existing authenticated preview/download and View/resource filtering retained; dedicated regressions pass. |
| Administration | Roles, member permissions, Superuser assignment, logs, backups, settings, exports, access assignments | INTENTIONALLY RESTRICTED | Existing active-Superuser route, controls and preflight retained. Module CRUD grants no administrative access. |

There is no independent forum-category endpoint: `ForumCategory` is an alias for `ForumListItem`, and the sidebar's forum categories are the same forum containers. No duplicate manager was added. No category/forum reorder mutation exists; `CategoryManagerDialog.orderedIds` only stabilizes display order. No document/folder move or file-replacement endpoint/control exists. These unsupported operations were not invented.

No operation is labelled BLOCKED BY BACKEND merely because it was previously denied by frontend policy. Actual backend support for changed ordinary-member writes **REQUIRES LIVE VERIFICATION**.

## UI, mutation and resource boundaries

The four category managers, Forum New/Edit/Delete controls, folder grid/list Rename controls, existing forms, confirmations, icons and translated labels are reused. Category management opens for any single matching CRUD grant. Empty category row action groups are absent. Forum row actions are computed per target, so a Delete-only member sees no empty action menu on a protected nonempty forum.

The new policy is enforced at rendering/opening/submission and the final mutation boundary. Forum preflight uses existing bounded paginated forum reads and exact IDs. Folder metadata preflight reads the existing accessible folder tree and exact root/nested IDs. Missing/inaccessible targets and failed reads deny writes. Client-only upload locators are stripped before sending the API request; no backend payload/endpoint changed.

Category association/deletion validation remains server-owned; 403/validation failures do not close child forms or show success. Resource-permission assignment APIs remain administrative. Document folder deletion retains the existing destructive-action confirmation and subtree invalidation for authorized administrators.

## Permission matrix results

| Scenario | Automated result | Native browser observation |
| --- | --- | --- |
| A: View only | All four category mappings, forum/folder policies and controls deny writes | Agenda visible; category/event management controls absent |
| B: View + Create only | Category Create only; forum Create only; existing folder-create policy retained | Article category and forum creation succeeded; Edit/Delete absent; root/nested folders created |
| C: View + Edit only | Category Edit only; eligible forum edit/folder rename only | Article category, forum and root/nested folder edits succeeded; Create/Delete absent |
| D: View + Delete only | Category Delete only; empty forum deletion only; ordinary folder cascade denied | Article category and empty forum deletion succeeded; nonempty forum had no Delete action |
| E: View + all CRUD | All eligible actions allowed | Training, TechnicoPro and Agenda category CRUD succeeded |
| F: no View, CRUD granted | Module routes remain inaccessible; category/forum management and folder metadata preflight deny | Agenda displayed translated access restriction |
| G: active Superuser | Existing action/owner bypass, administration and cascade paths retained | Agenda management controls available |
| H: inactive / deleted | Eligibility checks deny | Both suspended and deleted fixture actors saw restricted access |
| I: resource denied | Hidden/missing folder/forum, explicit `can_write:false`, foreign owners, posting/upload denial, locks and nonempty cascades deny | Read-only parent had no New Folder/Upload; forum with topics had no Delete action |

Feature-isolation tests grant only the intended category feature and reject raw role/direct grants despite final denial. Existing cross-owner and account-eligibility tests exercise unchanged content operations. Matrix tests use real RTK endpoints and captured successful/rejected requests; UI tests execute production handlers and render production JSX branches/dialog controls.

## Actual browser verification

Browser DOM automation was unavailable; native Chrome clicks and keyboard form actions were used. The local fixture mounts production Articles, Training, TechnicoPro, Agenda, Forums and DocumentLibrary components, the production permission route, real Redux/RTK middleware, translations and dialogs. It seeds a resolved disposable ordinary session; it does not exercise a real login/password flow. Every API fetch terminates in memory. Fixture data and captured requests persist in test-origin session storage for page reload verification.

Captured operations: 12 successful category writes; one rejected Training category PATCH followed by successful retry; forum POST/PATCH/DELETE; root/nested folder POST/PATCH; and an additional mobile article-category PATCH. Category names reflected acknowledged saves in parent lists; deleted rows disappeared. A browser reload retained the forum's edited name before deletion. The later reloaded session retained prior category deletion results. The native inspection output recorded actual parsed request paths, query parameters, JSON/multipart data, saved folder names, and no console errors.

Representative captured requests:

```text
POST /articles/article-categories
{"name":"Article ordinary CRUD","description":null}

PATCH /events/event-categories/event-new-4
{"name":"Agenda modifie","description":null,"color_code":"#F2C41E"}

POST /forums/forums?name=Forum+ordinaire+CRUD&forum_type=general
multipart body: no thumbnail selected

PATCH /forums/forums/forum-new-5?name=Forum+ordinaire+modifie&description=Disposable+forum&forum_type=general

POST /documents/documents/folders
{"name":"Ordinary nested folder","parent_id":"folder-root"}

PATCH /documents/documents/folders/folder-new-7
{"name":"Ordinary nested renamed"}
```

Desktop controls/forms and independent grants were tested at the normal maximized viewport. French category, forum and folder workflows passed. Chrome responsive mode was explicitly set to **390 x 844**; a native fixture-inspection click measured that actual DOM viewport, and an Edit-only French article-category PATCH succeeded through the production mobile dialog. The phone-sized document layout was also inspected. Every operation was not repeated at every viewport/language/matrix combination; shared-dialog responsive verification and automated matrix coverage complement the desktop request checks.

The test tab and temporary server were closed. Repeat with:

```powershell
$env:VITE_API_BASE_URL='http://127.0.0.1:5181/fixture-api'
node tests/fixtures/module-crud-server.mjs
```

Open localhost port 5181 at `/articles`, `/trainings`, `/technicopro`, `/agenda`, `/forums`, or `/documents`. Fixture scenario A-F matches the matrix, G is Superuser, H suspended and J deleted. The fixture also supports rejection, held/released refetches, language switching, and DOM/request inspection. It is not imported by the production entry or included in the production build.

## Exact files modified for this audit

- `src/components/ui/CategoryManagerDialog.tsx`
- `src/pages/Articles.tsx`
- `src/pages/Trainings.tsx`
- `src/pages/TechnicoPro.tsx`
- `src/pages/Agenda/Agenda.tsx`
- `src/pages/Forums.tsx`
- `src/pages/DocumentLibrary.tsx`
- `src/redux/features/auth/resourceAuthorization.ts`
- `src/redux/features/api/mutationAuthorization.ts`
- `tests/frontend-authorization.test.ts`
- `tests/module-crud-ui.test.mjs`
- `tests/fixtures/module-crud.jsx`
- `tests/fixtures/module-crud-server.mjs`
- `RBAC_GUIDE.md`
- `docs/article-authorization.md`
- `docs/frontend-authorization.md`
- `docs/module-category-forum-folder-crud-authorization-audit.md`

The already-dirty AdminPanel/MemberDirectory/member-form test files and Edit Member report/fixtures belong to the preceding task; this audit preserves those changes.

## Technical verification — original CRUD implementation

- TypeScript and existing lint script passed; lint is `tsc --noEmit` in this repository.
- Targeted CRUD UI/policy suite: **30 passed, 0 failed, 0 skipped**.
- Full automated suite: **266 passed, 0 failed, 0 skipped**.
- Production build passed, with the existing large-chunk advisory. Installed Vite/esbuild required approved execution outside the filesystem sandbox to resolve the workspace config.
- `git diff --check` passed. New report/test/fixture files also passed a separate trailing-whitespace check.

The full suite includes Edit Member boolean/reset fixes, permissions Save, inherited null-ID placeholders, individual POST/PATCH, role editing, Home/navigation, counts/logs, search, online profiles, document previews/downloads, calendar, authorization/session handling, and cache invalidation regressions. These flows were not all manually re-exercised in the browser during this audit.

## Backend limitations and release blockers

1. **Folder cascade deletion:** `DocumentFolder` exposes ID, parent, visible children, count and `can_upload`; it has no immutable creator or trusted delete/cascade authorization capability. Hidden descendants cannot be proven absent from a filtered tree. Ordinary folder deletion remains intentionally restricted in both UI and final preflight. This is not a confirmed backend rejection. A safe ordinary-member deletion contract/atomic backend check must be verified before relaxing it.
2. **Changed ordinary-member endpoints:** staging/live acceptance of category CRUD, forum container CRUD and folder metadata PATCH has not been tested. A local fixture cannot establish server authorization. Before release, verify independent grants, 401/403 behavior and resource restrictions using disposable authenticated members against the real server.
3. **Forum deletion counts:** ordinary deletion requires both exact zero counts from a fresh accessible forum list; nonempty/missing-count targets deny. Live verification must establish that counts include all descendants and the server authorizes atomically against concurrent changes. Existing bounded lookup limits (100 pages of 100) are unchanged; unresolved targets deny.
4. **Unchanged content workflows:** automated positive/negative ownership tests pass, but all content creation/edit/delete and rich-text upload flows were not manually repeated against a live backend. Do not interpret ALREADY WORKING as a new backend security certification.

No backend limitation was bypassed, no administrative access was delegated, and no unsupported endpoint was introduced. The frontend corrections are verified locally; live authorization acceptance and safe cascade semantics remain explicit release checks.

## Focused follow-up: remaining folder and nonempty-forum DELETE authorization

Investigation date: 2026-12-12. This follow-up covers only the two remaining deletion restrictions. The preceding local CRUD implementation remains accepted; the full audit was not repeated.

### Decision and evidence boundary

**Retain the current guards pending backend verification.** The investigation confirmed the existing authenticated DELETE contracts, but could not establish whether the backend already safely permits ordinary-member cascade deletion. This is **not** a finding that the backend requires Superuser status or that its implementation is unsafe. It is an unresolved authorization/atomicity question. Missing frontend capability fields alone do not justify a permanent Superuser-only business rule: verified checks inside the existing DELETE handlers could be sufficient without any new API field.

No production authorization, CRUD handler, confirmation, translation or cache-invalidation code was changed in this follow-up. Ordinary folder deletion remains blocked, and ordinary nonempty-forum deletion remains blocked. The existing ordinary empty-forum and active-Superuser paths are preserved.

### Backend source and public contract investigation

- The available checkout and sibling workspace inventory contained no identified Archicopro backend source or backend tests. The configured Git remote identifies the frontend repository only.
- Connected GitHub repository discovery returned HTTP 403 with the linked-account suspension message. No backend code could be retrieved through that connection. The requested backend repository/path or disposable staging environment was not supplied during this investigation.
- Read-only public API requests succeeded. The root OpenAPI document contains no paths; the mounted Documents and Forums schemas expose the existing module paths. No live DELETE request, authenticated production data request or production privilege change was performed.

| Observed public contract | Documents | Forums |
| --- | --- | --- |
| Source | [Documents OpenAPI](https://api.archicopro.cloud/documents/openapi.json) | [Forums OpenAPI](https://api.archicopro.cloud/forums/openapi.json) |
| Document GET status | 200 | 200 |
| Mounted base | `/documents` | `/forums` |
| DELETE path inside mounted app | `/documents/folders/{folder_id}` | `/forums/{forum_id}` |
| Actual existing URL | `DELETE /documents/documents/folders/{folder_id}` | `DELETE /forums/forums/{forum_id}` |
| Handler identifier from operation ID | `delete_folder_documents_folders__folder_id__delete` | `delete_forum_forums__forum_id__delete` |
| Authentication | OAuth2 bearer requirement with empty documented scopes | OAuth2 bearer requirement with empty documented scopes |
| Target | Required UUID path parameter | Required UUID path parameter |
| Success | 204, no response body | 204, no response body |
| Other documented response | 422 validation error | 422 validation error |
| Delete grant, target ACL, descendant authorization, hidden-content policy | Not documented | Not documented |
| Cascade/transaction implementation | Not documented | Not documented |

The relevant list/detail 200 response schemas are untyped `{}` in these public documents. They neither establish a deletion capability nor prove that no such field exists in actual responses. Bearer authentication does not prove module Delete authorization. A documented 204 does not prove that descendant ACLs are checked, deletion is atomic, or related files are handled safely. The omission of 401/403 from the generated schema does not imply those denials are absent at runtime.

The exact relevant public contract excerpts are saved in [container-delete-openapi-2026-12-12.json](evidence/container-delete-openapi-2026-12-12.json). This evidence is documentation, not a mocked or live authorization result.

### Existing frontend enforcement and confirmations

| Boundary | Folder DELETE | Forum DELETE |
| --- | --- | --- |
| Render/open/confirm | `canDeleteFolders = isSuperuser`; `canChangeTarget` resolves the target from the accessible tree and calls `canDeleteFolder` | `canDeleteForum(id)` resolves the list target and calls `canManageForum` for Delete |
| Ordinary member | Folder helper currently requires active Superuser even with document View/Delete | Forum View/Delete plus target/resource checks; explicit zero topic and post counts required |
| Final mutation preflight | `deleteFolder` remains in the administrative set after fresh profile validation | `deleteForum` validates forum View/Delete and re-reads the exact accessible forum before the empty-container rule |
| Superuser | Existing eligible-Superuser bypass retained | Existing eligible-Superuser bypass retained, including nonempty forums |
| Confirmation | Existing translated folder-and-all-contents warning | Existing translated warning that topics/messages may also be removed |
| Cache behavior | Existing subtree, folder-content, permission, download-descriptor and projection invalidation | Existing forum/topic/post/pinned/projection/statistics invalidation |

The existing English/French confirmation keys remain `documentLibraryPage.deleteFolderMessage` and `forumsPage.deleteForumMessage`. They were exercised in French in the native browser. No new endpoint, request option, ACL flag or inheritance rule was introduced.

### Precise backend handover

**Owner:** the backend maintainer of the existing `delete_folder` and `delete_forum` handlers, their authorization dependencies, descendant-query services and database/storage deletion code.

First determine whether the current implementation already satisfies the following checks. If it does, supply the backend commit and relevant handler/service/tests; no backend or API change is presumed necessary. If it does not, implement the checks inside the existing endpoints before relaxing frontend restrictions.

1. **Actor and independent module actions:** derive identity and active/non-deleted status from the authenticated server context. Ordinary folder deletion requires final document View and Delete; ordinary forum deletion requires final forum View and Delete. Create/Edit must not be required or substituted for Delete. Preserve the eligible-Superuser rule and deny ineligible Superusers.
2. **Canonical target access:** resolve the requested UUID server-side and apply the existing resource-level policy. An accessible name, `can_upload`, `can_post`, a client-supplied owner, and a role name are not evidence of Delete authority. Preserve the server's existing denial/concealment semantics.
3. **Complete descendant authorization:** resolve the full database subtree, including folders/documents and forum topics/replies that the caller's filtered list does not expose. Apply the product's actual applicable descendant restrictions. A restricted descendant must not be silently removed because its parent was visible; if whole-cascade authorization exists, identify the authoritative policy that grants it. Do not infer authorization from visible counts or a preflight traversal in the browser.
4. **Atomicity and races:** provide the actual transaction/locking or equivalent implementation that keeps authorization and the deletion set consistent. Tests must cover a child insertion/move, descendant ACL change and actor-permission change around the delete operation. A failed authorization must leave target and descendants unchanged; a separate list request followed by DELETE is not an atomic authorization guarantee.
5. **Database and file effects:** identify the real cascade relationships and document-storage cleanup behavior. Ensure rejected deletion causes no record or file loss, and that permitted deletion handles file cleanup consistently with commit/failure handling. Frontend cache invalidation is not evidence that physical storage was deleted safely.
6. **Evidence to return:** exact backend revision, current policy/handler locations, cascade relations, authorization/transaction tests, sanitized disposable actor grants and resource ACLs, request/status pairs, and before/after database/storage results. Use the existing 204 contract if already implemented; do not add speculative capability fields or replacement endpoints to satisfy this handover.

Required disposable backend cases:

| Case | Evidence required before ordinary deletion is enabled |
| --- | --- |
| Empty root folder / empty nested folder | View+Delete only succeeds when target access permits; Create/Edit are false |
| Folder containing documents and nested folders | Authorized complete cascade succeeds; all affected records/files are accounted for |
| Folder with restricted/hidden descendants | Existing resource restrictions are enforced over the full subtree, with no unauthorized partial deletion |
| Empty forum | Independent View+Delete succeeds; current frontend empty-forum behavior remains compatible |
| Forum containing topics and replies | Full descendant policy is enforced; permitted cascade succeeds and restricted cases leave everything intact |
| Missing View / missing Delete / inaccessible target | Denied with no side effects; raw client role/owner/capability assertions do not authorize |
| Active Superuser / inactive or deleted account | Existing eligible-Superuser behavior is retained; ineligible accounts deny |
| Concurrent descendant or permission changes | Backend authorization/deletion remains consistent and atomic |

Once that evidence establishes safe ordinary deletion, the frontend follow-up is small: remove `deleteFolder` from the blanket administrative policy, apply document View/Delete and verified resource rules at render/confirm/preflight, and remove the nonempty-forum restriction only where the established backend cascade policy permits it. Retain the existing confirmations, translated errors and invalidation. No new frontend authorization architecture is required.

### Focused local browser verification

The existing production React pages, dialogs, permission route, store and RTK mutation middleware were exercised with the deletion fixture on localhost port 5182. Only simulated API data was deleted. This fixture implements the retained frontend policy for regression testing; its success cannot be used to assert backend safety.

| Scenario | Native browser result |
| --- | --- |
| Ordinary View+Delete, Create/Edit false | Empty-root, nested and document-containing folder Delete controls absent, as expected under the retained guard; zero folder DELETE requests from that actor |
| Filtered descendants | The ordinary fixture tree omitted a restricted child; the Superuser tree showed it. This demonstrates why the visible tree is insufficient evidence of safe cascade deletion |
| Ordinary empty forum | Delete control present; confirmed DELETE to `forum-empty`; fixture returns 204; forum disappears |
| Ordinary nonempty forum | Forum with one topic/two replies represented by counts had no Delete control |
| View only | Neither empty nor nonempty forum exposed Delete |
| Superuser empty root / nested folder | Existing French confirmation followed by DELETE; each folder disappeared after refresh |
| Superuser folder containing a document | Existing confirmation followed by DELETE; folder removed from fixture state |
| Superuser root with restricted descendant | Existing cascade warning shown; DELETE removed root and remaining descendant from the Superuser fixture state |
| Superuser nonempty forum | Delete action present; simulated 403 showed the error and retained the forum; retry succeeded and the forum disappeared |
| Reload and errors | Browser reload retained the completed deletions; final captured state contained no fixture folders/forums; console-error list empty |

The nonempty-forum browser fixture represents descendants through list counts; automated cache tests separately seed topic/post/pinned data. Neither test proves real database cascades, hidden-descendant access checks or physical file removal. Successful fixture container deletes use the observed 204/no-body response format. One simulated rejected request returned 403. Final native inspection captured four folder DELETEs, one ordinary empty-forum DELETE, one rejected Superuser nonempty-forum DELETE and its successful retry, all confined to localhost. The temporary browser tab and server were closed after verification.

To repeat only this focused fixture:

```powershell
$env:VITE_API_BASE_URL='http://127.0.0.1:5182/fixture-api'
$env:CRUD_FIXTURE_PORT='5182'
node tests/fixtures/module-crud-server.mjs
```

Open `/documents` or `/forums` on that port. Scenario D is the ordinary View+Delete actor, A is View-only and G is the disposable Superuser. Port 5181 retains the preceding CRUD fixture behavior.

### Follow-up changes and verification

Only these files were added/extended for this deletion follow-up:

- `tests/container-delete-authorization.test.ts`: six focused real-RTK regressions covering retained restrictions, independent grants, fresh-profile denial, 204 responses, server 403 and descendant-cache invalidation.
- `tests/fixtures/module-crud.jsx`: isolated port-5182 deletion cases and simulated deletion responses; existing production components reused.
- `tests/fixtures/module-crud-server.mjs`: optional local fixture port selection.
- `docs/evidence/container-delete-openapi-2026-12-12.json`: observed public DELETE contract excerpts.
- This report: focused findings, handover, browser evidence and limits.

Production authorization, delete handlers, confirmations, translations and cache invalidation remain unchanged. Earlier accepted work in the dirty workspace was preserved.

Current verification:

- TypeScript / existing lint: passed (`tsc --noEmit`; the existing lint script also runs TypeScript).
- Focused deletion tests: **6 passed, 0 failed**.
- Targeted deletion/policy/UI/cache suite: **70 passed, 0 failed, 0 skipped**.
- Full suite: **272 passed, 0 failed, 0 skipped**.
- Production build: passed with explicit exit code 0 and the existing large-chunk advisory. A redirected PowerShell invocation initially returned a shell error while reporting Vite success; the direct invocation confirmed successful completion.
- Diff/whitespace validation: `git diff --check` and a separate trailing-whitespace check of the follow-up files passed; the saved contract evidence parsed successfully.

**Remaining blocker:** obtain the backend implementation/tests or an authoritative deletion policy plus a disposable staging environment. The public schemas establish endpoint shape/authentication only. Neither safe ordinary-member cascades nor a backend Superuser-only requirement has been established; these two ordinary deletion cases remain unenabled pending that evidence.
