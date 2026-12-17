# Security Summary

**Reviewed Files**: 28
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Open Database Rules | `firestore.rules` | 248–289 | All Firestore collections (`facts`, `facts_en`, `collections`, `collections_en`, `sources`, `photo_submissions`) allowed unauthenticated public reads, writes, edits, and deletions. | Critical | Fixed | Restricted writes/deletes and `photo_submissions` moderation/reads to verified Firebase Google Sign-In admin (`ibrahimrebwar88@gmail.com`) with strict field allowlists, types, sizes, and `http:`/`https:` URL validation; deployed rules to Firestore. |
| Hardcoded Admin PIN & Client Bypass | `src/types/history.ts`, `src/components/AdminPinModal.tsx`, `src/App.tsx` | 30–50 | Admin mode relied on a hardcoded PIN (`200076`) shipped in the client bundle and stored in `sessionStorage`, allowing any visitor to bypass admin authentication. | Critical | Fixed | Removed the hardcoded passcode and `sessionStorage` flag; replaced with real Firebase Google Sign-In (`signInWithPopup` + `onAuthStateChanged`) restricted to verified admin email `ibrahimrebwar88@gmail.com`. |
| Unauthenticated AI Endpoints | `server.ts` | 691–711, 929–949 | `POST /api/translate-fact` and `POST /api/translate-collection` could be called anonymously by anyone, exposing the server's `GEMINI_API_KEY` quota to abuse. | High | Fixed | Enforced same-origin checks, Firebase Admin ID token / signed admin bearer authentication, and per-IP rate limiting (60 req/min) on both AI translation routes. |
| Unauthenticated Telegram Admin Claim & Brute Force | `functions/_telegramBot.js` | 3073–3211 | An attacker could race to claim an unclaimed broadcast passcode or brute-force passcodes without rate limiting. | High | Fixed | Required authenticated admin bearer verification before `claim` succeeds and added per-IP lockout (8 failed attempts per 15-minute window -> HTTP `429`). |
| Telegram Webhook Fallback When Secret Unset | `functions/_telegramBot.js`, `server.ts` | 1894–1926, 353–364 | When `TELEGRAM_WEBHOOK_SECRET` was empty, `POST /api/telegram/webhook` accepted unauthenticated spoofed webhook payloads. | High | Fixed | Derived a deterministic HMAC-SHA256 webhook secret from `TELEGRAM_BOT_TOKEN` whenever `TELEGRAM_WEBHOOK_SECRET` is unset, failing closed externally while allowing internal polling dispatch. |
| Vulnerable NPM Dependencies | `package.json` | 13–66 | `express` (`4.21.2`) and `vite` (`6.x`) along with transitive dependencies had known high/moderate vulnerabilities. | High | Fixed | Upgraded `express` (`^4.22.3`), `vite` (`^8.4.4`), and updated lockfile dependencies, eliminating the actionable advisories. |
| Unsafe Image URI Schemes | `src/utils/imageUtils.ts` | 97–113 | `resolveImageUrl` could forward `javascript:`, `vbscript:`, `file:`, or SVG `data:` URIs instead of safe raster URLs. | Medium | Fixed | Blocked unsafe schemes and restricted inline `data:` URLs strictly to raster image MIME types (`png`, `jpeg`, `webp`, `gif`, `avif`). |
| Missing HTTP Security Headers & Image Proxy Rate Limit | `server.ts` | 444–560 | Server responses lacked `nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `Cross-Origin-Opener-Policy`, and image proxy routes had no rate limit. | Medium | Fixed | Disabled `x-powered-by`, added safe iframe/popup-compatible security headers, and added 120 req/min per-IP rate limiting on `/api/image/mega` and `/api/telegram/topic-photo`. |
| Unvalidated Photo Submission URLs & Legacy Secret Placeholder | `src/services/firestoreHistoryService.ts`, `.env.example` | 12 | Community photo suggestions accepted arbitrary strings and `.env.example` contained a literal Google Maps key string. | Low | Fixed | Enforced `http:`/`https:` URL parsing and length caps before submission and replaced the key literal in `.env.example` with a placeholder. |
| Public Client Google Maps API Key | `src/services/googleMapsSearchService.ts` | 47–48 | Google Maps browser API key is present as a client fallback and lacks programmatic referrer enforcement in code. | Low | Needs Follow-Up | Browser-side Google Maps keys are intentionally public; restrict this key in Google Cloud Console by **HTTP referrers** (your live app domains) and **Maps JavaScript / Geocoding / Places APIs** only. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| SSRF & Image Proxy Fetching | `server/megaImage.ts`, `server/watermarkImage.ts` | Enforces `http:`/`https:`, resolves DNS to block private/loopback/link-local/CGNAT IPs before fetching, uses manual redirects with hop re-validation, caps downloads at 12 MB, verifies magic bytes, and rasterizes SVGs. |
| SQL Database Queries | `src/db/telegramStore.ts` | Uses Drizzle ORM parameterized queries and conflict upserts; no raw string-interpolated SQL statements exist. |
| XSS & HTML Rendering | `src/components/`, `functions/_telegramBot.js` | React JSX escapes dynamic UI values (zero `dangerouslySetInnerHTML`/`innerHTML` sinks); Leaflet popups escape strings via `escapeHtml`; Telegram HTML templates escape fields via `escapeTelegramHtml`. |
| Cryptographic Passcode Hashing | `functions/_telegramBot.js` | Broadcast passcodes are salted and hashed with PBKDF2-SHA256 (`100,000` iterations) and compared in constant time (`timingSafeEqualString`). |
| Server-Side Secrets | `server.ts`, `functions/_telegramBot.js` | `GEMINI_API_KEY` and `TELEGRAM_BOT_TOKEN` are read solely on the server via `process.env` and never bundled into the browser client. |

---

## PoC Verification

### Unauthenticated Firestore Database Overwrite & Deletion
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Database Access Control |
| Impact | Critical |
| Affected File | `firestore.rules:248-289` |
| Test Scenario | Unauthenticated `updateDoc` / `deleteDoc` on `/facts/1` or unauthenticated `getDocs` on `/photo_submissions` |

#### How It Was Fixed
Deployed strict Firestore security rules (`firestore.rules`) that require a verified Google Sign-In Firebase ID token matching `ibrahimrebwar88@gmail.com` (`isAdmin()`) plus complete schema validation (`isValidFact`, `isValidCollection`, `isValidSource`, `isValidPhotoSubmissionAdminUpdate`) on all write/delete operations and admin reads of `/photo_submissions`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated client calls `setDoc(doc(db, 'facts', '1'), { ... })` | Request reaches Firestore security rules at `firestore.rules:248` |
| 2 | `allow create, update: if isAdmin() && isValidFact(...)` evaluates `isAdmin()` at `firestore.rules:14-19` | `request.auth != null` evaluates to `false` |
| 3 | Firestore rejects the write before touching stored documents | **Handled Safely (`PERMISSION_DENIED`)** |

#### Conclusion
**Fix Verified** - Visitors can read public encyclopedia records and submit pending photo suggestions, while only the signed-in administrator account can modify records or view moderation submissions.

---

### Hardcoded Admin Passcode & Client Storage Bypass
#### Summary
| Field | Value |
|---|---|
| Issue Type | Client-Side Authentication Bypass |
| Impact | Critical |
| Affected File | `src/components/AdminPinModal.tsx:53-68`, `src/services/firebase.ts:30-51` |
| Test Scenario | Setting `sessionStorage.setItem('kurdistan_admin_active', 'true')` or submitting `200076` from browser DevTools |

#### How It Was Fixed
Removed `ADMIN_SECRET_CODE` and `sessionStorage`-backed admin checks; `isAdmin` state in `src/App.tsx` is now driven solely by Firebase Auth (`onAuthStateChanged` + `isVerifiedAdminUser`) and backed server-side by `firestore.rules` and Firebase Admin ID token verification.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Attacker injects `sessionStorage.setItem('kurdistan_admin_active', 'true')` and reloads page | `src/App.tsx` calls `clearLegacyAdminStorage()` on mount |
| 2 | `subscribeToAdminAuth` in `src/services/firebase.ts:45-51` checks `onAuthStateChanged` -> `isVerifiedAdminUser(user)` | No verified admin Firebase session exists, so `isAdmin` remains `false` |
| 3 | Any direct API or Firestore write attempt without a signed Firebase ID token for `ibrahimrebwar88@gmail.com` fails both `firestore.rules` and backend checks | **Handled Safely** |

#### Conclusion
**Fix Verified** - Forging browser storage or reading client bundle code can no longer unlock admin privileges locally or against backend data stores.

---

### Unauthenticated AI Translation Quota Abuse
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing API Authentication & Rate Limiting |
| Impact | High |
| Affected File | `server.ts:691-711`, `server.ts:929-949` |
| Test Scenario | Anonymous `POST /api/translate-fact` with `{ "targetLanguage": "en", "fact": { "name": "Test" } }` and no `Authorization` header |

#### How It Was Fixed
Added origin enforcement (`isSameOriginWriteAllowed`), Firebase Admin ID token / signed admin bearer verification (`verifyAdminBroadcastBearer`), and a 60 requests/minute per-IP limiter on both `/api/translate-fact` and `/api/translate-collection`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Anonymous HTTP POST arrives at `/api/translate-fact` (`server.ts:691`) without a bearer token | Request enters route handler |
| 2 | `verifyAdminBroadcastBearer(webReq, telegramEnv)` runs (`server.ts:698`) and finds empty `Authorization` header | Returns `false` |
| 3 | Handler immediately returns HTTP `401` `{ code: 'UNAUTHORIZED' }` before calling `createGeminiClient()` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unauthenticated callers cannot consume server Gemini API translation quota.

---

### Unauthenticated Telegram Passcode Claim, Brute-Force & Spoofed Webhook
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unauthenticated Admin Claim & Missing Webhook Secret Fallback |
| Impact | High |
| Affected File | `functions/_telegramBot.js:1894-1926`, `functions/_telegramBot.js:3073-3211` |
| Test Scenario | Anonymous `POST /api/telegram/broadcast-auth` (`{"action":"claim","passcode":"1234"}`), repeated `login` guesses, and forged `POST /api/telegram/webhook` without `x-telegram-bot-api-secret-token` |

#### How It Was Fixed
Required `verifyAdminBroadcastBearer` (verified Google Admin token) before claiming an unset broadcast passcode, added an 8-attempt / 15-minute per-IP lockout (`429`), and derived a deterministic HMAC-SHA256 webhook secret from `TELEGRAM_BOT_TOKEN` whenever `TELEGRAM_WEBHOOK_SECRET` is empty.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Anonymous `POST /api/telegram/broadcast-auth` (`action: "claim"`) reaches `functions/_telegramBot.js:3200` | `verifyAdminBroadcastBearer` returns `false` -> returns HTTP `401` |
| 2 | 8 failed passcode attempts from the same IP reach `functions/_telegramBot.js:3074` | `isBroadcastAuthRateLimited(clientKey)` returns `true` -> HTTP `429` |
| 3 | Forged `POST /api/telegram/webhook` without matching secret arrives at `functions/_telegramBot.js:1920-1925` | `resolveEffectiveWebhookSecret` returns HMAC secret; header mismatch returns HTTP `401` |

#### Conclusion
**Fix Verified** - Passcode claiming, brute-forcing, and unauthenticated webhook spoofing are blocked even when optional secret environment variables are omitted.
