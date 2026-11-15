-- ============================================================================
-- FindIT: Campus Lost Property Recovery & Ownership Verification System
-- Relational Database Management System Schema (MySQL 8.0+ / InnoDB)
-- Database Name: findit_db
-- ============================================================================

CREATE DATABASE IF NOT EXISTS findit_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE findit_db;

-- Drop dependent objects in reverse dependency order for clean re-runs
DROP TRIGGER IF EXISTS trg_report_images_before_insert;
DROP TRIGGER IF EXISTS trg_report_images_before_update;
DROP VIEW IF EXISTS view_available_found_items;
DROP VIEW IF EXISTS view_active_match_suggestions;
DROP PROCEDURE IF EXISTS sp_location_recovery_report;
DROP TABLE IF EXISTS handover_records;
DROP TABLE IF EXISTS custody_records;
DROP TABLE IF EXISTS claim_responses;
DROP TABLE IF EXISTS verification_questions;
DROP TABLE IF EXISTS claims;
DROP TABLE IF EXISTS match_suggestions;
DROP TABLE IF EXISTS report_images;
DROP TABLE IF EXISTS found_items;
DROP TABLE IF EXISTS lost_reports;
DROP TABLE IF EXISTS campus_locations;
DROP TABLE IF EXISTS categories;
DROP TABLE IF EXISTS users;

-- ============================================================================
-- TABLE 1: users
-- Purpose: Store registered students, staff, and administrators with role-based access.
-- ============================================================================
CREATE TABLE users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(100) NOT NULL,
  campus_email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('STUDENT', 'STAFF', 'ADMIN') NOT NULL DEFAULT 'STUDENT',
  department VARCHAR(100) NULL,
  registration_number VARCHAR(30) NULL UNIQUE,
  phone VARCHAR(15) NULL,
  account_status ENUM('ACTIVE', 'BLOCKED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role),
  INDEX idx_users_email (campus_email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 2: categories
-- Purpose: Normalized lookup of item categories.
-- ============================================================================
CREATE TABLE categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(60) NOT NULL UNIQUE,
  description VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 3: campus_locations
-- Purpose: Standardized campus landmarks, buildings, floors, and collection desks.
-- ============================================================================
CREATE TABLE campus_locations (
  location_id INT AUTO_INCREMENT PRIMARY KEY,
  building_name VARCHAR(100) NOT NULL,
  area_name VARCHAR(100) NOT NULL,
  floor_number VARCHAR(20) NULL,
  landmark VARCHAR(255) NULL,
  INDEX idx_locations_building (building_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 4: lost_reports
-- Purpose: Lost item reports registered by students.
-- ============================================================================
CREATE TABLE lost_reports (
  lost_report_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  category_id INT NOT NULL,
  location_id INT NOT NULL,
  item_title VARCHAR(120) NOT NULL,
  public_description TEXT NOT NULL,
  private_identifying_details TEXT NULL,
  lost_datetime DATETIME NOT NULL,
  status ENUM('OPEN', 'MATCHED', 'RESOLVED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_lost_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_lost_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_lost_location FOREIGN KEY (location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_lost_category_status (category_id, status),
  INDEX idx_lost_date (lost_datetime),
  INDEX idx_lost_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 5: found_items
-- Purpose: Found item discoveries with physical custody tracking.
-- ============================================================================
CREATE TABLE found_items (
  found_item_id INT AUTO_INCREMENT PRIMARY KEY,
  finder_user_id INT NOT NULL,
  category_id INT NOT NULL,
  found_location_id INT NOT NULL,
  storage_location_id INT NULL,
  current_custodian_id INT NULL,
  item_title VARCHAR(120) NOT NULL,
  public_description TEXT NOT NULL,
  found_datetime DATETIME NOT NULL,
  status ENUM('PENDING_REVIEW', 'AVAILABLE', 'RESERVED', 'RETURNED', 'ARCHIVED') NOT NULL DEFAULT 'PENDING_REVIEW',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_found_finder FOREIGN KEY (finder_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_found_category FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_found_location FOREIGN KEY (found_location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_found_storage FOREIGN KEY (storage_location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_found_custodian FOREIGN KEY (current_custodian_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_found_category_status (category_id, status),
  INDEX idx_found_date (found_datetime),
  INDEX idx_found_custodian (current_custodian_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 6: report_images
-- Purpose: Associate multiple photo evidence items with lost reports or found items.
-- Constraint: Exactly one of lost_report_id or found_item_id must be populated.
-- Note: MySQL 8.0 forbids CHECK constraints referencing columns used in FK
--       referential actions (Error 3823). Enforced via BEFORE INSERT/UPDATE triggers.
-- ============================================================================
CREATE TABLE report_images (
  image_id INT AUTO_INCREMENT PRIMARY KEY,
  lost_report_id INT NULL,
  found_item_id INT NULL,
  image_url VARCHAR(500) NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_img_lost FOREIGN KEY (lost_report_id) REFERENCES lost_reports(lost_report_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_img_found FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE CASCADE ON UPDATE CASCADE,
  INDEX idx_img_lost (lost_report_id),
  INDEX idx_img_found (found_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

DELIMITER //

CREATE TRIGGER trg_report_images_before_insert
BEFORE INSERT ON report_images
FOR EACH ROW
BEGIN
  IF NOT (
    (NEW.lost_report_id IS NOT NULL AND NEW.found_item_id IS NULL) OR
    (NEW.lost_report_id IS NULL AND NEW.found_item_id IS NOT NULL)
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'chk_image_parent violated: exactly one of lost_report_id or found_item_id must be set.';
  END IF;
END //

CREATE TRIGGER trg_report_images_before_update
BEFORE UPDATE ON report_images
FOR EACH ROW
BEGIN
  IF NOT (
    (NEW.lost_report_id IS NOT NULL AND NEW.found_item_id IS NULL) OR
    (NEW.lost_report_id IS NULL AND NEW.found_item_id IS NOT NULL)
  ) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'chk_image_parent violated: exactly one of lost_report_id or found_item_id must be set.';
  END IF;
END //

DELIMITER ;

-- ============================================================================
-- TABLE 7: match_suggestions
-- Purpose: Deterministic suggestions between lost reports and found items.
-- ============================================================================
CREATE TABLE match_suggestions (
  match_id INT AUTO_INCREMENT PRIMARY KEY,
  lost_report_id INT NOT NULL,
  found_item_id INT NOT NULL,
  match_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  match_reason VARCHAR(500) NULL,
  status ENUM('SUGGESTED', 'ACCEPTED', 'DISMISSED') NOT NULL DEFAULT 'SUGGESTED',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_match_lost FOREIGN KEY (lost_report_id) REFERENCES lost_reports(lost_report_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_match_found FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_match_pair UNIQUE (lost_report_id, found_item_id),
  INDEX idx_match_score (match_score)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 8: claims
-- Purpose: Store student ownership claims on found items.
-- Rule: Multiple users may claim an item; same user cannot submit duplicate claims.
-- ============================================================================
CREATE TABLE claims (
  claim_id INT AUTO_INCREMENT PRIMARY KEY,
  found_item_id INT NOT NULL,
  claimant_user_id INT NOT NULL,
  linked_lost_report_id INT NULL,
  claim_description TEXT NOT NULL,
  status ENUM('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN') NOT NULL DEFAULT 'PENDING',
  reviewed_by INT NULL,
  reviewed_at DATETIME NULL,
  decision_notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_claim_found FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_claim_user FOREIGN KEY (claimant_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_claim_lost FOREIGN KEY (linked_lost_report_id) REFERENCES lost_reports(lost_report_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_claim_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT uq_claim_item_user UNIQUE (found_item_id, claimant_user_id),
  INDEX idx_claims_status (found_item_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 9: verification_questions
-- Purpose: Private security questions created by finders/staff for ownership verification.
-- Expected answers are encrypted at the application level (AES-256-GCM).
-- ============================================================================
CREATE TABLE verification_questions (
  question_id INT AUTO_INCREMENT PRIMARY KEY,
  found_item_id INT NOT NULL,
  question_text VARCHAR(255) NOT NULL,
  expected_answer TEXT NOT NULL,
  created_by INT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_q_found FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_q_creator FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_q_found (found_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 10: claim_responses
-- Purpose: Claimant answers to verification questions.
-- ============================================================================
CREATE TABLE claim_responses (
  response_id INT AUTO_INCREMENT PRIMARY KEY,
  claim_id INT NOT NULL,
  question_id INT NOT NULL,
  response_text TEXT NOT NULL,
  verification_status ENUM('PENDING', 'CORRECT', 'INCORRECT') NOT NULL DEFAULT 'PENDING',
  verified_by INT NULL,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_resp_claim FOREIGN KEY (claim_id) REFERENCES claims(claim_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_resp_question FOREIGN KEY (question_id) REFERENCES verification_questions(question_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_resp_verifier FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT uq_claim_question UNIQUE (claim_id, question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 11: custody_records
-- Purpose: Immutable audit log of physical item chain of custody.
-- ============================================================================
CREATE TABLE custody_records (
  custody_id INT AUTO_INCREMENT PRIMARY KEY,
  found_item_id INT NOT NULL,
  from_user_id INT NULL,
  to_user_id INT NULL,
  location_id INT NULL,
  action ENUM('REPORTED', 'DEPOSITED', 'TRANSFERRED', 'HANDED_OVER') NOT NULL,
  notes TEXT NULL,
  recorded_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cust_found FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_cust_from FOREIGN KEY (from_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_cust_to FOREIGN KEY (to_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_cust_loc FOREIGN KEY (location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_cust_recorder FOREIGN KEY (recorded_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  INDEX idx_cust_item_date (found_item_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- TABLE 12: handover_records
-- Purpose: Final verified handover log for approved claims.
-- ============================================================================
CREATE TABLE handover_records (
  handover_id INT AUTO_INCREMENT PRIMARY KEY,
  claim_id INT NOT NULL UNIQUE,
  handed_over_by INT NOT NULL,
  received_by INT NOT NULL,
  handover_location_id INT NOT NULL,
  handover_datetime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  receiver_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NULL,
  CONSTRAINT fk_hand_claim FOREIGN KEY (claim_id) REFERENCES claims(claim_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hand_giver FOREIGN KEY (handed_over_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hand_receiver FOREIGN KEY (received_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_hand_location FOREIGN KEY (handover_location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- SQL VIEW: Available Found Items
-- Purpose: Rapid lookup of active public listings without exposing private details
-- ============================================================================
CREATE VIEW view_available_found_items AS
SELECT
  fi.found_item_id,
  fi.item_title,
  fi.public_description,
  fi.found_datetime,
  fi.status,
  c.category_id,
  c.category_name,
  loc.location_id AS found_location_id,
  loc.building_name,
  loc.area_name,
  loc.landmark,
  u.user_id AS finder_id,
  u.full_name AS finder_name,
  (SELECT image_url FROM report_images WHERE found_item_id = fi.found_item_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS primary_image_url
FROM found_items fi
INNER JOIN categories c ON fi.category_id = c.category_id
INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
INNER JOIN users u ON fi.finder_user_id = u.user_id
WHERE fi.status = 'AVAILABLE';

-- ============================================================================
-- SQL STORED PROCEDURE: Location-Wise Recovery Report
-- Purpose: Analytics summary of loss, discovery, and recovery rates by campus building
-- ============================================================================
DELIMITER //

CREATE PROCEDURE sp_location_recovery_report()
BEGIN
  SELECT
    loc.building_name,
    COUNT(DISTINCT lr.lost_report_id) AS total_lost_reported,
    COUNT(DISTINCT fi.found_item_id) AS total_found_reported,
    COUNT(DISTINCT hr.handover_id) AS total_successful_handovers,
    ROUND(
      IF(COUNT(DISTINCT fi.found_item_id) = 0, 0,
        (COUNT(DISTINCT hr.handover_id) * 100.0) / COUNT(DISTINCT fi.found_item_id)
      ), 2
    ) AS recovery_rate_percentage
  FROM campus_locations loc
  LEFT JOIN lost_reports lr ON lr.location_id = loc.location_id
  LEFT JOIN found_items fi ON fi.found_location_id = loc.location_id
  LEFT JOIN claims cl ON cl.found_item_id = fi.found_item_id
  LEFT JOIN handover_records hr ON hr.claim_id = cl.claim_id
  GROUP BY loc.building_name
  ORDER BY total_found_reported DESC;
END //

DELIMITER ;
