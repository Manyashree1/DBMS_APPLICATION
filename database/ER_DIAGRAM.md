# FindIT — Entity-Relationship (ER) Diagram & Cardinality Reference

**Project:** FindIT — Campus Lost Property Recovery and Ownership Verification System  
**Database:** `findit_db` (MySQL 8.0+ InnoDB / SQLite 3 fallback)

---

## 1. Entity-Relationship Diagram (Mermaid)

```mermaid
erDiagram
    users ||--o{ lost_reports : "reports_loss (1:N)"
    users ||--o{ found_items : "discovers (1:N)"
    users ||--o{ found_items : "holds_custody (1:N)"
    users ||--o{ claims : "submits (1:N)"
    users ||--o{ claims : "reviews (1:N)"
    users ||--o{ verification_questions : "authors (1:N)"
    users ||--o{ claim_responses : "verifies (1:N)"
    users ||--o{ custody_records : "transfers_from (1:N)"
    users ||--o{ custody_records : "transfers_to (1:N)"
    users ||--o{ custody_records : "records_log (1:N)"
    users ||--o{ handover_records : "hands_over (1:N)"
    users ||--o{ handover_records : "receives (1:N)"

    categories ||--o{ lost_reports : "classifies (1:N)"
    categories ||--o{ found_items : "classifies (1:N)"

    campus_locations ||--o{ lost_reports : "lost_at (1:N)"
    campus_locations ||--o{ found_items : "found_at (1:N)"
    campus_locations ||--o{ found_items : "stored_at (1:N)"
    campus_locations ||--o{ custody_records : "custody_at (1:N)"
    campus_locations ||--o{ handover_records : "handed_over_at (1:N)"

    lost_reports ||--o{ report_images : "attaches (1:N)"
    lost_reports ||--o{ match_suggestions : "matched_with (1:N)"
    lost_reports ||--o{ claims : "linked_to (1:N)"

    found_items ||--o{ report_images : "attaches (1:N)"
    found_items ||--o{ match_suggestions : "matched_with (1:N)"
    found_items ||--o{ claims : "claimed_by (1:N)"
    found_items ||--o{ verification_questions : "protected_by (1:N)"
    found_items ||--o{ custody_records : "audited_via (1:N)"

    claims ||--o{ claim_responses : "contains (1:N)"
    claims ||--o| handover_records : "completed_by (1:1)"

    verification_questions ||--o{ claim_responses : "answered_in (1:N)"
```

---

## 2. Core Entities & Relationship Roles

1. **`users` (Master Actor Entity):** Stores `STUDENT`, `STAFF`, and `ADMIN` identities. Participates in `1:N` relationships as reporter, finder, custodian, claimant, reviewer, verifier, custody recorder, and handover giver/receiver.
2. **`categories` & `campus_locations` (Normalized Lookup Entities):** Decouple standardized item types and campus buildings/desks from transactional report tables.
3. **`lost_reports` & `found_items` (Core Property Entities):** Capture loss incidents (with hidden `private_identifying_details`) and discovered items (with active `storage_location_id` and `current_custodian_id` pointers).
4. **`report_images` (Weak/Polymorphic Evidence Entity):** Holds photo URLs tied exclusively to either one `lost_report_id` or one `found_item_id`, enforced by `CHECK` constraint `chk_image_parent`.
5. **`match_suggestions` (Associative M:N Resolution Entity):** Resolves the many-to-many potential correspondence between `lost_reports` and `found_items`, storing `match_score`, `match_reason`, and `UNIQUE (lost_report_id, found_item_id)`.
6. **`claims` (Associative M:N Claim Entity):** Resolves ownership claims between `users` and `found_items`, optionally linking a `lost_report_id`. Enforces `UNIQUE (found_item_id, claimant_user_id)` so one user cannot spam duplicate claims for the same item.
7. **`verification_questions` & `claim_responses` (Challenge-Response Verification):** Stores AES-256-GCM encrypted expected answers on found items and individual claimant answers (`UNIQUE (claim_id, question_id)`).
8. **`custody_records` (Append-Only Audit Trail):** Logs every physical custody state transition (`REPORTED`, `DEPOSITED`, `TRANSFERRED`, `HANDED_OVER`).
9. **`handover_records` (1:1 Receipt Entity):** Enforces `claim_id UNIQUE` so each approved claim culminates in at most one verified handover receipt.
