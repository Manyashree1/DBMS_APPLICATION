# FindIT — Relational Schema Specification

**Database Name:** `findit_db`  
**Primary RDBMS:** MySQL 8.0+ (`InnoDB`, `utf8mb4_unicode_ci`)  
**Development Fallback:** SQLite 3 (WAL mode, foreign keys & `CHECK` constraints enabled)

---

## 1. Relational Schema Notation

Primary keys are **bold**, foreign keys are *italicized*.

1. **users**(**user_id**, full_name, campus_email [UQ], password_hash, role, department, registration_number [UQ], phone, account_status, created_at, updated_at)
2. **categories**(**category_id**, category_name [UQ], description)
3. **campus_locations**(**location_id**, building_name, area_name, floor_number, landmark)
4. **lost_reports**(**lost_report_id**, *user_id*, *category_id*, *location_id*, item_title, public_description, private_identifying_details, lost_datetime, status, created_at, updated_at)
5. **found_items**(**found_item_id**, *finder_user_id*, *category_id*, *found_location_id*, *storage_location_id*, *current_custodian_id*, item_title, public_description, found_datetime, status, created_at, updated_at)
6. **report_images**(**image_id**, *lost_report_id*, *found_item_id*, image_url, is_primary, uploaded_at)
7. **match_suggestions**(**match_id**, *lost_report_id*, *found_item_id*, match_score, match_reason, status, created_at) — `UNIQUE(lost_report_id, found_item_id)`
8. **claims**(**claim_id**, *found_item_id*, *claimant_user_id*, *linked_lost_report_id*, claim_description, status, *reviewed_by*, reviewed_at, decision_notes, created_at) — `UNIQUE(found_item_id, claimant_user_id)`
9. **verification_questions**(**question_id**, *found_item_id*, question_text, expected_answer, *created_by*, is_active, created_at)
10. **claim_responses**(**response_id**, *claim_id*, *question_id*, response_text, verification_status, *verified_by*, verified_at, created_at) — `UNIQUE(claim_id, question_id)`
11. **custody_records**(**custody_id**, *found_item_id*, *from_user_id*, *to_user_id*, *location_id*, action, notes, *recorded_by*, created_at)
12. **handover_records**(**handover_id**, *claim_id* [UQ], *handed_over_by*, *received_by*, *handover_location_id*, handover_datetime, receiver_confirmed, notes)

---

## 2. Foreign Key Referential Actions & Integrity Constraints

| Child Table | Foreign Key | Parent Table | ON DELETE | ON UPDATE | Business Constraint / Rationale |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `lost_reports` | `user_id` | `users` | `RESTRICT` | `CASCADE` | Preserves student report accountability. |
| `lost_reports` | `category_id` | `categories` | `RESTRICT` | `CASCADE` | Prevents deleting referenced item categories. |
| `lost_reports` | `location_id` | `campus_locations` | `RESTRICT` | `CASCADE` | Preserves incident location history. |
| `found_items` | `finder_user_id` | `users` | `RESTRICT` | `CASCADE` | Preserves finder identity. |
| `found_items` | `storage_location_id` | `campus_locations` | `RESTRICT` | `CASCADE` | Tracks physical locker/desk location. |
| `found_items` | `current_custodian_id` | `users` | `RESTRICT` | `CASCADE` | Identifies current staff/admin custodian. |
| `report_images` | `lost_report_id` / `found_item_id` | `lost_reports` / `found_items` | `CASCADE` | `CASCADE` | `chk_image_parent` XOR constraint ensures single parent. |
| `match_suggestions` | `lost_report_id` / `found_item_id` | `lost_reports` / `found_items` | `CASCADE` | `CASCADE` | Unique pair constraint prevents duplicate matches. |
| `claims` | `found_item_id`, `claimant_user_id` | `found_items`, `users` | `RESTRICT` | `CASCADE` | `uq_claim_item_user` blocks duplicate claims per user/item. |
| `verification_questions` | `found_item_id` | `found_items` | `CASCADE` | `CASCADE` | `expected_answer` encrypted with AES-256-GCM at app layer. |
| `claim_responses` | `claim_id`, `question_id` | `claims`, `verification_questions` | `CASCADE` / `RESTRICT` | `CASCADE` | `uq_claim_question` allows 1 answer per question per claim. |
| `custody_records` | `found_item_id`, `recorded_by` | `found_items`, `users` | `RESTRICT` | `CASCADE` | Immutable audit log; `action` restricted to 4 states. |
| `handover_records` | `claim_id` | `claims` | `RESTRICT` | `CASCADE` | `UNIQUE(claim_id)` guarantees 1 handover per approved claim. |

---

## 3. Indexes, Views, and Stored Procedures (`database/schema.sql`)

- **Composite & Lookup Indexes:** `idx_users_role`, `idx_users_email`, `idx_locations_building`, `idx_lost_category_status`, `idx_lost_date`, `idx_lost_user`, `idx_found_category_status`, `idx_found_date`, `idx_found_custodian`, `idx_img_lost`, `idx_img_found`, `idx_match_score`, `idx_claims_status`, `idx_q_found`, `idx_cust_item_date`.
- **SQL View (`view_available_found_items`):** Projects `AVAILABLE` found items joined with category, location, finder name, and primary image URL.
- **Stored Procedure (`sp_location_recovery_report`):** Aggregates per-building lost counts, found counts, successful handovers, and percentage recovery rate.
