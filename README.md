# FindIT — Campus Lost Property Recovery & Ownership Verification System

**FindIT** is a centralized full-stack DBMS web application built on **React 19 + TypeScript + Express.js + MySQL 8.0+** (with a mirrored SQLite 3 fallback runtime for environments without a local MySQL daemon). It replaces informal campus chat groups with a 3NF-normalized 12-table relational database, deterministic match scoring, AES-256-GCM encrypted ownership verification questions, physical chain-of-custody tracking, and three ACID multi-table transactions.

---

## 1. System Architecture

`React 19 SPA (Vite + Tailwind CSS)` → `Express.js REST API (JWT + RBAC + Bcrypt + AES-256-GCM)` → `MySQL 8.0+ (InnoDB)` *(or SQLite 3 WAL fallback when `DB_DIALECT=sqlite` or MySQL is unreachable and `DB_STRICT=false`)*

---

## 2. Database Artifacts & Academic Documentation

- **`database/schema.sql`** — Complete MySQL 8.0+ DDL: 12 normalized tables, foreign key cascades (`RESTRICT`/`CASCADE`), `CHECK` constraints, indexes, `view_available_found_items`, and `sp_location_recovery_report`.
- **`database/seed.sql`** — Realistic campus dataset: 22 users (1 Admin, 3 Staff, 18 Students), 10 categories, 10 campus buildings, 24 lost reports, 24 found items, 20 match suggestions, 14 claims, verification challenges, custody history, and 6 completed handovers.
- **`database/sample_queries.sql`** — 12 evaluator SQL queries (KPIs, `GROUP BY`, `HAVING`, `TIMESTAMPDIFF`, `DATE_FORMAT` monthly trends, custody audit, view, stored procedure).
- **`database/ER_DIAGRAM.md`** — Mermaid Entity-Relationship diagram and entity cardinality notes.
- **`database/RELATIONAL_SCHEMA.md`** — Relational schema notation, PK/FK constraints, cascade matrix, and indexes.
- **`database/NORMALIZATION.md`** — Formal 1NF, 2NF, and 3NF proof and anomaly prevention analysis.
- **`docs/PROJECT_REPORT.md`** — Complete 24-section academic submission report (Architecture, DFD Level 0 & 1, Use-Case Diagram, Transactions, Security Controls, Screenshots Checklist, and Group-of-4 Work Distribution).

---

## 3. Core DBMS Transactions

1. **Transaction 1 — Claim Approval (`PATCH /api/admin/claims/:id/review`):** Locks the claim and found item (`SELECT ... FOR UPDATE`), verifies claim eligibility (`PENDING`/`UNDER_REVIEW`), ensures item is `AVAILABLE` with no competing approved claim, and atomically marks claim `APPROVED` and item `RESERVED`.
2. **Transaction 2 — Verified Item Handover (`POST /api/admin/claims/:id/handover`):** Locks claim & item, validates `APPROVED`/`RESERVED` states and location FK, inserts permanent receipt into `handover_records`, logs `HANDED_OVER` in `custody_records`, updates `found_items.status` to `RETURNED`, and resolves any linked `lost_reports` to `RESOLVED`.
3. **Transaction 3 — Physical Custody Transfer (`POST /api/found-items/:id/custody`):** Locks active `found_items` row (rejecting `RETURNED`/`ARCHIVED`), validates destination location and custodian, appends `DEPOSITED`/`TRANSFERRED` to `custody_records`, and updates current custody pointers.

---

## 4. Setup & Running Locally

### Option A: Primary MySQL 8.0+ Setup
1. Provision the database and seed records in MySQL 8.0+:
   ```bash
   mysql -u root -p < database/schema.sql
   mysql -u root -p < database/seed.sql
   ```
2. Copy `.env.example` to `.env` and configure MySQL credentials (`DB_DIALECT="mysql"`, `DB_STRICT="true"` to require live MySQL).
3. Install dependencies and start:
   ```bash
   npm install
   npm run dev
   ```

### Option B: Zero-Config SQLite 3 Fallback (Development / Preview)
If MySQL 8.0 is not running locally (`DB_STRICT="false"` or `DB_DIALECT="sqlite"`), `initDatabase()` automatically bootstraps `/tmp/findit.sqlite` using the mirrored 12-table schema, foreign keys, `CHECK` constraints, and `database/seed.sql`.

### Verification Commands
```bash
npm test          # Runs matching unit tests + backend API/transaction/security integration suite
npm run lint      # Runs TypeScript strict check (tsc --noEmit)
npm run build     # Builds production Vite bundle into dist/
```

---

## 5. Seeded Evaluation Accounts
All seeded accounts authenticate via **bcryptjs** against password: `Password123!`
- **Admin Console:** `admin@findit.campus.edu`
- **Staff Helpdesk:** `sjenkins@staff.campus.edu` (`mthorne@staff.campus.edu`, `erostova@staff.campus.edu`)
- **Student Portal:** `aarav.patel@student.campus.edu` (`chloe.bennet@student.campus.edu`, etc.)

---

## 6. Verification Status Note
Automated unit, API, transaction, security, build, TypeScript, and Playwright browser tests in the preview container were executed against the **SQLite 3** fallback database (since no MySQL server daemon was present in the container). Static MySQL 8.0 compatibility has been verified across DDL and SQL queries; live MySQL 8.0 execution should be run locally using the commands in Section 4 before academic demo submission.
