# FindIT: Database Relational Schema & 3NF Normalization Report

**Project Title:** Campus Lost Property Recovery & Ownership Verification System  
**Evaluation Scope:** Relational Integrity, Functional Dependencies, and Normalization up to 3NF  
**Database Name:** `findit_db` (MySQL 8.0+ / InnoDB Storage Engine)

---

## 1. Relational Schema & Entity-Relationship Model

### 1.1 Mermaid ER Diagram

```mermaid
erDiagram
    users ||--o{ lost_reports : "submits (1:N)"
    users ||--o{ found_items : "discovers (1:N)"
    users ||--o{ found_items : "custody_of (1:N)"
    users ||--o{ claims : "claims (1:N)"
    users ||--o{ claims : "reviews (1:N)"
    users ||--o{ verification_questions : "creates (1:N)"
    users ||--o{ claim_responses : "verifies (1:N)"
    users ||--o{ custody_records : "transfers_from (1:N)"
    users ||--o{ custody_records : "transfers_to (1:N)"
    users ||--o{ custody_records : "records (1:N)"
    users ||--o{ handover_records : "hands_over (1:N)"
    users ||--o{ handover_records : "receives (1:N)"

    categories ||--o{ lost_reports : "categorizes (1:N)"
    categories ||--o{ found_items : "categorizes (1:N)"

    campus_locations ||--o{ lost_reports : "lost_at (1:N)"
    campus_locations ||--o{ found_items : "found_at (1:N)"
    campus_locations ||--o{ found_items : "stored_at (1:N)"
    campus_locations ||--o{ custody_records : "transferred_at (1:N)"
    campus_locations ||--o{ handover_records : "executed_at (1:N)"

    lost_reports ||--o{ report_images : "has_photos (1:N)"
    lost_reports ||--o{ match_suggestions : "matches_found (1:N)"
    lost_reports ||--o{ claims : "linked_in (1:N)"

    found_items ||--o{ report_images : "has_photos (1:N)"
    found_items ||--o{ match_suggestions : "matches_lost (1:N)"
    found_items ||--o{ claims : "receives (1:N)"
    found_items ||--o{ verification_questions : "has_questions (1:N)"
    found_items ||--o{ custody_records : "tracked_by (1:N)"

    claims ||--o{ claim_responses : "answers (1:N)"
    claims ||--o| handover_records : "culminates_in (1:1)"

    verification_questions ||--o{ claim_responses : "answered_by (1:N)"
```

---

## 2. 3NF Normalization Analysis

### 2.1 First Normal Form (1NF)
**Requirements:** All column values must be atomic (no repeating groups, no delimited lists or composite arrays). Each record must possess a unique primary key.

- **Atomicity:** In all 12 tables, attributes are strictly scalar (`VARCHAR`, `INT`, `DATETIME`, `BOOLEAN`, `DECIMAL`).
- **Elimination of Repeating Fields:**
  - Multiple photos are factored into `report_images` rather than having unnormalized columns like `image1`, `image2`, `image3`.
  - Multiple verification questions and answers are factored into `verification_questions` and `claim_responses` rather than embedded JSON or comma-separated strings.
  - Custody transfers are stored in `custody_records` rather than an append-only text column.

### 2.2 Second Normal Form (2NF)
**Requirements:** The relation must be in 1NF, and every non-prime attribute must be fully functionally dependent on the entire primary key (no partial key dependencies).

- All 12 core tables use a single-attribute surrogate primary key (`user_id`, `category_id`, `location_id`, `lost_report_id`, etc.).
- When composite alternate keys exist (e.g., `(lost_report_id, found_item_id)` in `match_suggestions` or `(found_item_id, claimant_user_id)` in `claims`):
  - In `match_suggestions`, `match_score`, `match_reason`, and `status` depend on the *pair* of lost and found records, not on either record alone.
  - In `claim_responses`, `response_text` and `verification_status` depend on the specific `(claim_id, question_id)` pair.
- Therefore, no partial functional dependency exists in any table.

### 2.3 Third Normal Form (3NF)
**Requirements:** The relation must be in 2NF, and no non-prime attribute may transitively depend on the primary key (no non-key attribute determines another non-key attribute: $X \to Y$ where $Y$ is not a subset of a candidate key and $X$ is not a superkey).

1. **Users vs. Roles & Accounts:**
   - In `users`, `full_name`, `campus_email`, `phone`, and `department` describe the user entity directly.
   - We do not store department head or department building inside `users` (which would cause a transitive dependency `user_id -> department -> department_head`).
2. **Categories (`categories`):**
   - Stored in a dedicated table so category names and descriptions do not repeat inside `lost_reports` or `found_items`.
   - Prevents update anomalies (updating a category description takes 1 row update, not $N$ row updates).
3. **Campus Locations (`campus_locations`):**
   - Normalized into a lookup entity. `lost_reports.location_id` refers to `campus_locations.location_id`.
   - Eliminates redundant storage of `building_name`, `area_name`, and `landmark` across thousands of lost/found reports.
4. **Current Custody vs. Historical Chain of Custody:**
   - `found_items` retains `current_custodian_id` and `storage_location_id` purely as indexed foreign keys to the current state.
   - The historical log is preserved in `custody_records` (`from_user_id`, `to_user_id`, `location_id`, `action`, `notes`, `created_at`).
   - This cleanly separates volatile operational state from immutable audit trail.
5. **Claims & Claim Responses:**
   - `claims` contains claimant identity, linked lost report, overall status, and admin decision notes.
   - `claim_responses` isolates question-specific answers. Each response points to `(claim_id, question_id)`.
   - Eliminates transitive dependencies between claim status and individual question verification results.
6. **Handover Records:**
   - Handover details (`handed_over_by`, `received_by`, `handover_location_id`, `receiver_confirmed`) exist only for verified completed deliveries.
   - Storing these in `claims` would produce nullable fields for all unapproved/pending claims, violating normalization cleanliness.

---

## 3. Referential Integrity & Foreign Key Cascade Rules

| Child Table | Foreign Key Column | Parent Table | On Delete | On Update | Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `lost_reports` | `user_id` | `users` | `RESTRICT` | `CASCADE` | Student loss records must be preserved for campus legal accountability. |
| `lost_reports` | `category_id` | `categories` | `RESTRICT` | `CASCADE` | Categories cannot be deleted while active reports reference them. |
| `lost_reports` | `location_id` | `campus_locations` | `RESTRICT` | `CASCADE` | Campus landmarks cannot be dropped if reports occurred there. |
| `found_items` | `finder_user_id` | `users` | `RESTRICT` | `CASCADE` | Finder accountability must remain intact. |
| `found_items` | `current_custodian_id`| `users` | `RESTRICT` | `CASCADE` | Physical custody must never point to a deleted entity. |
| `report_images`| `lost_report_id` | `lost_reports` | `CASCADE` | `CASCADE` | Photos are strictly owned by their parent report. |
| `report_images`| `found_item_id` | `found_items` | `CASCADE` | `CASCADE` | Photos are strictly owned by their parent found item. |
| `claims` | `found_item_id` | `found_items` | `RESTRICT` | `CASCADE` | Found items with claim history cannot be purged arbitrarily. |
| `claims` | `claimant_user_id`| `users` | `RESTRICT` | `CASCADE` | Prevents loss of claim ownership disputes. |
| `claim_responses`| `claim_id` | `claims` | `CASCADE` | `CASCADE` | Responses belong uniquely to a claim attempt. |
| `custody_records`| `found_item_id`| `found_items` | `RESTRICT` | `CASCADE` | Immutable historical chain of custody must never be lost. |
| `handover_records`| `claim_id` | `claims` | `RESTRICT` | `CASCADE` | Permanent receipt of ownership transfer must never be deleted. |

---

## 4. Key DBMS Transactions

### Transaction 1: Claim Approval (Concurrency & Row Locking)
```sql
START TRANSACTION;
-- Lock the found item to prevent simultaneous claims from being approved
SELECT found_item_id, status FROM found_items WHERE found_item_id = ? FOR UPDATE;

-- Verify item is still AVAILABLE
-- Verify target claim is PENDING or UNDER_REVIEW
-- Verify no other claim is already APPROVED for this item

UPDATE claims SET status = 'APPROVED', reviewed_by = ?, reviewed_at = NOW(), decision_notes = ? WHERE claim_id = ?;
UPDATE found_items SET status = 'RESERVED', updated_at = NOW() WHERE found_item_id = ?;

COMMIT;
```

### Transaction 2: Verified Handover Execution
```sql
START TRANSACTION;
-- Lock claim and found item
SELECT c.claim_id, c.claimant_user_id, fi.found_item_id, fi.status
FROM claims c
JOIN found_items fi ON c.found_item_id = fi.found_item_id
WHERE c.claim_id = ? FOR UPDATE;

-- Ensure item is RESERVED and claimant matches receiver
INSERT INTO handover_records (claim_id, handed_over_by, received_by, handover_location_id, handover_datetime, receiver_confirmed, notes)
VALUES (?, ?, ?, ?, NOW(), TRUE, ?);

INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
VALUES (?, ?, ?, ?, 'HANDED_OVER', 'Item officially handed over to verified owner.', ?);

UPDATE found_items SET status = 'RETURNED', current_custodian_id = NULL, storage_location_id = NULL, updated_at = NOW()
WHERE found_item_id = ?;

-- Resolve linked lost report if present
UPDATE lost_reports SET status = 'RESOLVED', updated_at = NOW()
WHERE lost_report_id = (SELECT linked_lost_report_id FROM claims WHERE claim_id = ?);

COMMIT;
```
