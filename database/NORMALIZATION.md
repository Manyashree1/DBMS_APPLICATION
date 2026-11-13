# FindIT — Database Normalization Justification (1NF, 2NF, 3NF)

**Project:** FindIT — Campus Lost Property Recovery & Ownership Verification System  
**Schema:** `database/schema.sql` (`findit_db`)

---

## 1. First Normal Form (1NF)

**Rule:** Every attribute must hold atomic values; no repeating groups, multi-valued columns, or delimited lists. Each tuple must be uniquely identifiable.

**How FindIT Satisfies 1NF:**
- **Scalar Columns Only:** Every column across all 12 tables holds a single atomic value (`INT`, `VARCHAR`, `TEXT`, `DATETIME`, `DECIMAL(5,2)`, `BOOLEAN`, `ENUM`).
- **Eliminated Repeating Groups:**
  - *Item Photos:* Instead of storing `photo_1, photo_2, photo_3` on `lost_reports` or `found_items`, images are normalized into `report_images(image_id, lost_report_id, found_item_id, image_url, is_primary)`.
  - *Verification Questions & Claimant Answers:* Instead of embedding serialized JSON arrays or delimited strings inside `found_items` or `claims`, each security challenge is an atomic row in `verification_questions`, and each submitted answer is an atomic row in `claim_responses`.
  - *Custody History:* Instead of appending notes onto a text field inside `found_items`, each custody event (`REPORTED`, `DEPOSITED`, `TRANSFERRED`, `HANDED_OVER`) is an atomic row in `custody_records`.

---

## 2. Second Normal Form (2NF)

**Rule:** The relation is in 1NF and every non-prime attribute is fully functionally dependent on the whole candidate key (zero partial dependencies).

**How FindIT Satisfies 2NF:**
- All 12 tables use a single-column surrogate primary key (`user_id`, `category_id`, `location_id`, `lost_report_id`, `found_item_id`, `image_id`, `match_id`, `claim_id`, `question_id`, `response_id`, `custody_id`, `handover_id`). Because the primary key has only one attribute, partial dependencies on a subset of the primary key are mathematically impossible.
- For tables with composite candidate keys (`UNIQUE` constraints):
  - `match_suggestions`: `(lost_report_id, found_item_id) -> {match_score, match_reason, status}`. Both IDs are required together to determine match compatibility.
  - `claims`: `(found_item_id, claimant_user_id) -> {claim_description, status, reviewed_by, reviewed_at, decision_notes}`. A claim exists specifically for that pair of item and claimant.
  - `claim_responses`: `(claim_id, question_id) -> {response_text, verification_status, verified_by, verified_at}`. The answer and its verification belong strictly to that claim-question pair.

---

## 3. Third Normal Form (3NF)

**Rule:** The relation is in 2NF and no non-prime attribute is transitively dependent on a candidate key (for every non-trivial dependency $X \to A$, either $X$ is a superkey or $A$ is a prime attribute).

**How FindIT Eliminates Transitive Dependencies:**
1. **Separated `categories` Lookup Table:** Storing `category_description` inside `lost_reports` or `found_items` would create `found_item_id -> category_name -> category_description`. Factoring `categories` removes update/deletion anomalies.
2. **Separated `campus_locations` Lookup Table:** Storing `building_name`, `area_name`, `floor_number`, and `landmark` directly on reports would create `lost_report_id -> building_name -> landmark`. Factoring `campus_locations` ensures updating a landmark modifies one row.
3. **Separated `users` Identity:** `lost_reports`, `found_items`, and `claims` store `user_id` foreign keys instead of repeating `full_name`, `campus_email`, `department`, and `phone`.
4. **Separated Operational Custody vs. Audit History:** `found_items` stores only current pointers (`storage_location_id`, `current_custodian_id`), while `custody_records` records historical events (`from_user_id`, `to_user_id`, `location_id`, `action`, `recorded_by`).
5. **Separated `handover_records` from `claims`:** Storing handover timestamps, receiver confirmations, and handover location inside `claims` would leave 5+ NULL columns on pending/rejected/withdrawn claims and create dependencies on handover status. Keeping `handover_records` with `claim_id UNIQUE` maintains clean 1:1 decomposition.
6. **Confidentiality Partitioning:** Sensitive `verification_questions.expected_answer` values are isolated from `claims` and `found_items` and encrypted with AES-256-GCM at the application layer, while `lost_reports.private_identifying_details` is stripped from public API responses.

---

## 4. Anomaly Prevention Summary

- **Insertion Anomaly:** New campus buildings (`campus_locations`) and item `categories` can be added without requiring a lost or found report first.
- **Update Anomaly:** Renaming a campus building or category updates a single master row and propagates automatically via FK joins.
- **Deletion Anomaly:** Deleting a `claim` cascades to its `claim_responses`, while `ON DELETE RESTRICT` prevents deleting users, categories, locations, or items that have active custody or handover history.
