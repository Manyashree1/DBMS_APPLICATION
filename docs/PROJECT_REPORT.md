# FindIT — Campus Lost Property Recovery and Ownership Verification System
## Complete Academic Project Report Material & Group Work Distribution

---

## 1. Title & Project Identity
- **Project Name:** FindIT
- **Full Title:** Campus Lost Property Recovery and Ownership Verification System
- **Subject Domain:** Relational Database Management Systems (RDBMS) & Full-Stack Web Engineering
- **Architecture:** `React 19 Frontend → Express.js REST API → MySQL 8.0+ (InnoDB) / SQLite 3 Fallback`

---

## 2. Abstract
FindIT is a centralized campus lost-and-found management platform engineered to replace fragmented messaging groups and paper registers with a normalized relational database workflow. Students and campus personnel can report lost belongings, log discovered items, automatically discover candidate matches via deterministic scoring, answer encrypted ownership verification challenges, track physical item custody across campus desks, and complete verified handovers backed by ACID database transactions.

---

## 3. Problem Statement
Campus lost property recovery typically relies on informal social media posts, manual logbooks, and unverified verbal claims. This leads to:
1. Duplicate or lost reports without structured search or categorization.
2. False ownership claims when distinguishing item details are posted publicly.
3. No chain-of-custody accountability when items move between building desks and central security storage.
4. Race conditions when multiple claimants request the same high-value item simultaneously.

---

## 4. Objectives
- Design a strictly **3NF normalized 12-table relational schema** in MySQL 8.0+ with foreign key integrity, `CHECK` constraints, views, and stored procedures.
- Prevent fraudulent claims by isolating `private_identifying_details` and encrypting `verification_questions.expected_answer` with **AES-256-GCM**.
- Guarantee atomic state transitions and concurrency safety using **3 multi-table SQL transactions** (`FOR UPDATE` row locking).
- Implement role-based access control (**RBAC**) separating `STUDENT`, `STAFF`, and `ADMIN` workflows.
- Provide real SQL-driven administrative analytics (12 metrics covering KPIs, category breakdowns, building hotspots, monthly trends, and claim statuses).

---

## 5. Scope & Role Definitions
- **Public / Guest:** View public catalog of `AVAILABLE`/`RESERVED`/`RETURNED` found items, filter by category/location/search keyword, view live SQL recovery KPIs, inspect item details (without private verification answers).
- **STUDENT:** Register/login, submit lost reports (with hidden identifying details) and found reports, review automatic match suggestions, submit ownership claims with verification answers, withdraw pending claims, and track report/claim status.
- **STAFF:** Access Campus Administrative Console, verify individual claimant question answers (`CORRECT`/`INCORRECT`), execute physical custody transfers (Transaction 3), moderate item intake status (`AVAILABLE`/`ARCHIVED`), and execute verified handovers (Transaction 2). Cannot approve/reject claims or block user accounts.
- **ADMIN:** Full system authority including Transaction 1 (Claim Approval/Rejection with row locking), Transaction 2 (Handover), Transaction 3 (Custody Transfer), and User Account Management (`ACTIVE`/`BLOCKED`).

---

## 6. Existing System vs. Proposed System

| Dimension | Informal Chat / Paper Registers | FindIT (Proposed Relational DBMS System) |
| :--- | :--- | :--- |
| **Data Structure** | Unstructured messages, missing fields | 12 normalized 3NF tables with strict FK & CHECK constraints |
| **Ownership Proof** | Public comments expose item secrets | Private identifying details + AES-256-GCM encrypted verification Q&A |
| **Concurrency** | Conflicting verbal promises | `SELECT ... FOR UPDATE` row-locking transaction prevents double approval |
| **Chain of Custody** | Untracked desk handoffs | Append-only `custody_records` audit trail + current pointer sync |
| **Reporting & Metrics** | Manual counting | Real-time SQL `GROUP BY`, `JOIN`, `DATE_FORMAT`, views & stored procedure |

---

## 7. System Architecture
```
[ React 19 + TypeScript + Tailwind CSS SPA ]
                     │
        HTTPS / REST JSON (Bearer + HTTP-only Cookie JWT)
                     │
[ Node.js + Express.js Backend ]
  ├── Auth & RBAC Middleware (bcryptjs, JWT, Sliding-Window Rate Limiter)
  ├── Deterministic Matching Engine (matchingService.ts)
  ├── AES-256-GCM Crypto Utility (crypto.ts)
  ├── Multer Image Upload Pipeline (MIME & 5MB validation)
  └── Dual-Dialect Database Pool (db.ts)
                     │
     ┌───────────────┴───────────────┐
     ▼                               ▼
[ MySQL 8.0+ InnoDB ]      [ SQLite 3 WAL Fallback ]
  (Primary Academic DB)     (Container / Dev Runtime)
```

---

## 8. Technology Stack Justification
- **React 19 + TypeScript + Vite:** Component modularity, strict static typing (`tsc --noEmit`), and fast SPA rendering.
- **Tailwind CSS + Lucide Icons + Recharts:** Clean accessible campus dashboard UI and responsive data visualizations.
- **Node.js + Express.js:** Lightweight REST API layer supporting transactional pooling, Multer uploads, and middleware RBAC enforcement.
- **MySQL 8.0+ (`mysql2/promise`):** Industry-standard InnoDB engine supporting ACID transactions, `SELECT ... FOR UPDATE` row locks, `CHECK` constraints, views, and stored procedures.
- **SQLite 3 (`better-sqlite3`) Fallback:** High-fidelity embedded relational mode with mirrored 12-table DDL, foreign keys, `CHECK` constraints, and `BEGIN IMMEDIATE` serialization when a live MySQL daemon is absent.

---

## 9. Data Flow Diagram — Level 0 (Context Diagram)

```mermaid
flowchart LR
    Student((Student / Finder))
    Staff((Campus Staff))
    Admin((Administrator))
    FindIT[("0.0 FindIT Recovery & Verification System")]

    Student -- "Lost/Found Reports, Match Decisions, Claims & Verification Answers" --> FindIT
    FindIT -- "Match Suggestions, Catalog Listings, Claim & Handover Status" --> Student

    Staff -- "Intake Moderation, Answer Checks, Custody Transfers, Handover Execution" --> FindIT
    FindIT -- "Custody Queues, Decrypted Expected Answers, Handover Receipts" --> Staff

    Admin -- "Claim Approval/Rejection, User Moderation, Handover & Custody Actions" --> FindIT
    FindIT -- "12 SQL Analytics Metrics, Audit Trails, Verification Evidence" --> Admin
```

---

## 10. Data Flow Diagram — Level 1 (Core Processes)

```mermaid
flowchart TB
    Student((Student)) --> P1["1.0 Authentication & Session (JWT + bcrypt)"]
    P1 --> D1[(users)]

    Student --> P2["2.0 Lost & Found Intake"]
    P2 --> D2[(lost_reports / found_items / report_images)]
    P2 --> P3["3.0 Deterministic Matching Engine"]
    D2 --> P3
    P3 --> D3[(match_suggestions)]

    Student --> P4["4.0 Ownership Claim & Verification"]
    P4 --> D4[(claims / verification_questions / claim_responses)]

    Admin((Admin / Staff)) --> P5["5.0 Atomic Transactions (Approve / Custody / Handover)"]
    D4 --> P5
    P5 --> D5[(custody_records / handover_records)]

    Admin --> P6["6.0 SQL Analytics & Governance"]
    D1 & D2 & D4 & D5 --> P6
```

---

## 11. Use-Case Diagram

```mermaid
flowchart LR
    subgraph Actors
        S[Student / Finder]
        ST[Campus Staff]
        A[Campus Admin]
    end

    subgraph FindIT System
        UC1(Browse & Filter Found Items)
        UC2(Report Lost Item & View Auto-Matches)
        UC3(Report Found Item & Attach Security Question)
        UC4(Submit / Withdraw Ownership Claim)
        UC5(Verify Answers & Log Custody Transfer - Tx 3)
        UC6(Execute Verified Handover - Tx 2)
        UC7(Approve / Reject Claim with Row Lock - Tx 1)
        UC8(Manage Campus Users & View 12 Analytics)
    end

    S --> UC1
    S --> UC2
    S --> UC3
    S --> UC4

    ST --> UC1
    ST --> UC3
    ST --> UC5
    ST --> UC6

    A --> UC5
    A --> UC6
    A --> UC7
    A --> UC8
```

---

## 12. ER Diagram Explanation
FindIT models **12 core relational entities** (see `database/ER_DIAGRAM.md`):
- `users`, `categories`, and `campus_locations` serve as normalized master entities.
- `lost_reports` and `found_items` store property records with `report_images` enforcing single-parent XOR ownership (`chk_image_parent`).
- `match_suggestions` resolves the M:N matching relationship between lost and found records.
- `claims`, `verification_questions`, and `claim_responses` implement multi-question ownership verification with `UNIQUE(found_item_id, claimant_user_id)` and `UNIQUE(claim_id, question_id)`.
- `custody_records` preserves immutable chain-of-custody logs, while `handover_records` enforces 1:1 handover completion (`claim_id UNIQUE`).

---

## 13. Relational Schema & Table Descriptions
See `database/RELATIONAL_SCHEMA.md` and `database/schema.sql` for complete DDL, composite indexes, `view_available_found_items`, and `sp_location_recovery_report`.

---

## 14. Normalization Justification
See `database/NORMALIZATION.md` for formal proofs verifying **1NF** (atomic scalar attributes, extracted photos/questions/custody), **2NF** (single-attribute surrogate PKs + full composite candidate-key dependency), and **3NF** (elimination of transitive dependencies via `categories`, `campus_locations`, `users`, `custody_records`, and `handover_records`).

---

## 15. Core SQL Queries (12 Analytics Queries)
All 12 evaluator queries are stored in `database/sample_queries.sql` and power `GET /api/dashboard/admin`:
1. Total Lost, Found, Recovered, Unclaimed Counts & Recovery Rate (`SELECT` scalar subqueries).
2. Category-Wise Lost vs. Found Breakdown (`LEFT JOIN` + `GROUP BY` + `ORDER BY`).
3. Campus Building Activity Hotspots (`campus_locations` multi-table `LEFT JOIN`).
4. Unclaimed Available Found Items with Zero Claims (`LEFT JOIN` + `WHERE cl.claim_id IS NULL`).
5. Students with Multiple Lost Reports (`GROUP BY` + `HAVING COUNT(...) > 1`).
6. Claims Resolution Breakdown by Status (`GROUP BY status` + percentage).
7. Chronological Chain-of-Custody Audit Trail (`ORDER BY cr.created_at ASC`).
8. Average Recovery Time in Hours/Days (`TIMESTAMPDIFF` aggregate).
9. Monthly Lost vs. Found & Handover Trends (`UNION ALL` + `DATE_FORMAT(..., '%Y-%m')`).
10. High-Confidence System Match Suggestions (`match_score >= 80` multi-table join).
11. Public Catalog View Query (`SELECT * FROM view_available_found_items`).
12. Location Recovery Stored Procedure (`CALL sp_location_recovery_report()`).

---

## 16. Transaction Management & Concurrency Control
1. **Transaction 1 — Claim Approval (`PATCH /api/admin/claims/:id/review`):**
   - Begins transaction, locks target claim (`FOR UPDATE`), verifies claim is `PENDING` or `UNDER_REVIEW`, locks `found_items` row (`FOR UPDATE`), verifies item is `AVAILABLE` and no other claim is `APPROVED`, updates claim to `APPROVED` and item to `RESERVED`, then commits (or rolls back on conflict with HTTP `409`).
2. **Transaction 2 — Verified Handover (`POST /api/admin/claims/:id/handover`):**
   - Begins transaction, locks claim and `found_items` row (`FOR UPDATE`), validates `claim.status === 'APPROVED'`, `found_item.status === 'RESERVED'`, valid location FK, and absence of prior handover (`409` on duplicate), inserts into `handover_records` and `custody_records` (`HANDED_OVER`), updates `found_items.status = 'RETURNED'`, and resolves any `linked_lost_report_id` to `RESOLVED`.
3. **Transaction 3 — Physical Custody Transfer (`POST /api/found-items/:id/custody`):**
   - Begins transaction, locks `found_items` row (`FOR UPDATE`), rejects `RETURNED` or `ARCHIVED` items (`409`), validates destination location and custodian FKs, inserts `DEPOSITED`/`TRANSFERRED` row into `custody_records`, and updates `found_items.storage_location_id` & `current_custodian_id`.

---

## 17. Matching Algorithm Logic (`src/backend/services/matchingService.ts`)
Deterministic 100-point heuristic (`threshold >= 60`):
- **Category Compatibility:** Exact category match awards **35 pts**; mismatch immediately returns `0` (`isMatch: false`).
- **Campus Location Proximity:** Same `location_id` awards **25 pts**; different building awards **5 pts**.
- **Temporal Proximity:** `<= 6h` (**25 pts**), `<= 24h` (**20 pts**), `<= 72h` (**15 pts**), `<= 7d` (**8 pts**), `> 7d` (**0 pts**).
- **Tokenized Keyword Overlap:** Up to **15 pts** (`min(15, overlapCount * 5)`) comparing alphanumeric words > 2 chars across titles and descriptions.

---

## 18. Security Controls & Verification Privacy
- **Password Hashing:** `bcryptjs` (salt rounds = 10); zero plaintext storage or bypasses.
- **Authentication:** Signed JWT (`HS256`, 7-day expiry) delivered via both HTTP-only cookies (`SameSite`/`Secure` HTTPS-aware) and `Authorization: Bearer` tokens.
- **Brute-Force Protection:** Sliding-window rate limiter on `/api/auth/login` and `/api/auth/register` returning HTTP `429`.
- **RBAC Enforcement:** `authMiddleware` + `requireRole(...)` protect Staff/Admin endpoints (`custody` endpoints restricted to `STAFF`/`ADMIN`; claim approval & user moderation restricted to `ADMIN`).
- **Encryption at Rest:** `verification_questions.expected_answer` encrypted using **AES-256-GCM** (`iv:authTag:ciphertext`) in `crypto.ts` and omitted from public `GET /api/found-items/:id`.
- **SQL Injection, Upload & CORS Defense:** 100% parameterized queries (`?` placeholders), Multer MIME/extension/5MB size validation (returning HTTP `400` on invalid files), and origin-allowlist CORS.

---

## 19. API Endpoint Reference
- **System & Lookups:** `GET /api/health`, `GET /api/categories`, `GET /api/locations`, `GET /api/stats/public`, `POST /api/uploads`
- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/session`, `GET /api/auth/me`
- **Reports & Matches:** `GET/POST /api/lost-reports`, `GET /api/lost-reports/:id`, `PATCH /api/lost-reports/:id/cancel`, `GET /api/users/me/lost-reports`, `GET/POST /api/found-items`, `GET /api/found-items/:id`, `PATCH /api/found-items/:id/status`, `POST /api/found-items/:id/questions`, `GET /api/users/me/found-items`, `PATCH /api/matches/:id/status`
- **Claims & Handovers:** `POST /api/claims`, `GET /api/claims/my`, `PATCH /api/claims/:id/withdraw`, `GET /api/admin/claims`, `GET /api/admin/claims/:id/verification`, `PATCH /api/admin/responses/:id`, `PATCH /api/admin/claims/:id/review` (Tx 1), `POST /api/admin/claims/:id/handover` (Tx 2)
- **Custody, Analytics & Users:** `GET/POST /api/found-items/:id/custody` (Tx 3), `GET /api/admin/custody`, `GET /api/admin/found-items`, `GET /api/dashboard/admin`, `GET /api/dashboard/student`, `GET /api/users`, `PUT /api/users/:id/status`

---

## 20. Testing Summary & Database Execution Status
- **Runtime Database Status:** All automated backend unit/integration tests and Playwright browser checks in this sandbox ran against the **SQLite 3** fallback database (mirrored 12-table schema, foreign keys, `CHECK` constraints, and `BEGIN IMMEDIATE` transactions) because no live MySQL 8.0 server daemon was installed in the container environment.
- **MySQL 8.0 Compatibility Audit:** Static audit verified `database/schema.sql`, `database/seed.sql`, `database/sample_queries.sql`, and all backend SQL queries (including `ONLY_FULL_GROUP_BY`-safe `ORDER BY` clauses). **Live MySQL 8.0 execution remains pending until run on a local MySQL 8.0 instance.**
- **Automated Verification Suites:** Unit tests (`matchingService.test.ts`), backend API/transaction/security integration tests (`apiAndTransactions.test.ts`), TypeScript typecheck (`tsc --noEmit`), Vite production build (`npm run build`), and Playwright desktop/mobile E2E checks.

---

## 21. Suggested Report Screenshots Checklist
1. Landing Page Hero + Live SQL KPI Strip (`totalLost`, `totalFound`, `recovered`, `recoveryRate`).
2. Browse Found Items Catalog with Category/Building/Status filters.
3. Report Lost Item Form (showing public vs. private distinguishing details separation).
4. Student Portal — Auto-Generated Match Suggestions with score & reasoning breakdown.
5. Item Detail & Ownership Claim Modal with Verification Challenge Questions.
6. Admin Console — Analytics Tab (8 KPIs, Category Bar Chart, Building Hotspots, Monthly Trends, Claims Resolution Breakdown).
7. Admin Console — Claim Review Modal showing AES-256-GCM decrypted expected answer vs. student response + Transaction 1 Approve button.
8. Admin Console — Pending Handovers (Transaction 2) & Chain of Custody Audit Log + Transfer Modal (Transaction 3).

---

## 22. Limitations
1. **Local MySQL Execution Pending in Sandbox:** Container lacks `mysqld`; live MySQL 8.0 execution must be run locally against `database/schema.sql` and `database/seed.sql` before final submission demo.
2. **Deterministic Keyword Matching:** `matchingService.ts` uses structured metadata + exact word overlap rather than semantic embeddings or fuzzy Levenshtein typo matching.
3. **In-Memory Rate Limiter:** Auth rate-limiting state is stored in Node.js process memory (suitable for single-instance campus deployment; distributed deployments would use Redis).

---

## 23. Future Enhancements
- Campus SSO / OAuth2 institutional sign-in integration.
- Automated email/SMS notifications when high-confidence matches (`>= 80%`) are generated.
- QR-code printable custody tags generated for physical campus locker inventory.
- Scheduled archival policy job for unclaimed items older than 90 days.

---

## 24. Conclusion & Group of Four Project Work Distribution
FindIT successfully demonstrates how normalized relational database design, strict referential integrity, application-layer encryption, and ACID transactions solve real-world campus property recovery challenges end-to-end.

### Group of Four — Team Work Distribution

| Member Role | Primary Responsibilities | Key Deliverables |
| :--- | :--- | :--- |
| **Member 1 — Database Architect** | ER modeling, 3NF normalization, MySQL 8.0 DDL, seed dataset, views, stored procedures, SQL analytics queries | `database/schema.sql`, `database/seed.sql`, `database/sample_queries.sql`, `database/ER_DIAGRAM.md`, `database/RELATIONAL_SCHEMA.md`, `database/NORMALIZATION.md` |
| **Member 2 — Backend & Transaction Engineer** | Express REST APIs, dual MySQL/SQLite pool abstraction, Transactions 1/2/3 (`FOR UPDATE` locking), deterministic matching engine | `server.ts`, `src/backend/config/db.ts`, `src/backend/routes/*`, `src/backend/services/matchingService.ts` |
| **Member 3 — Frontend & Analytics UI Engineer** | React 19 SPA, responsive navigation, search/filter catalog, report forms, Student & Admin/Staff consoles, Recharts analytics | `src/App.tsx`, `src/api.ts`, `src/components/*` |
| **Member 4 — Security, QA & Documentation Lead** | Bcrypt & JWT session security, RBAC enforcement, AES-256-GCM encryption, unit/integration/E2E tests, submission report | `src/backend/middleware/authMiddleware.ts`, `src/backend/utils/crypto.ts`, `src/backend/tests/*`, `README.md`, `docs/PROJECT_REPORT.md` |
