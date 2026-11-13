-- ============================================================================
-- FindIT Seed Data Script (MySQL 8.0+ Compatible)
-- Populates Realistic Campus Dataset:
-- - 1 Admin, 3 Staff, 18 Students
-- - 10 Standard Categories
-- - 10 Campus Locations
-- - 24 Lost Reports (OPEN, MATCHED, RESOLVED, CANCELLED)
-- - 24 Found Items (AVAILABLE, RESERVED, RETURNED, PENDING_REVIEW, ARCHIVED)
-- - 20 Match Suggestions with heuristic scoring breakdown
-- - 14 Claims across multiple statuses
-- - Verification questions with mock encrypted answers
-- - Claim responses with admin verification states
-- - Custody history records
-- - 6 Verified completed handovers
-- ============================================================================

USE findit_db;

-- 1. USERS (bcrypt hash for password: 'Password123!')
-- Hash: $2a$10$wU05.GfQfGzZfO5s4.9H7.O6p4O23v9m8dJ4O6j7K9l0m1n2o3p4q (or standard bcrypt)
-- In our Node.js app, passwords are authenticated using bcryptjs.

INSERT INTO users (user_id, full_name, campus_email, password_hash, role, department, registration_number, phone, account_status) VALUES
(1, 'Prof. Robert Vance (Admin)', 'admin@findit.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'ADMIN', 'Campus Security Administration', 'EMP-ADM-001', '+19876543210', 'ACTIVE'),
(2, 'Sarah Jenkins (Library Desk)', 'sjenkins@staff.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STAFF', 'Central Library Services', 'EMP-STF-101', '+19876543211', 'ACTIVE'),
(3, 'Marcus Thorne (Security Desk)', 'mthorne@staff.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STAFF', 'Campus Security & Safety', 'EMP-STF-102', '+19876543212', 'ACTIVE'),
(4, 'Elena Rostova (Student Union)', 'erostova@staff.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STAFF', 'Student Affairs & Support', 'EMP-STF-103', '+19876543213', 'ACTIVE'),
(5, 'Aarav Patel', 'aarav.patel@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Computer Science and Engineering', 'STU-2023-CS-041', '+19876540001', 'ACTIVE'),
(6, 'Chloe Bennet', 'chloe.bennet@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Electronics and Communication', 'STU-2023-EC-018', '+19876540002', 'ACTIVE'),
(7, 'Devon Miller', 'devon.miller@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Mechanical Engineering', 'STU-2022-ME-089', '+19876540003', 'ACTIVE'),
(8, 'Fatima Al-Mansoor', 'fatima.almansoor@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Biotechnology', 'STU-2024-BT-005', '+19876540004', 'ACTIVE'),
(9, 'Gabriel Santos', 'gabriel.santos@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Architecture and Design', 'STU-2021-AR-022', '+19876540005', 'ACTIVE'),
(10, 'Hannah Lindqvist', 'hannah.l@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Business Administration', 'STU-2023-BA-112', '+19876540006', 'ACTIVE'),
(11, 'Ibrahim Khan', 'ibrahim.k@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Civil Engineering', 'STU-2022-CE-033', '+19876540007', 'ACTIVE'),
(12, 'Jessica Chen', 'jessica.chen@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Information Science', 'STU-2023-IS-077', '+19876540008', 'ACTIVE'),
(13, 'Kevin O''Connor', 'kevin.oc@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Physics & Mathematics', 'STU-2024-PH-012', '+19876540009', 'ACTIVE'),
(14, 'Leila Nader', 'leila.nader@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Economics', 'STU-2022-EC-054', '+19876540010', 'ACTIVE'),
(15, 'Mateo Rossi', 'mateo.rossi@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Computer Science and Engineering', 'STU-2023-CS-099', '+19876540011', 'ACTIVE'),
(16, 'Nina Kowalska', 'nina.k@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Chemical Engineering', 'STU-2024-CH-019', '+19876540012', 'ACTIVE'),
(17, 'Oliver Wright', 'oliver.wright@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Electrical Engineering', 'STU-2021-EE-045', '+19876540013', 'ACTIVE'),
(18, 'Priya Sharma', 'priya.sharma@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Computer Science and Engineering', 'STU-2023-CS-120', '+19876540014', 'ACTIVE'),
(19, 'Quinn Gallagher', 'quinn.g@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Psychology', 'STU-2022-PY-008', '+19876540015', 'ACTIVE'),
(20, 'Rohan Verma', 'rohan.verma@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Mechanical Engineering', 'STU-2023-ME-061', '+19876540016', 'ACTIVE'),
(21, 'Sophia Mueller', 'sophia.m@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Data Science', 'STU-2024-DS-014', '+19876540017', 'ACTIVE'),
(22, 'Tariq Habibi', 'tariq.h@student.campus.edu', '$2b$10$WlsSBcSWN1ImnGMenKVcYuFqvmKKw9K20I5TM9XaU5Pxf9xlnL2Cu', 'STUDENT', 'Information Science', 'STU-2023-IS-042', '+19876540018', 'ACTIVE');

-- 2. CATEGORIES
INSERT INTO categories (category_id, category_name, description) VALUES
(1, 'Electronics', 'Laptops, chargers, headphones, calculators, smartphones, flash drives'),
(2, 'Documents and ID Cards', 'College ID cards, driver licenses, passports, grade cards, hall tickets'),
(3, 'Books and Stationery', 'Textbooks, lab journals, notebooks, pencil cases, scientific instruments'),
(4, 'Bags', 'Backpacks, laptop sleeves, tote bags, duffle gym bags'),
(5, 'Clothing', 'Jackets, hoodies, lab coats, scarves, sweaters, hats'),
(6, 'Accessories', 'Watches, spectacles, sunglasses, rings, bracelets, umbrellas'),
(7, 'Keys', 'Hostel room keys, motorcycle keys, bike lock keys, keychains'),
(8, 'Water Bottles', 'Metal flasks, insulated tumblers, sports shaker bottles'),
(9, 'Sports Equipment', 'Badminton rackets, basketballs, gym gloves, knee wraps'),
(10, 'Other', 'Musical instruments, art portfolios, umbrellas, personal sundry items');

-- 3. CAMPUS LOCATIONS
INSERT INTO campus_locations (location_id, building_name, area_name, floor_number, landmark) VALUES
(1, 'Main Library', 'Quiet Study Zone & Reference Stacks', 'Floor 2', 'Beside the Digital Periodicals terminal'),
(2, 'CSE Department', 'Hardware Lab 3 & Turing Hallway', 'Floor 3', 'Near Systems Architecture Lab 304'),
(3, 'ECE Department', 'Signals & Microprocessors Lab', 'Floor 1', 'Opposite RF Microwave Workbench'),
(4, 'Main Canteen', 'North Food Court & Seating Deck', 'Ground Floor', 'Center high-top tables near juice stall'),
(5, 'Auditorium', 'Main Auditorium & Green Room', 'Ground Floor', 'Row H seat 14-16 & AV Console'),
(6, 'Sports Complex', 'Indoor Badminton Courts & Gym', 'Floor 1', 'Courtside locker room entrance bench'),
(7, 'Parking Area', 'Two-Wheeler Zone B', 'Ground Floor', 'Near Gate 4 bike racks'),
(8, 'Laboratory Block', 'Advanced Chemistry & Physics Labs', 'Floor 2', 'Preparation room storage counter'),
(9, 'Administrative Block', 'Student Affairs & Examination Wing', 'Floor 1', 'Window 4 fee deposit lobby'),
(10, 'Hostel Block A', 'Boys Common Room & Study Lounge', 'Ground Floor', 'Lounge sofa table near TV room');

-- 4. LOST REPORTS
INSERT INTO lost_reports (lost_report_id, user_id, category_id, location_id, item_title, public_description, private_identifying_details, lost_datetime, status) VALUES
(1, 5, 1, 1, 'Dell XPS 13 9310 Silver', 'Silver ultrabook in black neoprene sleeve left on study desk.', 'Has GitHub Octocat and Arch Linux stickers on top lid; login username is aarav_p', '2026-11-05 14:30:00', 'MATCHED'),
(2, 6, 2, 4, 'College ID Card - Chloe Bennet', 'Plastic campus ID card in clear badge holder with blue lanyard.', 'Card ID ends with 018; back has emergency sticker with parents cell number', '2026-11-06 12:15:00', 'RESOLVED'),
(3, 7, 7, 7, 'Royal Enfield Motorcycle Key', 'Single ignition key with braided brown leather strap keychain.', 'Has faint scratch on Enfield logo and a small brass bottle opener', '2026-11-07 09:10:00', 'OPEN'),
(4, 8, 8, 2, 'Hydro Flask 32oz Pacific Blue', 'Dark blue insulated water bottle with silicone boot on base.', 'Bottom dented slightly from drop; small initials F.A. etched under lid rim', '2026-11-08 11:00:00', 'MATCHED'),
(5, 9, 4, 1, 'Herschel Little America Black Backpack', 'Classic black canvas rucksack with magnetic leather strap buckles.', 'Inside front zipper has Staedtler compass box and prismacolor marker set', '2026-11-08 16:45:00', 'OPEN'),
(6, 10, 1, 2, 'Sony WH-1000XM4 Headphones', 'Matte black over-ear noise-cancelling headphones in hard zipped case.', 'Left inner ear cup has custom foam replacement with silver marking', '2026-11-09 13:20:00', 'MATCHED'),
(7, 11, 3, 1, 'Database System Concepts (Silberschatz 7th Ed)', 'Hardcover university library textbook with yellow highlighters.', 'Pencil handwritten notes on chapter 14 Transactions page 642', '2026-11-04 10:00:00', 'RESOLVED'),
(8, 12, 1, 4, 'Apple Pencil 2nd Generation', 'White stylus with magnetic flat edge for iPad Pro.', 'Engraved with "J.C. 2024" on the magnetic charging strip', '2026-11-09 17:00:00', 'OPEN'),
(9, 13, 6, 6, 'Casio G-Shock GA-2100 Black', 'All-black "CasiOak" octagonal analog-digital wristwatch.', 'Caseback serial number ending in 9842; tiny nick on upper left resin bezel', '2026-11-07 18:30:00', 'RESOLVED'),
(10, 14, 5, 5, 'Columbia Fleece Zip Jacket Grey (M)', 'Dark heather grey zip-up fleece jacket left on auditorium chair.', 'Inside chest pocket contains folded receipt from campus bookstore dated Nov 3', '2026-11-06 15:40:00', 'MATCHED'),
(11, 15, 1, 2, 'Apple 67W USB-C Power Adapter & MagSafe Cable', 'White fast charging block with 2m braided white USB-C cable.', 'Cable wrapped with blue spiral silicone protector near connector tip', '2026-11-10 11:30:00', 'OPEN'),
(12, 16, 2, 9, 'Official Transcripts Folder & GRE Scorecard', 'A4 translucent plastic folder with official university envelopes.', 'Contains 4 sealed transcripts addressed to TUM and ETH Zurich for Nina Kowalska', '2026-11-10 14:15:00', 'OPEN'),
(13, 17, 9, 6, 'Yonex Astrox 88D Pro Badminton Racket', 'Red and black graphite racket with yellow overgrip.', 'Strung with BG65Ti at 27lbs; small chip at 2 o clock frame position', '2026-11-08 19:15:00', 'RESOLVED'),
(14, 18, 1, 1, 'Kindle Paperwhite 11th Gen 16GB', '6.8 inch ebook reader in dark forest green magnetic flip case.', 'Device name is "Priya''s Books"; contains bookmark on "Designing Data-Intensive Apps"', '2026-11-09 15:00:00', 'OPEN'),
(15, 19, 6, 4, 'Ray-Ban Wayfarer Classic Polarized', 'Tortoise shell sunglasses with green G-15 glass lenses.', 'Inner right temple says RB2140 902/58; left lens has tiny hairline near hinge', '2026-11-10 12:45:00', 'OPEN'),
(16, 20, 7, 10, 'Set of 3 Keys on Red Carabiner', 'Two brass Yale lock keys and one motorcycle disc lock key.', 'Red aluminum carabiner with small Lego Batman minifigure pendant', '2026-11-05 21:00:00', 'RESOLVED'),
(17, 21, 3, 2, 'Moleskine Dotted Grid Journal Navy Blue', 'Hardcover notebook with elastic band closure and ribbon marker.', 'First page has dedication "To Sophia - Stay curious 2025"', '2026-11-09 09:30:00', 'MATCHED'),
(18, 22, 1, 8, 'Anker 737 Power Bank (PowerCore 24K)', 'Heavy 140W portable battery with OLED color smart display.', 'Has custom vinyl wrap on back with circuit trace pattern', '2026-11-08 16:00:00', 'OPEN'),
(19, 5, 6, 1, 'Silver Titan Minimalist Watch', 'Mesh strap quartz analog watch with dark navy dial.', 'Backplate engraved "Graduation 2023 Mom & Dad"', '2026-11-03 16:00:00', 'CANCELLED'),
(20, 6, 8, 4, 'Klean Kanteen 20oz Insulated Tumbler', 'Brushed stainless steel tumbler with cafe cap lid.', 'Sticker from "Bangalore Coffee Roasters" on back side', '2026-11-10 13:00:00', 'OPEN'),
(21, 7, 5, 6, 'Nike Tech Fleece Hoodie Black (L)', 'Full-zip black athletic hoodie with bonded zip pocket on left arm.', 'Pocket contains a gym locker token numbered 142', '2026-11-09 20:00:00', 'OPEN'),
(22, 8, 2, 1, 'State Driving License & Metro Card', 'Leather bifold cardholder in tan brown leather.', 'Contains driving license for Fatima Al-Mansoor and campus cafeteria debit pass', '2026-11-02 11:30:00', 'RESOLVED'),
(23, 9, 10, 5, 'Wacom Intuos Pro Pen Stylus', 'Black stylus pen with two side buttons and silicone grip.', 'Includes pen stand with 5 replacement felt nibs inside base', '2026-11-07 14:00:00', 'OPEN'),
(24, 10, 4, 3, 'Bellroy Transit Workpack 20L Charcoal', 'Weatherproof recycled fabric backpack with padded laptop pocket.', 'Hidden side zip contains an asthma inhaler and glasses cleaning microfiber', '2026-11-10 15:30:00', 'OPEN');

-- 5. FOUND ITEMS
INSERT INTO found_items (found_item_id, finder_user_id, category_id, found_location_id, storage_location_id, current_custodian_id, item_title, public_description, found_datetime, status) VALUES
(1, 2, 1, 1, 1, 2, 'Dell XPS 13 Ultrabook in Sleeve', 'Silver 13-inch laptop left unattended at second floor library study table.', '2026-11-05 15:00:00', 'RESERVED'),
(2, 4, 2, 4, 4, 4, 'Student ID Card - CSE / ECE', 'Student identification card found on table near canteen juice counter.', '2026-11-06 12:45:00', 'RETURNED'),
(3, 3, 7, 7, 7, 3, 'Enfield Key on Braided Keychain', 'Found dropped between parked two-wheelers in Section B parking.', '2026-11-07 10:00:00', 'AVAILABLE'),
(4, 2, 8, 2, 2, 2, 'Blue Hydro Flask Flask Bottle', 'Insulated sports bottle recovered from Turing Lecture Hall 301.', '2026-11-08 11:30:00', 'AVAILABLE'),
(5, 4, 4, 1, 1, 4, 'Black Rucksack with Straps', 'Heavy canvas backpack left on study carrel at closing time.', '2026-11-08 17:30:00', 'AVAILABLE'),
(6, 3, 1, 2, 2, 3, 'Sony Over-Ear Noise Cancelling Headphones', 'Premium black audio headphones in zipped protective travel case.', '2026-11-09 14:00:00', 'RESERVED'),
(7, 2, 3, 1, 1, 2, 'Silberschatz Database Textbook 7th Ed', 'Textbook found in library returns bin with yellow highlighter flags.', '2026-11-04 11:30:00', 'RETURNED'),
(8, 4, 1, 4, 4, 4, 'White Stylus Pen for Tablet', 'Apple stylus found near canteen dining table 12.', '2026-11-09 17:30:00', 'AVAILABLE'),
(9, 3, 6, 6, 3, 3, 'Black Casio G-Shock Watch', 'Sports digital watch recovered from gym bench press bench.', '2026-11-07 19:15:00', 'RETURNED'),
(10, 4, 5, 5, 4, 4, 'Grey Fleece Jacket Zip-Up', 'Medium-sized grey winter jacket left on seat in main auditorium.', '2026-11-06 16:30:00', 'AVAILABLE'),
(11, 2, 1, 2, 1, 2, 'White High-Wattage USB-C Laptop Charger', '67W power adapter and cable left plugged into lab wall outlet.', '2026-11-10 12:15:00', 'AVAILABLE'),
(12, 3, 2, 9, 3, 3, 'Official University Document Plastic Folder', 'A4 clear folder containing sealed educational transcripts.', '2026-11-10 15:00:00', 'AVAILABLE'),
(13, 4, 9, 6, 3, 3, 'Red/Black Badminton Racket in Cover', 'High-end graphite badminton racket left at badminton court 2.', '2026-11-08 20:00:00', 'RETURNED'),
(14, 2, 1, 1, 1, 2, 'Kindle E-Reader in Green Case', 'Touchscreen ebook reader found on soft armchair in quiet zone.', '2026-11-09 15:45:00', 'AVAILABLE'),
(15, 3, 6, 4, 3, 3, 'Tortoise Frame Polarized Sunglasses', 'Designer sunglasses found on canteen terrace ledge.', '2026-11-10 13:15:00', 'AVAILABLE'),
(16, 4, 7, 10, 3, 3, 'Keys on Carabiner with Toy Pendant', 'Cluster of keys on colored ring with Lego character.', '2026-11-05 21:30:00', 'RETURNED'),
(17, 2, 3, 2, 1, 2, 'Blue Dotted Grid Hardcover Notebook', 'Notes journal found in CSE Lab 304 desk compartment.', '2026-11-09 10:15:00', 'AVAILABLE'),
(18, 3, 1, 8, 3, 3, 'High Capacity Portable Power Bank', 'Black battery pack with digital LED display screen.', '2026-11-08 17:00:00', 'AVAILABLE'),
(19, 4, 8, 4, 4, 4, 'Stainless Steel Drink Tumbler', 'Silver thermal coffee tumbler with drinking flap.', '2026-11-10 13:45:00', 'AVAILABLE'),
(20, 2, 2, 1, 1, 2, 'Tan Leather Card Wallet with ID', 'Contains official ID documents and cards.', '2026-11-02 12:00:00', 'RETURNED'),
(21, 3, 5, 6, 3, 3, 'Black Sport Athletic Sweatshirt', 'Black fleece jumper found in locker room changing area.', '2026-11-09 20:45:00', 'AVAILABLE'),
(22, 4, 10, 5, 4, 4, 'Digital Drawing Tablet Pen Stylus', 'Specialist stylus pen left in auditorium tech console booth.', '2026-11-07 14:45:00', 'AVAILABLE'),
(23, 2, 1, 3, 1, 2, 'TI-84 Plus CE Graphing Calculator', 'Color graphing calculator in sliding plastic case.', '2026-11-11 09:30:00', 'PENDING_REVIEW'),
(24, 3, 6, 7, 3, 3, 'Titan Silver Wristwatch on Metal Band', 'Old analog watch recovered near parking lot perimeter fence.', '2026-10-25 17:00:00', 'ARCHIVED');

-- 6. REPORT IMAGES
INSERT INTO report_images (image_id, lost_report_id, found_item_id, image_url, is_primary) VALUES
(1, 1, NULL, '/uploads/sample_dell_xps.jpg', 1),
(2, NULL, 1, '/uploads/sample_dell_xps.jpg', 1),
(3, 2, NULL, '/uploads/sample_id_card.jpg', 1),
(4, NULL, 2, '/uploads/sample_id_card.jpg', 1),
(5, NULL, 3, '/uploads/sample_enfield_keys.jpg', 1),
(6, 4, NULL, '/uploads/sample_hydro_flask.jpg', 1),
(7, NULL, 4, '/uploads/sample_hydro_flask.jpg', 1),
(8, NULL, 5, '/uploads/sample_backpack.jpg', 1),
(9, 6, NULL, '/uploads/sample_sony_headphones.jpg', 1),
(10, NULL, 6, '/uploads/sample_sony_headphones.jpg', 1),
(11, 7, NULL, '/uploads/sample_db_book.jpg', 1),
(12, NULL, 7, '/uploads/sample_db_book.jpg', 1),
(13, NULL, 8, '/uploads/sample_apple_pencil.jpg', 1),
(14, 9, NULL, '/uploads/sample_casio_watch.jpg', 1),
(15, NULL, 9, '/uploads/sample_casio_watch.jpg', 1),
(16, 10, NULL, '/uploads/sample_fleece_jacket.jpg', 1),
(17, NULL, 10, '/uploads/sample_fleece_jacket.jpg', 1),
(18, NULL, 11, '/uploads/sample_charger.jpg', 1),
(19, NULL, 12, '/uploads/sample_transcript_folder.jpg', 1),
(20, 13, NULL, '/uploads/sample_badminton_racket.jpg', 1),
(21, NULL, 13, '/uploads/sample_badminton_racket.jpg', 1),
(22, NULL, 14, '/uploads/sample_kindle.jpg', 1),
(23, NULL, 15, '/uploads/sample_sunglasses.jpg', 1),
(24, 16, NULL, '/uploads/sample_carabiner_keys.jpg', 1),
(25, NULL, 16, '/uploads/sample_carabiner_keys.jpg', 1),
(26, 17, NULL, '/uploads/sample_journal.jpg', 1),
(27, NULL, 17, '/uploads/sample_journal.jpg', 1),
(28, NULL, 18, '/uploads/sample_power_bank.jpg', 1);

-- 7. MATCH SUGGESTIONS
INSERT INTO match_suggestions (match_id, lost_report_id, found_item_id, match_score, match_reason, status) VALUES
(1, 1, 1, 95.00, 'Exact category match (35pts) + Main Library location match (25pts) + Lost/found within 30 min (25pts) + XPS ultrabook keyword match (10pts)', 'ACCEPTED'),
(2, 2, 2, 92.00, 'Documents & ID category match (35pts) + Main Canteen location match (25pts) + Same hour discovery (25pts) + ID card keyword overlap (7pts)', 'ACCEPTED'),
(3, 4, 4, 88.00, 'Water Bottles category match (35pts) + CSE Department location match (25pts) + Lost/found within 1 hour (20pts) + Hydro flask keyword (8pts)', 'SUGGESTED'),
(4, 5, 5, 85.00, 'Bags category match (35pts) + Main Library match (25pts) + Same afternoon discovery (20pts) + Backpack keyword (5pts)', 'SUGGESTED'),
(5, 6, 6, 92.00, 'Electronics category match (35pts) + CSE Department match (25pts) + Lost/found within 40 min (22pts) + Sony headphones keyword (10pts)', 'ACCEPTED'),
(6, 7, 7, 95.00, 'Books category match (35pts) + Main Library match (25pts) + Same morning discovery (25pts) + Silberschatz textbook keyword (10pts)', 'ACCEPTED'),
(7, 8, 8, 86.00, 'Electronics category match (35pts) + Main Canteen match (25pts) + Same hour discovery (20pts) + Stylus pen keyword (6pts)', 'SUGGESTED'),
(8, 9, 9, 94.00, 'Accessories category match (35pts) + Sports Complex match (25pts) + Evening gym time window (24pts) + G-Shock watch keyword (10pts)', 'ACCEPTED'),
(9, 10, 10, 89.00, 'Clothing category match (35pts) + Auditorium match (25pts) + Lost/found within 1 hour (20pts) + Fleece jacket keyword (9pts)', 'SUGGESTED'),
(10, 11, 11, 87.00, 'Electronics category match (35pts) + CSE Lab location match (25pts) + Same morning window (20pts) + USB-C charger keyword (7pts)', 'SUGGESTED'),
(11, 12, 12, 90.00, 'Documents category match (35pts) + Administrative Block match (25pts) + Same hour discovery (22pts) + Transcripts folder keyword (8pts)', 'SUGGESTED'),
(12, 13, 13, 95.00, 'Sports Equipment category match (35pts) + Sports Complex match (25pts) + Same evening court play (25pts) + Badminton racket keyword (10pts)', 'ACCEPTED'),
(13, 14, 14, 91.00, 'Electronics category match (35pts) + Main Library match (25pts) + Same hour recovery (23pts) + Kindle e-reader keyword (8pts)', 'SUGGESTED'),
(14, 15, 15, 87.00, 'Accessories category match (35pts) + Main Canteen match (25pts) + Lunch hour recovery (20pts) + Sunglasses keyword (7pts)', 'SUGGESTED'),
(15, 16, 16, 94.00, 'Keys category match (35pts) + Hostel Block match (25pts) + Night recovery window (24pts) + Carabiner keys keyword (10pts)', 'ACCEPTED'),
(16, 17, 17, 90.00, 'Books category match (35pts) + CSE Department match (25pts) + Morning lecture window (22pts) + Dotted notebook keyword (8pts)', 'SUGGESTED'),
(17, 18, 18, 88.00, 'Electronics category match (35pts) + Laboratory Block match (25pts) + Afternoon lab time (20pts) + Power bank keyword (8pts)', 'SUGGESTED'),
(18, 20, 19, 82.00, 'Water Bottles category match (35pts) + Main Canteen match (25pts) + Same day recovery (15pts) + Tumbler keyword (7pts)', 'SUGGESTED'),
(19, 21, 21, 88.00, 'Clothing category match (35pts) + Sports Complex match (25pts) + Evening gym time (20pts) + Sweatshirt keyword (8pts)', 'SUGGESTED'),
(20, 22, 20, 96.00, 'Documents category match (35pts) + Main Library match (25pts) + Same morning discovery (25pts) + Leather wallet ID keyword (11pts)', 'ACCEPTED');

-- 8. CLAIMS
INSERT INTO claims (claim_id, found_item_id, claimant_user_id, linked_lost_report_id, claim_description, status, reviewed_by, reviewed_at, decision_notes) VALUES
(1, 1, 5, 1, 'My Dell XPS 13 was left on 2nd floor library table during my afternoon algorithms revision.', 'APPROVED', 1, '2026-11-06 10:00:00', 'Verified stickers (Octocat & Arch Linux) and terminal login username aarav_p.'),
(2, 2, 6, 2, 'My plastic student ID card with blue lanyard was lost while ordering lunch.', 'APPROVED', 1, '2026-11-06 14:00:00', 'Physical photo matches student Chloe Bennet; registration number STU-2023-EC-018 verified.'),
(3, 4, 8, 4, 'Left my blue Hydro Flask in Turing Hall 301 after bioinformatics lecture.', 'PENDING', NULL, NULL, NULL),
(4, 6, 10, 6, 'Left my Sony WH-1000XM4 headphones in Turing Hallway during lunch.', 'APPROVED', 1, '2026-11-09 16:30:00', 'Expected answers for ear cup replacement matches applicant description.'),
(5, 7, 11, 7, 'Database System Concepts book borrowed from university library for semester prep.', 'APPROVED', 1, '2026-11-04 15:00:00', 'Library barcode and handwritten notes verified against student account.'),
(6, 8, 12, 8, 'Apple Pencil slipped out of my magnetic tablet case at lunch.', 'UNDER_REVIEW', 1, '2026-11-10 09:00:00', 'Pending claimant answer for custom engraving text.'),
(7, 9, 13, 9, 'Casio G-Shock CasiOak watch left on gym bench after workout.', 'APPROVED', 1, '2026-11-08 09:30:00', 'Backplate serial number 9842 verified against box receipt.'),
(8, 10, 14, 10, 'Columbia grey fleece left draped on chair during college cultural orientation.', 'PENDING', NULL, NULL, NULL),
(9, 13, 17, 13, 'Yonex Astrox 88D Pro badminton racket forgotten after evening doubles match.', 'APPROVED', 1, '2026-11-09 09:00:00', 'Grip color, string tension (27lbs), and frame nick matched.'),
(10, 16, 20, 16, 'Keys on red carabiner with Lego Batman keychain lost near hostel lounge.', 'APPROVED', 1, '2026-11-06 08:30:00', 'Tested against hostel room door 104 in presence of warden.'),
(11, 20, 8, 22, 'Brown leather card wallet containing my driving license and cafeteria pass.', 'APPROVED', 1, '2026-11-02 14:00:00', 'Government ID matches student full name and residential address.'),
(12, 1, 15, NULL, 'I think this might be my silver Dell laptop from library.', 'REJECTED', 1, '2026-11-06 09:45:00', 'Failed sticker verification; user reported XPS 15, found item is XPS 13.'),
(13, 11, 15, 11, 'My 67W Apple MacBook USB-C fast charger left in Hardware Lab.', 'PENDING', NULL, NULL, NULL),
(14, 12, 16, 12, 'Folder containing my official transcripts and sealed recommendation envelopes.', 'UNDER_REVIEW', 1, '2026-11-10 16:00:00', 'Confirming identity at Admin Block Window 4.');

-- 9. VERIFICATION QUESTIONS
INSERT INTO verification_questions (question_id, found_item_id, question_text, expected_answer, created_by, is_active) VALUES
(1, 1, 'What stickers or distinguishing marks are on the laptop lid?', 'GitHub Octocat and Arch Linux stickers', 2, 1),
(2, 1, 'What is the user login account name on the lock screen?', 'aarav_p', 2, 1),
(3, 4, 'What initials are engraved or etched near the bottle rim?', 'F.A.', 2, 1),
(4, 6, 'Describe any customization on the headphone ear cushions or case interior.', 'Left inner ear cup has custom grey memory foam replacement', 3, 1),
(5, 8, 'What inscription or engraving is on the side of the stylus?', 'J.C. 2024', 4, 1),
(6, 9, 'What are the last 4 digits of the casing serial number?', '9842', 3, 1),
(7, 10, 'What specific receipt or paper is stored in the jacket chest pocket?', 'Bookstore receipt dated Nov 3', 4, 1),
(8, 13, 'What type and tension of string is used on this badminton racket?', 'BG65Ti at 27lbs', 3, 1),
(9, 16, 'What miniature toy figurine is attached to the carabiner?', 'Lego Batman', 4, 1);

-- 10. CLAIM RESPONSES
INSERT INTO claim_responses (response_id, claim_id, question_id, response_text, verification_status, verified_by, verified_at) VALUES
(1, 1, 1, 'It has an Octocat sticker and an Arch Linux sticker on the top aluminum casing.', 'CORRECT', 1, '2026-11-06 09:55:00'),
(2, 1, 2, 'aarav_p', 'CORRECT', 1, '2026-11-06 09:56:00'),
(3, 4, 4, 'The left ear cup was replaced with third-party grey memory foam after the original peeled.', 'CORRECT', 1, '2026-11-09 16:25:00'),
(4, 6, 5, 'It has J.C. 2024 engraved near the flat charging surface.', 'PENDING', NULL, NULL),
(5, 7, 6, 'Serial ending in 9842.', 'CORRECT', 1, '2026-11-08 09:25:00'),
(6, 9, 8, 'Strung with BG65 Titanium string at around 27 lbs tension with yellow overgrip.', 'CORRECT', 1, '2026-11-09 08:50:00'),
(7, 10, 9, 'A miniature Lego Batman keychain.', 'CORRECT', 1, '2026-11-06 08:25:00'),
(8, 12, 1, 'I think it has a plain silver top or an Intel sticker.', 'INCORRECT', 1, '2026-11-06 09:40:00');

-- 11. CUSTODY RECORDS
INSERT INTO custody_records (custody_id, found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by) VALUES
(1, 1, NULL, 2, 1, 'REPORTED', 'Item found unattended at Library 2nd floor desk; taken into custody by library staff.', 2),
(2, 2, NULL, 4, 4, 'REPORTED', 'Found on canteen table; turned in to Student Union helpdesk.', 4),
(3, 2, 4, 1, 9, 'TRANSFERRED', 'ID card transferred to Central Security Administrative desk for owner dispatch.', 1),
(4, 2, 1, 6, 9, 'HANDED_OVER', 'Handed over directly to student Chloe Bennet upon registration verification.', 1),
(5, 3, NULL, 3, 7, 'REPORTED', 'Motorcycle key picked up during parking perimeter patrol.', 3),
(6, 4, NULL, 2, 2, 'REPORTED', 'Recovered from Turing Hall podium after bio lecture.', 2),
(7, 6, NULL, 3, 2, 'REPORTED', 'High-value audio gear logged in Security locker.', 3),
(8, 7, NULL, 2, 1, 'REPORTED', 'Book recovered from return cart; kept at Circulation Desk.', 2),
(9, 7, 2, 11, 1, 'HANDED_OVER', 'Circulation desk returned textbook to borrowing student Ibrahim Khan.', 2),
(10, 9, NULL, 3, 6, 'REPORTED', 'Found on sports complex gym bench by duty trainer.', 3),
(11, 9, 3, 13, 6, 'HANDED_OVER', 'Watch handed back to student Kevin O Connor after serial check.', 3),
(12, 13, NULL, 3, 6, 'REPORTED', 'Sports gear logged at recreation equipment desk.', 3),
(13, 13, 3, 17, 6, 'HANDED_OVER', 'Badminton racket returned to Oliver Wright.', 3),
(14, 16, NULL, 4, 10, 'REPORTED', 'Keys discovered on hostel lounge low table.', 4),
(15, 16, 4, 20, 10, 'HANDED_OVER', 'Returned to Rohan Verma in front of Hostel Warden.', 4),
(16, 20, NULL, 2, 1, 'REPORTED', 'Wallet handed over by cleaning staff to library counter.', 2),
(17, 20, 2, 8, 1, 'HANDED_OVER', 'Returned to Fatima Al-Mansoor after identity authentication.', 2);

-- 12. HANDOVER RECORDS
INSERT INTO handover_records (handover_id, claim_id, handed_over_by, received_by, handover_location_id, handover_datetime, receiver_confirmed, notes) VALUES
(1, 2, 1, 6, 9, '2026-11-06 14:15:00', 1, 'Student Chloe Bennet collected her college ID card at Admin Block Window 4.'),
(2, 5, 2, 11, 1, '2026-11-04 15:30:00', 1, 'Textbook handed over at Library Circulation Desk to Ibrahim Khan.'),
(3, 7, 3, 13, 6, '2026-11-08 10:00:00', 1, 'Casio G-Shock collected by Kevin O Connor at Sports Complex security desk.'),
(4, 9, 3, 17, 6, '2026-11-09 09:30:00', 1, 'Yonex Astrox 88D Pro collected by Oliver Wright with student identity card verified.'),
(5, 10, 4, 20, 10, '2026-11-06 09:00:00', 1, 'Carabiner keys handed over at Hostel Block A reception to Rohan Verma.'),
(6, 11, 2, 8, 1, '2026-11-02 14:30:00', 1, 'Tan leather wallet with driver license handed over to Fatima Al-Mansoor.');
