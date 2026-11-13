-- ============================================================================
-- FindIT Sample SQL Queries for University DBMS Evaluation & MySQL Workbench
-- Covers 12 Analytical, Aggregate, Join, Subquery, View & Stored Procedure Queries
-- ============================================================================

USE findit_db;

-- 1. TOTAL LOST, FOUND, RECOVERED VOLUMES & OVERALL RECOVERY RATE (SCALAR SUBQUERIES)
SELECT
  (SELECT COUNT(*) FROM lost_reports) AS total_lost_reports,
  (SELECT COUNT(*) FROM found_items) AS total_found_items,
  (SELECT COUNT(*) FROM handover_records) AS successfully_recovered,
  (SELECT COUNT(*) FROM found_items WHERE status = 'AVAILABLE') AS unclaimed_available_items,
  ROUND(
    (SELECT COUNT(*) FROM handover_records) * 100.0 /
    NULLIF((SELECT COUNT(*) FROM found_items), 0), 2
  ) AS recovery_rate_percentage;

-- 2. CATEGORY-WISE BREAKDOWN: LOST VS FOUND ITEMS (LEFT JOIN + GROUP BY)
SELECT
  c.category_id,
  c.category_name,
  COUNT(DISTINCT lr.lost_report_id) AS total_lost_count,
  COUNT(DISTINCT fi.found_item_id) AS total_found_count
FROM categories c
LEFT JOIN lost_reports lr ON c.category_id = lr.category_id
LEFT JOIN found_items fi ON c.category_id = fi.category_id
GROUP BY c.category_id, c.category_name
ORDER BY (COUNT(DISTINCT lr.lost_report_id) + COUNT(DISTINCT fi.found_item_id)) DESC;

-- 3. CAMPUS HOTSPOTS FOR LOST, FOUND & HANDOVER ACTIVITY (MULTI-TABLE JOIN)
SELECT
  loc.building_name,
  COUNT(DISTINCT lr.lost_report_id) AS lost_incidents,
  COUNT(DISTINCT fi.found_item_id) AS found_incidents,
  COUNT(DISTINCT hr.handover_id) AS returned_items,
  (COUNT(DISTINCT lr.lost_report_id) + COUNT(DISTINCT fi.found_item_id)) AS total_activity
FROM campus_locations loc
LEFT JOIN lost_reports lr ON loc.location_id = lr.location_id
LEFT JOIN found_items fi ON loc.location_id = fi.found_location_id
LEFT JOIN claims cl ON cl.found_item_id = fi.found_item_id
LEFT JOIN handover_records hr ON hr.claim_id = cl.claim_id
GROUP BY loc.location_id, loc.building_name
ORDER BY total_activity DESC;

-- 4. UNCLAIMED AVAILABLE FOUND ITEMS WITH ZERO CLAIMS (LEFT JOIN NULL CHECK)
SELECT
  fi.found_item_id,
  fi.item_title,
  c.category_name,
  loc.building_name,
  fi.found_datetime,
  fi.status
FROM found_items fi
INNER JOIN categories c ON fi.category_id = c.category_id
INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
LEFT JOIN claims cl ON fi.found_item_id = cl.found_item_id
WHERE cl.claim_id IS NULL AND fi.status = 'AVAILABLE'
ORDER BY fi.found_datetime DESC;

-- 5. STUDENTS WHO SUBMITTED MULTIPLE LOST REPORTS (GROUP BY + HAVING)
SELECT
  u.user_id,
  u.full_name,
  u.campus_email,
  u.department,
  COUNT(lr.lost_report_id) AS lost_count
FROM users u
INNER JOIN lost_reports lr ON u.user_id = lr.user_id
GROUP BY u.user_id, u.full_name, u.campus_email, u.department
HAVING COUNT(lr.lost_report_id) > 1
ORDER BY lost_count DESC;

-- 6. CLAIMS BREAKDOWN BY STATUS (PENDING, APPROVED, REJECTED, UNDER_REVIEW, WITHDRAWN)
SELECT
  status,
  COUNT(*) AS total_claims,
  ROUND(COUNT(*) * 100.0 / NULLIF((SELECT COUNT(*) FROM claims), 0), 2) AS percentage
FROM claims
GROUP BY status
ORDER BY total_claims DESC;

-- 7. COMPLETE PHYSICAL CUSTODY AUDIT TRAIL FOR AN ITEM (CHRONOLOGICAL CHAIN OF CUSTODY)
SELECT
  cr.custody_id,
  cr.found_item_id,
  fi.item_title,
  cr.action,
  fu.full_name AS from_person,
  tu.full_name AS to_person,
  loc.building_name AS location_name,
  cr.notes,
  rec.full_name AS recorded_by_staff,
  cr.created_at AS timestamp
FROM custody_records cr
INNER JOIN found_items fi ON cr.found_item_id = fi.found_item_id
LEFT JOIN users fu ON cr.from_user_id = fu.user_id
LEFT JOIN users tu ON cr.to_user_id = tu.user_id
LEFT JOIN campus_locations loc ON cr.location_id = loc.location_id
INNER JOIN users rec ON cr.recorded_by = rec.user_id
WHERE cr.found_item_id = 2
ORDER BY cr.created_at ASC;

-- 8. AVERAGE RECOVERY TIME FROM DISCOVERY TO HANDOVER (TIMESTAMPDIFF AGGREGATE)
SELECT
  COUNT(hr.handover_id) AS completed_handovers,
  ROUND(AVG(TIMESTAMPDIFF(HOUR, fi.found_datetime, hr.handover_datetime)), 1) AS avg_hours_to_handover,
  ROUND(AVG(TIMESTAMPDIFF(DAY, fi.found_datetime, hr.handover_datetime)), 1) AS avg_days_to_handover
FROM handover_records hr
INNER JOIN claims c ON hr.claim_id = c.claim_id
INNER JOIN found_items fi ON c.found_item_id = fi.found_item_id;

-- 9. MONTHLY LOST VS FOUND & RECOVERY TRENDS (UNION ALL + DATE_FORMAT)
SELECT
  m.report_month,
  SUM(m.lost_count) AS lost_count,
  SUM(m.found_count) AS found_count,
  SUM(m.recovered_count) AS recovered_count
FROM (
  SELECT DATE_FORMAT(lost_datetime, '%Y-%m') AS report_month, COUNT(*) AS lost_count, 0 AS found_count, 0 AS recovered_count
  FROM lost_reports
  GROUP BY DATE_FORMAT(lost_datetime, '%Y-%m')
  UNION ALL
  SELECT DATE_FORMAT(found_datetime, '%Y-%m') AS report_month, 0 AS lost_count, COUNT(*) AS found_count, 0 AS recovered_count
  FROM found_items
  GROUP BY DATE_FORMAT(found_datetime, '%Y-%m')
  UNION ALL
  SELECT DATE_FORMAT(handover_datetime, '%Y-%m') AS report_month, 0 AS lost_count, 0 AS found_count, COUNT(*) AS recovered_count
  FROM handover_records
  GROUP BY DATE_FORMAT(handover_datetime, '%Y-%m')
) m
GROUP BY m.report_month
ORDER BY m.report_month ASC;

-- 10. TOP HIGH-CONFIDENCE SYSTEM MATCH SUGGESTIONS WITH CLAIM STATUS
SELECT
  ms.match_id,
  ms.match_score,
  ms.status AS match_status,
  lr.item_title AS lost_item,
  fi.item_title AS found_item,
  cat.category_name,
  u.full_name AS student_owner
FROM match_suggestions ms
INNER JOIN lost_reports lr ON ms.lost_report_id = lr.lost_report_id
INNER JOIN found_items fi ON ms.found_item_id = fi.found_item_id
INNER JOIN categories cat ON fi.category_id = cat.category_id
INNER JOIN users u ON lr.user_id = u.user_id
WHERE ms.match_score >= 80
ORDER BY ms.match_score DESC;

-- 11. QUERYING THE SQL VIEW FOR PUBLIC AVAILABLE ITEMS
SELECT * FROM view_available_found_items ORDER BY found_datetime DESC LIMIT 10;

-- 12. INVOKING THE LOCATION RECOVERY REPORT STORED PROCEDURE
CALL sp_location_recovery_report();
