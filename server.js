// server.ts
import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import multer from "multer";
import path2 from "path";
import fs2 from "fs";

// src/backend/config/db.ts
import mysql from "mysql2/promise";
import Database from "better-sqlite3";
import path from "path";
import fs from "fs";
var DB_HOST = process.env.DB_HOST || "localhost";
var DB_PORT = parseInt(process.env.DB_PORT || "3306", 10);
var DB_USER = process.env.DB_USER || "root";
var DB_PASSWORD = process.env.DB_PASSWORD || "";
var DB_NAME = process.env.DB_NAME || "findit_db";
async function initDatabase(options = {}) {
  let mysqlPool = null;
  let sqliteDb = null;
  let usingMySQL = false;
  const requestedDialect = (options.dialect || process.env.DB_DIALECT || "mysql").toLowerCase();
  const strictMySQL = process.env.DB_STRICT === "true";
  if (requestedDialect !== "sqlite" && process.env.DB_HOST && process.env.DB_NAME) {
    try {
      const testPool = mysql.createPool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0
      });
      const conn = await testPool.getConnection();
      await conn.ping();
      conn.release();
      mysqlPool = testPool;
      usingMySQL = true;
      console.log(`[FindIT DB] Successfully connected to live MySQL Server: ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}`);
      return createPoolInterface({ mysqlPool, sqliteDb, usingMySQL });
    } catch (err) {
      if (strictMySQL) {
        throw new Error(`Strict MySQL mode enabled (DB_STRICT=true), failed to connect to ${DB_HOST}:${DB_PORT}/${DB_NAME}: ${err.message}`);
      }
      console.warn(`[FindIT DB] MySQL Server not reachable on ${DB_HOST}:${DB_PORT} (${err.message}). Activating SQLite fallback runtime with mirrored 12-table schema & ACID transactions.`);
    }
  }
  const dbFilePath = options.dbPath || process.env.SQLITE_PATH || "/tmp/findit.sqlite";
  const dbDir = path.dirname(dbFilePath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  const isNewDb = !fs.existsSync(dbFilePath);
  sqliteDb = new Database(dbFilePath);
  sqliteDb.pragma("foreign_keys = ON");
  sqliteDb.pragma("journal_mode = WAL");
  if (isNewDb || shouldReinitialize(sqliteDb)) {
    bootstrapSqliteSchema(sqliteDb);
  }
  usingMySQL = false;
  console.log(`[FindIT DB] Active Engine: SQLite Relational Database (at ${dbFilePath}) with full 12-table schema, CHECK/FK constraints & ACID transactions.`);
  return createPoolInterface({ mysqlPool, sqliteDb, usingMySQL });
}
function shouldReinitialize(sqliteDb) {
  try {
    const row = sqliteDb.prepare("SELECT count(*) as count FROM sqlite_master WHERE type='table' AND name='users'").get();
    return !row || row.count === 0;
  } catch {
    return true;
  }
}
function bootstrapSqliteSchema(db) {
  console.log("[FindIT DB] Bootstrapping 12 relational tables, constraints, indexes, and seed records...");
  const schemaStatements = `
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      campus_email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'STUDENT' CHECK (role IN ('STUDENT', 'STAFF', 'ADMIN')),
      department TEXT,
      registration_number TEXT UNIQUE,
      phone TEXT,
      account_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (account_status IN ('ACTIVE', 'BLOCKED')),
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
    CREATE INDEX IF NOT EXISTS idx_users_email ON users(campus_email);

    CREATE TABLE IF NOT EXISTS categories (
      category_id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_name TEXT NOT NULL UNIQUE,
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS campus_locations (
      location_id INTEGER PRIMARY KEY AUTOINCREMENT,
      building_name TEXT NOT NULL,
      area_name TEXT NOT NULL,
      floor_number TEXT,
      landmark TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_locations_building ON campus_locations(building_name);

    CREATE TABLE IF NOT EXISTS lost_reports (
      lost_report_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      location_id INTEGER NOT NULL,
      item_title TEXT NOT NULL,
      public_description TEXT NOT NULL,
      private_identifying_details TEXT,
      lost_datetime DATETIME NOT NULL,
      status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'MATCHED', 'RESOLVED', 'CANCELLED')),
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_lost_category_status ON lost_reports(category_id, status);
    CREATE INDEX IF NOT EXISTS idx_lost_date ON lost_reports(lost_datetime);
    CREATE INDEX IF NOT EXISTS idx_lost_user ON lost_reports(user_id);

    CREATE TABLE IF NOT EXISTS found_items (
      found_item_id INTEGER PRIMARY KEY AUTOINCREMENT,
      finder_user_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      found_location_id INTEGER NOT NULL,
      storage_location_id INTEGER,
      current_custodian_id INTEGER,
      item_title TEXT NOT NULL,
      public_description TEXT NOT NULL,
      found_datetime DATETIME NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_REVIEW' CHECK (status IN ('PENDING_REVIEW', 'AVAILABLE', 'RESERVED', 'RETURNED', 'ARCHIVED')),
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (finder_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (found_location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (storage_location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (current_custodian_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_found_category_status ON found_items(category_id, status);
    CREATE INDEX IF NOT EXISTS idx_found_date ON found_items(found_datetime);
    CREATE INDEX IF NOT EXISTS idx_found_custodian ON found_items(current_custodian_id);

    CREATE TABLE IF NOT EXISTS report_images (
      image_id INTEGER PRIMARY KEY AUTOINCREMENT,
      lost_report_id INTEGER,
      found_item_id INTEGER,
      image_url TEXT NOT NULL,
      is_primary INTEGER NOT NULL DEFAULT 0,
      uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (lost_report_id) REFERENCES lost_reports(lost_report_id) ON DELETE CASCADE ON UPDATE CASCADE,
      FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE CASCADE ON UPDATE CASCADE,
      CONSTRAINT chk_image_parent CHECK (
        (lost_report_id IS NOT NULL AND found_item_id IS NULL) OR
        (lost_report_id IS NULL AND found_item_id IS NOT NULL)
      )
    );
    CREATE INDEX IF NOT EXISTS idx_img_lost ON report_images(lost_report_id);
    CREATE INDEX IF NOT EXISTS idx_img_found ON report_images(found_item_id);

    CREATE TABLE IF NOT EXISTS match_suggestions (
      match_id INTEGER PRIMARY KEY AUTOINCREMENT,
      lost_report_id INTEGER NOT NULL,
      found_item_id INTEGER NOT NULL,
      match_score REAL NOT NULL DEFAULT 0.00,
      match_reason TEXT,
      status TEXT NOT NULL DEFAULT 'SUGGESTED' CHECK (status IN ('SUGGESTED', 'ACCEPTED', 'DISMISSED')),
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (lost_report_id) REFERENCES lost_reports(lost_report_id) ON DELETE CASCADE ON UPDATE CASCADE,
      FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE CASCADE ON UPDATE CASCADE,
      UNIQUE (lost_report_id, found_item_id)
    );
    CREATE INDEX IF NOT EXISTS idx_match_score ON match_suggestions(match_score);

    CREATE TABLE IF NOT EXISTS claims (
      claim_id INTEGER PRIMARY KEY AUTOINCREMENT,
      found_item_id INTEGER NOT NULL,
      claimant_user_id INTEGER NOT NULL,
      linked_lost_report_id INTEGER,
      claim_description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
      reviewed_by INTEGER,
      reviewed_at DATETIME,
      decision_notes TEXT,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (claimant_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (linked_lost_report_id) REFERENCES lost_reports(lost_report_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      UNIQUE (found_item_id, claimant_user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(found_item_id, status);

    CREATE TABLE IF NOT EXISTS verification_questions (
      question_id INTEGER PRIMARY KEY AUTOINCREMENT,
      found_item_id INTEGER NOT NULL,
      question_text TEXT NOT NULL,
      expected_answer TEXT NOT NULL,
      created_by INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE CASCADE ON UPDATE CASCADE,
      FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_q_found ON verification_questions(found_item_id);

    CREATE TABLE IF NOT EXISTS claim_responses (
      response_id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL,
      question_id INTEGER NOT NULL,
      response_text TEXT NOT NULL,
      verification_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING', 'CORRECT', 'INCORRECT')),
      verified_by INTEGER,
      verified_at DATETIME,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (claim_id) REFERENCES claims(claim_id) ON DELETE CASCADE ON UPDATE CASCADE,
      FOREIGN KEY (question_id) REFERENCES verification_questions(question_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (verified_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      UNIQUE (claim_id, question_id)
    );

    CREATE TABLE IF NOT EXISTS custody_records (
      custody_id INTEGER PRIMARY KEY AUTOINCREMENT,
      found_item_id INTEGER NOT NULL,
      from_user_id INTEGER,
      to_user_id INTEGER,
      location_id INTEGER,
      action TEXT NOT NULL CHECK (action IN ('REPORTED', 'DEPOSITED', 'TRANSFERRED', 'HANDED_OVER')),
      notes TEXT,
      recorded_by INTEGER NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (found_item_id) REFERENCES found_items(found_item_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (from_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (to_user_id) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (recorded_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_cust_item_date ON custody_records(found_item_id, created_at);

    CREATE TABLE IF NOT EXISTS handover_records (
      handover_id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL UNIQUE,
      handed_over_by INTEGER NOT NULL,
      received_by INTEGER NOT NULL,
      handover_location_id INTEGER NOT NULL,
      handover_datetime DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      receiver_confirmed INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      FOREIGN KEY (claim_id) REFERENCES claims(claim_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (handed_over_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (received_by) REFERENCES users(user_id) ON DELETE RESTRICT ON UPDATE CASCADE,
      FOREIGN KEY (handover_location_id) REFERENCES campus_locations(location_id) ON DELETE RESTRICT ON UPDATE CASCADE
    );

    CREATE VIEW IF NOT EXISTS view_available_found_items AS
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
  `;
  db.exec(schemaStatements);
  try {
    const seedPath = path.resolve(process.cwd(), "database", "seed.sql");
    if (fs.existsSync(seedPath)) {
      const seedContent = fs.readFileSync(seedPath, "utf8");
      const lines = seedContent.split("\n");
      const statements = [];
      let current = "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith("--") || trimmed.startsWith("USE ")) continue;
        if (!trimmed) continue;
        current += " " + trimmed;
        if (trimmed.endsWith(";")) {
          statements.push(current.trim());
          current = "";
        }
      }
      for (const stmt of statements) {
        if (stmt.toUpperCase().startsWith("INSERT")) {
          try {
            db.exec(stmt);
          } catch (e) {
            if (!e.message.includes("UNIQUE constraint failed")) {
              console.warn("[FindIT DB Seed Notice]:", e.message);
            }
          }
        }
      }
      console.log("[FindIT DB] Seed data loaded successfully. Total seed batches: " + statements.length);
    }
  } catch (err) {
    console.error("[FindIT DB] Failed to seed database:", err.message);
  }
}
function normalizeSql(sql) {
  return sql.replace(/SELECT\s+\.\.\.\s+FOR UPDATE/gi, "").replace(/FOR UPDATE/gi, "").replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m'\)/gi, "strftime('%Y-%m', $1)").replace(/TIMESTAMPDIFF\(HOUR,\s*([^,]+),\s*([^)]+)\)/gi, "(strftime('%s', $2) - strftime('%s', $1)) / 3600").replace(/TIMESTAMPDIFF\(DAY,\s*([^,]+),\s*([^)]+)\)/gi, "(strftime('%s', $2) - strftime('%s', $1)) / 86400").replace(/\bIF\(/gi, "IIF(");
}
function createPoolInterface(state) {
  const { mysqlPool, sqliteDb, usingMySQL } = state;
  return {
    isMySQL: () => usingMySQL,
    getEngineName: () => usingMySQL ? "MySQL 8.0 (InnoDB)" : "SQLite 3 (Relational WAL Mode)",
    close: async () => {
      if (mysqlPool) {
        await mysqlPool.end();
      }
      if (sqliteDb) {
        sqliteDb.close();
      }
    },
    query: async (sql, params = []) => {
      if (usingMySQL && mysqlPool) {
        const [rows] = await mysqlPool.query(sql, params);
        return rows;
      } else if (sqliteDb) {
        const preparedSql = normalizeSql(sql);
        const stmt = sqliteDb.prepare(preparedSql);
        return stmt.all(params);
      }
      throw new Error("Database not initialized");
    },
    execute: async (sql, params = []) => {
      if (usingMySQL && mysqlPool) {
        const [result] = await mysqlPool.execute(sql, params);
        const res = result;
        return { insertId: res.insertId, affectedRows: res.affectedRows };
      } else if (sqliteDb) {
        const preparedSql = normalizeSql(sql);
        const stmt = sqliteDb.prepare(preparedSql);
        const info = stmt.run(params);
        return { insertId: Number(info.lastInsertRowid), affectedRows: info.changes };
      }
      throw new Error("Database not initialized");
    },
    getConnection: async () => {
      if (usingMySQL && mysqlPool) {
        const conn = await mysqlPool.getConnection();
        return {
          query: async (sql, params = []) => {
            const [rows] = await conn.query(sql, params);
            return rows;
          },
          execute: async (sql, params = []) => {
            const [result] = await conn.execute(sql, params);
            const res = result;
            return { insertId: res.insertId, affectedRows: res.affectedRows };
          },
          beginTransaction: async () => {
            await conn.beginTransaction();
          },
          commit: async () => {
            await conn.commit();
          },
          rollback: async () => {
            await conn.rollback();
          },
          release: () => {
            conn.release();
          }
        };
      } else if (sqliteDb) {
        let inTransaction = false;
        return {
          query: async (sql, params = []) => {
            const preparedSql = normalizeSql(sql);
            const stmt = sqliteDb.prepare(preparedSql);
            return stmt.all(params);
          },
          execute: async (sql, params = []) => {
            const preparedSql = normalizeSql(sql);
            const stmt = sqliteDb.prepare(preparedSql);
            const info = stmt.run(params);
            return { insertId: Number(info.lastInsertRowid), affectedRows: info.changes };
          },
          beginTransaction: async () => {
            if (!inTransaction) {
              sqliteDb.exec("BEGIN IMMEDIATE;");
              inTransaction = true;
            }
          },
          commit: async () => {
            if (inTransaction) {
              sqliteDb.exec("COMMIT;");
              inTransaction = false;
            }
          },
          rollback: async () => {
            if (inTransaction) {
              sqliteDb.exec("ROLLBACK;");
              inTransaction = false;
            }
          },
          release: () => {
            if (inTransaction) {
              try {
                sqliteDb.exec("ROLLBACK;");
              } catch {
              }
              inTransaction = false;
            }
          }
        };
      }
      throw new Error("Database not initialized");
    }
  };
}

// src/backend/middleware/authMiddleware.ts
import jwt from "jsonwebtoken";
var JWT_SECRET = process.env.JWT_SECRET || "findit_super_secret_jwt_key_2026_campus_auth";
function generateToken(user) {
  return jwt.sign(
    {
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      department: user.department
    },
    JWT_SECRET,
    { expiresIn: "7d" }
  );
}
function authMiddleware(req, res, next) {
  const token = req.cookies?.token || (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.split(" ")[1] : null);
  if (!token) {
    res.status(401).json({ success: false, error: "Authentication required. Please log in." });
    return;
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ success: false, error: "Session expired or invalid token. Please log in again." });
  }
}
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ success: false, error: "Unauthorized" });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: `Access denied. Requires one of roles: [${allowedRoles.join(", ")}]. Your role is ${req.user.role}.`
      });
      return;
    }
    next();
  };
}

// src/backend/routes/authRoutes.ts
import { Router } from "express";
import bcrypt from "bcryptjs";
import jwt2 from "jsonwebtoken";
var JWT_SECRET2 = process.env.JWT_SECRET || "findit_super_secret_jwt_key_2026_campus_auth";
var AUTH_WINDOW_MS = 15 * 60 * 1e3;
var AUTH_MAX_ATTEMPTS = 25;
var authAttempts = /* @__PURE__ */ new Map();
function authRateLimiter(maxAttempts = AUTH_MAX_ATTEMPTS) {
  return (req, res, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const key = `${clientIp}:${req.path}`;
    const now = Date.now();
    const timestamps = (authAttempts.get(key) || []).filter((ts) => now - ts < AUTH_WINDOW_MS);
    if (timestamps.length >= maxAttempts) {
      const oldest = timestamps[0];
      const retryAfterSec = Math.max(1, Math.ceil((AUTH_WINDOW_MS - (now - oldest)) / 1e3));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        success: false,
        error: "Too many authentication attempts. Please wait before trying again."
      });
      return;
    }
    timestamps.push(now);
    authAttempts.set(key, timestamps);
    next();
  };
}
function setAuthCookie(req, res, token) {
  const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
  res.cookie("token", token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1e3
  });
}
function createAuthRouter(pool) {
  const router = Router();
  router.post("/register", authRateLimiter(), async (req, res) => {
    try {
      const { fullName, campusEmail, password, department, registrationNumber, phone } = req.body;
      if (typeof fullName !== "string" || typeof campusEmail !== "string" || typeof password !== "string" || !fullName.trim() || !campusEmail.trim() || !password) {
        res.status(400).json({ success: false, error: "Full name, campus email, and password are required." });
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(campusEmail.trim())) {
        res.status(400).json({ success: false, error: "Please enter a valid email address." });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ success: false, error: "Password must be at least 6 characters." });
        return;
      }
      const normalizedEmail = campusEmail.toLowerCase().trim();
      const normalizedReg = typeof registrationNumber === "string" && registrationNumber.trim() ? registrationNumber.trim() : null;
      const existing = await pool.query(
        normalizedReg ? "SELECT user_id FROM users WHERE campus_email = ? OR registration_number = ?" : "SELECT user_id FROM users WHERE campus_email = ?",
        normalizedReg ? [normalizedEmail, normalizedReg] : [normalizedEmail]
      );
      if (existing.length > 0) {
        res.status(409).json({ success: false, error: "An account with this campus email or registration number already exists." });
        return;
      }
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);
      const result = await pool.execute(
        `INSERT INTO users (full_name, campus_email, password_hash, role, department, registration_number, phone, account_status)
         VALUES (?, ?, ?, 'STUDENT', ?, ?, ?, 'ACTIVE')`,
        [
          fullName.trim(),
          normalizedEmail,
          passwordHash,
          typeof department === "string" && department.trim() ? department.trim() : null,
          normalizedReg,
          typeof phone === "string" && phone.trim() ? phone.trim() : null
        ]
      );
      const newUserRows = await pool.query(
        "SELECT user_id, full_name, campus_email, role, department, registration_number, phone, account_status FROM users WHERE user_id = ?",
        [result.insertId]
      );
      const userRecord = newUserRows[0];
      const tokenPayload = {
        userId: userRecord.user_id,
        fullName: userRecord.full_name,
        email: userRecord.campus_email,
        role: userRecord.role,
        department: userRecord.department
      };
      const token = generateToken(tokenPayload);
      setAuthCookie(req, res, token);
      res.status(201).json({
        success: true,
        message: "Account registered successfully.",
        user: userRecord,
        token
      });
    } catch (err) {
      console.error("Registration error:", err);
      res.status(500).json({ success: false, error: "Registration failed due to a server error." });
    }
  });
  router.post("/login", authRateLimiter(), async (req, res) => {
    try {
      const { campusEmail, password } = req.body;
      if (typeof campusEmail !== "string" || typeof password !== "string" || !campusEmail.trim() || !password) {
        res.status(400).json({ success: false, error: "Campus email and password are required." });
        return;
      }
      const rows = await pool.query(
        "SELECT user_id, full_name, campus_email, password_hash, role, department, registration_number, phone, account_status FROM users WHERE campus_email = ?",
        [campusEmail.toLowerCase().trim()]
      );
      if (rows.length === 0) {
        res.status(401).json({ success: false, error: "Invalid email or password." });
        return;
      }
      const user = rows[0];
      if (user.account_status === "BLOCKED") {
        res.status(403).json({ success: false, error: "This campus account is blocked. Please contact the security desk." });
        return;
      }
      let isMatch = false;
      try {
        isMatch = await bcrypt.compare(password, user.password_hash);
      } catch {
        isMatch = false;
      }
      if (!isMatch) {
        res.status(401).json({ success: false, error: "Invalid email or password." });
        return;
      }
      const tokenPayload = {
        userId: user.user_id,
        fullName: user.full_name,
        email: user.campus_email,
        role: user.role,
        department: user.department
      };
      const token = generateToken(tokenPayload);
      setAuthCookie(req, res, token);
      const safeUser = {
        user_id: user.user_id,
        full_name: user.full_name,
        campus_email: user.campus_email,
        role: user.role,
        department: user.department,
        registration_number: user.registration_number,
        phone: user.phone,
        account_status: user.account_status
      };
      res.json({
        success: true,
        message: "Logged in successfully.",
        user: safeUser,
        token
      });
    } catch (err) {
      console.error("Login error:", err);
      res.status(500).json({ success: false, error: "Login failed due to a server error." });
    }
  });
  router.post("/logout", (req, res) => {
    const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https" || process.env.NODE_ENV === "production";
    res.clearCookie("token", {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax"
    });
    res.json({ success: true, message: "Logged out successfully." });
  });
  router.get("/session", async (req, res) => {
    try {
      const token = req.cookies?.token || (req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.split(" ")[1] : null);
      if (!token) {
        res.json({ success: true, authenticated: false, user: null });
        return;
      }
      const decoded = jwt2.verify(token, JWT_SECRET2);
      const rows = await pool.query(
        "SELECT user_id, full_name, campus_email, role, department, registration_number, phone, account_status, created_at FROM users WHERE user_id = ?",
        [decoded.userId]
      );
      if (rows.length === 0 || rows[0].account_status === "BLOCKED") {
        res.json({ success: true, authenticated: false, user: null });
        return;
      }
      res.json({ success: true, authenticated: true, user: rows[0] });
    } catch {
      res.json({ success: true, authenticated: false, user: null });
    }
  });
  router.get("/me", authMiddleware, async (req, res) => {
    try {
      const rows = await pool.query(
        "SELECT user_id, full_name, campus_email, role, department, registration_number, phone, account_status, created_at FROM users WHERE user_id = ?",
        [req.user.userId]
      );
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: "User not found." });
        return;
      }
      res.json({ success: true, user: rows[0] });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  return router;
}

// src/backend/routes/reportsRoutes.ts
import { Router as Router2 } from "express";

// src/backend/services/matchingService.ts
function calculateMatchScore(lost, found) {
  if (lost.categoryId !== found.categoryId) {
    return {
      matchScore: 0,
      matchReason: "Incompatible item category.",
      isMatch: false
    };
  }
  let score = 35;
  const reasons = ["Category match (+35)"];
  if (lost.locationId === found.locationId) {
    score += 25;
    reasons.push("Exact location match (+25)");
  } else {
    reasons.push("Different campus locations (+0)");
  }
  const lostTime = new Date(lost.datetime).getTime();
  const foundTime = new Date(found.datetime).getTime();
  const diffHours = Math.abs(foundTime - lostTime) / (1e3 * 60 * 60);
  if (diffHours <= 6) {
    score += 25;
    reasons.push("Discovery within 6 hours (+25)");
  } else if (diffHours <= 24) {
    score += 20;
    reasons.push("Discovery within 24 hours (+20)");
  } else if (diffHours <= 72) {
    score += 15;
    reasons.push("Discovery within 3 days (+15)");
  } else if (diffHours <= 168) {
    score += 10;
    reasons.push("Discovery within 7 days (+10)");
  } else {
    score += 2;
    reasons.push("Discovery beyond 7 days (+2)");
  }
  const tokenize = (text) => (text || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((w) => w.length > 2);
  const lostTokens = /* @__PURE__ */ new Set([...tokenize(lost.itemTitle), ...tokenize(lost.description)]);
  const foundTokens = /* @__PURE__ */ new Set([...tokenize(found.itemTitle), ...tokenize(found.description)]);
  let commonTokens = 0;
  for (const token of lostTokens) {
    if (foundTokens.has(token)) {
      commonTokens++;
    }
  }
  const keywordScore = Math.min(15, commonTokens * 3);
  score += keywordScore;
  if (keywordScore > 0) {
    reasons.push(`Title/description keywords overlap (+${keywordScore})`);
  }
  return {
    matchScore: Math.min(100, Math.round(score * 100) / 100),
    matchReason: reasons.join(" \xB7 "),
    isMatch: score >= 50
  };
}

// src/backend/utils/crypto.ts
import crypto from "crypto";
var ALGORITHM = "aes-256-gcm";
var DEFAULT_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
function getKey() {
  const envKey = process.env.ENCRYPTION_KEY || DEFAULT_KEY;
  return Buffer.from(envKey.slice(0, 64), "hex");
}
function encryptAnswer(plaintext) {
  if (!plaintext) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${authTag}:${encrypted}`;
}
function decryptAnswer(encryptedData) {
  if (!encryptedData) return "";
  try {
    const parts = encryptedData.split(":");
    if (parts.length !== 3) {
      return encryptedData;
    }
    const [ivHex, authTagHex, cipherHex] = parts;
    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(cipherHex, "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  } catch (err) {
    return encryptedData;
  }
}

// src/backend/routes/reportsRoutes.ts
function parsePositiveInt(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}
function isValidDateString(val) {
  if (typeof val !== "string" || !val.trim()) return false;
  return !Number.isNaN(Date.parse(val));
}
async function upsertMatchSuggestion(pool, lostReportId, foundItemId, matchScore, matchReason) {
  const existing = await pool.query(
    "SELECT match_id FROM match_suggestions WHERE lost_report_id = ? AND found_item_id = ?",
    [lostReportId, foundItemId]
  );
  if (existing.length > 0) {
    await pool.execute(
      "UPDATE match_suggestions SET match_score = ?, match_reason = ? WHERE match_id = ?",
      [matchScore, matchReason, existing[0].match_id]
    );
  } else {
    await pool.execute(
      `INSERT INTO match_suggestions (lost_report_id, found_item_id, match_score, match_reason, status)
       VALUES (?, ?, ?, ?, 'SUGGESTED')`,
      [lostReportId, foundItemId, matchScore, matchReason]
    );
  }
}
function createReportsRouter(pool) {
  const router = Router2();
  router.get("/categories", async (_req, res) => {
    try {
      const rows = await pool.query("SELECT category_id, category_name, description FROM categories ORDER BY category_name ASC");
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/locations", async (_req, res) => {
    try {
      const rows = await pool.query("SELECT location_id, building_name, area_name, floor_number, landmark FROM campus_locations ORDER BY building_name ASC, area_name ASC");
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/lost-reports", async (req, res) => {
    try {
      const { search, categoryId, locationId, status, page = "1", limit = "12" } = req.query;
      const safePage = Math.max(1, parseInt(String(page), 10) || 1);
      const safeLimit = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 12));
      let sql = `
        SELECT
          lr.lost_report_id,
          lr.item_title,
          lr.public_description,
          lr.lost_datetime,
          lr.status,
          lr.created_at,
          c.category_id,
          c.category_name,
          loc.location_id,
          loc.building_name,
          loc.area_name,
          loc.landmark,
          u.user_id,
          u.full_name AS reporter_name,
          (SELECT image_url FROM report_images WHERE lost_report_id = lr.lost_report_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS primary_image_url
        FROM lost_reports lr
        INNER JOIN categories c ON lr.category_id = c.category_id
        INNER JOIN campus_locations loc ON lr.location_id = loc.location_id
        INNER JOIN users u ON lr.user_id = u.user_id
        WHERE 1=1
      `;
      const params = [];
      if (typeof search === "string" && search.trim()) {
        sql += ` AND (lr.item_title LIKE ? OR lr.public_description LIKE ?)`;
        params.push(`%${search.trim()}%`, `%${search.trim()}%`);
      }
      if (categoryId && parsePositiveInt(categoryId)) {
        sql += ` AND lr.category_id = ?`;
        params.push(parsePositiveInt(categoryId));
      }
      if (locationId && parsePositiveInt(locationId)) {
        sql += ` AND lr.location_id = ?`;
        params.push(parsePositiveInt(locationId));
      }
      if (typeof status === "string" && ["OPEN", "MATCHED", "RESOLVED", "CANCELLED"].includes(status)) {
        sql += ` AND lr.status = ?`;
        params.push(status);
      }
      sql += ` ORDER BY lr.lost_datetime DESC`;
      const offset = (safePage - 1) * safeLimit;
      sql += ` LIMIT ? OFFSET ?`;
      params.push(safeLimit, offset);
      const rows = await pool.query(sql, params);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/users/me/lost-reports", authMiddleware, async (req, res) => {
    try {
      const sql = `
        SELECT
          lr.*,
          c.category_name,
          loc.building_name,
          loc.area_name,
          (SELECT image_url FROM report_images WHERE lost_report_id = lr.lost_report_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS primary_image_url,
          (SELECT COUNT(*) FROM match_suggestions WHERE lost_report_id = lr.lost_report_id) AS match_count
        FROM lost_reports lr
        INNER JOIN categories c ON lr.category_id = c.category_id
        INNER JOIN campus_locations loc ON lr.location_id = loc.location_id
        WHERE lr.user_id = ?
        ORDER BY lr.created_at DESC
      `;
      const rows = await pool.query(sql, [req.user.userId]);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/lost-reports/:id", async (req, res) => {
    try {
      const reportId = parsePositiveInt(req.params.id);
      if (!reportId) {
        res.status(400).json({ success: false, error: "Invalid lost report ID." });
        return;
      }
      const rows = await pool.query(
        `SELECT
          lr.*,
          c.category_name,
          loc.building_name,
          loc.area_name,
          loc.landmark,
          u.full_name AS reporter_name,
          u.campus_email AS reporter_email
         FROM lost_reports lr
         INNER JOIN categories c ON lr.category_id = c.category_id
         INNER JOIN campus_locations loc ON lr.location_id = loc.location_id
         INNER JOIN users u ON lr.user_id = u.user_id
         WHERE lr.lost_report_id = ?`,
        [reportId]
      );
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: "Lost report not found." });
        return;
      }
      const report = rows[0];
      const isOwner = req.user && req.user.userId === report.user_id;
      const isStaffOrAdmin = req.user && (req.user.role === "ADMIN" || req.user.role === "STAFF");
      if (!isOwner && !isStaffOrAdmin) {
        delete report.private_identifying_details;
      }
      const images = await pool.query("SELECT image_id, image_url, is_primary FROM report_images WHERE lost_report_id = ?", [reportId]);
      report.images = images;
      res.json({ success: true, data: report });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.post("/lost-reports", authMiddleware, async (req, res) => {
    try {
      const { categoryId, locationId, itemTitle, publicDescription, privateIdentifyingDetails, lostDatetime, imageUrl } = req.body;
      const parsedCategoryId = parsePositiveInt(categoryId);
      const parsedLocationId = parsePositiveInt(locationId);
      if (!parsedCategoryId || !parsedLocationId || typeof itemTitle !== "string" || !itemTitle.trim() || typeof publicDescription !== "string" || !publicDescription.trim() || !isValidDateString(lostDatetime)) {
        res.status(400).json({
          success: false,
          error: "Valid category, campus location, title, description, and lost date/time are required."
        });
        return;
      }
      const [catRows, locRows] = await Promise.all([
        pool.query("SELECT category_id FROM categories WHERE category_id = ?", [parsedCategoryId]),
        pool.query("SELECT location_id FROM campus_locations WHERE location_id = ?", [parsedLocationId])
      ]);
      if (catRows.length === 0 || locRows.length === 0) {
        res.status(400).json({ success: false, error: "Selected category or campus location does not exist." });
        return;
      }
      const result = await pool.execute(
        `INSERT INTO lost_reports (user_id, category_id, location_id, item_title, public_description, private_identifying_details, lost_datetime, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
        [
          req.user.userId,
          parsedCategoryId,
          parsedLocationId,
          itemTitle.trim(),
          publicDescription.trim(),
          typeof privateIdentifyingDetails === "string" && privateIdentifyingDetails.trim() ? privateIdentifyingDetails.trim() : null,
          lostDatetime
        ]
      );
      const lostReportId = result.insertId;
      if (typeof imageUrl === "string" && imageUrl.trim()) {
        await pool.execute(
          `INSERT INTO report_images (lost_report_id, image_url, is_primary) VALUES (?, ?, 1)`,
          [lostReportId, imageUrl.trim()]
        );
      }
      try {
        const foundCandidates = await pool.query(
          `SELECT found_item_id, category_id, found_location_id, item_title, public_description, found_datetime
           FROM found_items WHERE status IN ('AVAILABLE', 'PENDING_REVIEW') AND category_id = ?`,
          [parsedCategoryId]
        );
        for (const found of foundCandidates) {
          const match = calculateMatchScore(
            { categoryId: parsedCategoryId, locationId: parsedLocationId, itemTitle, description: publicDescription, datetime: lostDatetime },
            { categoryId: found.category_id, locationId: found.found_location_id, itemTitle: found.item_title, description: found.public_description, datetime: found.found_datetime }
          );
          if (match.isMatch) {
            await upsertMatchSuggestion(
              pool,
              lostReportId,
              found.found_item_id,
              match.matchScore,
              match.matchReason
            );
          }
        }
      } catch (matchErr) {
        console.warn("Auto match generation error:", matchErr);
      }
      res.status(201).json({ success: true, message: "Lost report submitted successfully.", lostReportId });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.patch("/lost-reports/:id/cancel", authMiddleware, async (req, res) => {
    try {
      const reportId = parsePositiveInt(req.params.id);
      if (!reportId) {
        res.status(400).json({ success: false, error: "Invalid lost report ID." });
        return;
      }
      const rows = await pool.query("SELECT user_id, status FROM lost_reports WHERE lost_report_id = ?", [reportId]);
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: "Report not found" });
        return;
      }
      if (rows[0].user_id !== req.user.userId && req.user.role !== "ADMIN") {
        res.status(403).json({ success: false, error: "Unauthorized to cancel this report" });
        return;
      }
      await pool.execute("UPDATE lost_reports SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP WHERE lost_report_id = ?", [reportId]);
      res.json({ success: true, message: "Report cancelled successfully." });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/found-items", async (req, res) => {
    try {
      const { search, categoryId, locationId, status, page = "1", limit = "24" } = req.query;
      const safePage = Math.max(1, parseInt(String(page), 10) || 1);
      const safeLimit = Math.min(100, Math.max(1, parseInt(String(limit), 10) || 24));
      let sql = `
        SELECT
          fi.found_item_id,
          fi.item_title,
          fi.public_description,
          fi.found_datetime,
          fi.status,
          fi.created_at,
          c.category_id,
          c.category_name,
          loc.location_id AS found_location_id,
          loc.building_name,
          loc.area_name,
          loc.landmark,
          (SELECT image_url FROM report_images WHERE found_item_id = fi.found_item_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS primary_image_url
        FROM found_items fi
        INNER JOIN categories c ON fi.category_id = c.category_id
        INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
        WHERE 1=1
      `;
      const params = [];
      if (typeof status === "string" && ["PENDING_REVIEW", "AVAILABLE", "RESERVED", "RETURNED", "ARCHIVED"].includes(status)) {
        sql += ` AND fi.status = ?`;
        params.push(status);
      } else {
        sql += ` AND fi.status IN ('AVAILABLE', 'RESERVED', 'RETURNED')`;
      }
      if (typeof search === "string" && search.trim()) {
        sql += ` AND (fi.item_title LIKE ? OR fi.public_description LIKE ?)`;
        params.push(`%${search.trim()}%`, `%${search.trim()}%`);
      }
      if (categoryId && parsePositiveInt(categoryId)) {
        sql += ` AND fi.category_id = ?`;
        params.push(parsePositiveInt(categoryId));
      }
      if (locationId && parsePositiveInt(locationId)) {
        sql += ` AND fi.found_location_id = ?`;
        params.push(parsePositiveInt(locationId));
      }
      sql += ` ORDER BY fi.found_datetime DESC`;
      const offset = (safePage - 1) * safeLimit;
      sql += ` LIMIT ? OFFSET ?`;
      params.push(safeLimit, offset);
      const rows = await pool.query(sql, params);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/found-items/:id", async (req, res) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: "Invalid found item ID." });
        return;
      }
      const rows = await pool.query(
        `SELECT
          fi.*,
          c.category_name,
          loc.building_name AS found_building_name,
          loc.area_name AS found_area_name,
          loc.landmark AS found_landmark,
          sloc.building_name AS storage_building_name,
          sloc.area_name AS storage_area_name,
          u.full_name AS finder_name,
          cust.full_name AS custodian_name
         FROM found_items fi
         INNER JOIN categories c ON fi.category_id = c.category_id
         INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
         LEFT JOIN campus_locations sloc ON fi.storage_location_id = sloc.location_id
         INNER JOIN users u ON fi.finder_user_id = u.user_id
         LEFT JOIN users cust ON fi.current_custodian_id = cust.user_id
         WHERE fi.found_item_id = ?`,
        [foundItemId]
      );
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      const item = rows[0];
      const images = await pool.query("SELECT image_id, image_url, is_primary FROM report_images WHERE found_item_id = ?", [foundItemId]);
      item.images = images;
      const questions = await pool.query(
        "SELECT question_id, question_text FROM verification_questions WHERE found_item_id = ? AND is_active = 1",
        [foundItemId]
      );
      item.questions = questions;
      res.json({ success: true, data: item });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.post("/found-items", authMiddleware, async (req, res) => {
    try {
      const { categoryId, foundLocationId, storageLocationId, itemTitle, publicDescription, foundDatetime, imageUrl, verificationQuestions } = req.body;
      const parsedCategoryId = parsePositiveInt(categoryId);
      const parsedFoundLocId = parsePositiveInt(foundLocationId);
      const parsedStorageLocId = storageLocationId ? parsePositiveInt(storageLocationId) : parsedFoundLocId;
      if (!parsedCategoryId || !parsedFoundLocId || !parsedStorageLocId || typeof itemTitle !== "string" || !itemTitle.trim() || typeof publicDescription !== "string" || !publicDescription.trim() || !isValidDateString(foundDatetime)) {
        res.status(400).json({
          success: false,
          error: "Valid category, found location, title, description, and date/time are required."
        });
        return;
      }
      const [catRows, foundLocRows, storageLocRows] = await Promise.all([
        pool.query("SELECT category_id FROM categories WHERE category_id = ?", [parsedCategoryId]),
        pool.query("SELECT location_id FROM campus_locations WHERE location_id = ?", [parsedFoundLocId]),
        pool.query("SELECT location_id FROM campus_locations WHERE location_id = ?", [parsedStorageLocId])
      ]);
      if (catRows.length === 0 || foundLocRows.length === 0 || storageLocRows.length === 0) {
        res.status(400).json({ success: false, error: "Selected category or campus location does not exist." });
        return;
      }
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const initialStatus = "AVAILABLE";
        const custodianId = req.user.role === "STAFF" || req.user.role === "ADMIN" ? req.user.userId : null;
        const result = await conn.execute(
          `INSERT INTO found_items (finder_user_id, category_id, found_location_id, storage_location_id, current_custodian_id, item_title, public_description, found_datetime, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.userId,
            parsedCategoryId,
            parsedFoundLocId,
            parsedStorageLocId,
            custodianId,
            itemTitle.trim(),
            publicDescription.trim(),
            foundDatetime,
            initialStatus
          ]
        );
        const foundItemId = result.insertId;
        if (typeof imageUrl === "string" && imageUrl.trim()) {
          await conn.execute(
            `INSERT INTO report_images (found_item_id, image_url, is_primary) VALUES (?, ?, 1)`,
            [foundItemId, imageUrl.trim()]
          );
        }
        await conn.execute(
          `INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
           VALUES (?, NULL, ?, ?, 'REPORTED', 'Found item reported and registered into campus custody.', ?)`,
          [foundItemId, custodianId || req.user.userId, parsedStorageLocId, req.user.userId]
        );
        if (Array.isArray(verificationQuestions) && verificationQuestions.length > 0) {
          for (const q of verificationQuestions) {
            if (typeof q?.questionText === "string" && q.questionText.trim() && typeof q?.expectedAnswer === "string" && q.expectedAnswer.trim()) {
              const encryptedExpected = encryptAnswer(q.expectedAnswer.trim());
              await conn.execute(
                `INSERT INTO verification_questions (found_item_id, question_text, expected_answer, created_by, is_active)
                 VALUES (?, ?, ?, ?, 1)`,
                [foundItemId, q.questionText.trim(), encryptedExpected, req.user.userId]
              );
            }
          }
        }
        await conn.commit();
        try {
          const lostCandidates = await pool.query(
            `SELECT lost_report_id, category_id, location_id, item_title, public_description, lost_datetime
             FROM lost_reports WHERE status = 'OPEN' AND category_id = ?`,
            [parsedCategoryId]
          );
          for (const lost of lostCandidates) {
            const match = calculateMatchScore(
              { categoryId: lost.category_id, locationId: lost.location_id, itemTitle: lost.item_title, description: lost.public_description, datetime: lost.lost_datetime },
              { categoryId: parsedCategoryId, locationId: parsedFoundLocId, itemTitle, description: publicDescription, datetime: foundDatetime }
            );
            if (match.isMatch) {
              await upsertMatchSuggestion(
                pool,
                lost.lost_report_id,
                foundItemId,
                match.matchScore,
                match.matchReason
              );
            }
          }
        } catch (matchErr) {
          console.warn("Match generation error:", matchErr);
        }
        res.status(201).json({ success: true, message: "Found item recorded successfully.", foundItemId });
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/users/me/found-items", authMiddleware, async (req, res) => {
    try {
      const sql = `
        SELECT
          fi.*,
          c.category_name,
          loc.building_name,
          loc.area_name,
          (SELECT image_url FROM report_images WHERE found_item_id = fi.found_item_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS primary_image_url,
          (SELECT COUNT(*) FROM claims WHERE found_item_id = fi.found_item_id) AS claim_count
        FROM found_items fi
        INNER JOIN categories c ON fi.category_id = c.category_id
        INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
        WHERE fi.finder_user_id = ?
        ORDER BY fi.created_at DESC
      `;
      const rows = await pool.query(sql, [req.user.userId]);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.patch("/found-items/:id/status", authMiddleware, requireRole("ADMIN", "STAFF"), async (req, res) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: "Invalid found item ID." });
        return;
      }
      const { status } = req.body;
      if (!["AVAILABLE", "ARCHIVED", "PENDING_REVIEW"].includes(status)) {
        res.status(400).json({ success: false, error: "Status must be AVAILABLE, PENDING_REVIEW, or ARCHIVED." });
        return;
      }
      const result = await pool.execute(
        "UPDATE found_items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE found_item_id = ?",
        [status, foundItemId]
      );
      if (result.affectedRows === 0) {
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      res.json({ success: true, message: `Found item #${foundItemId} status updated to ${status}.` });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.post("/found-items/:id/questions", authMiddleware, requireRole("ADMIN", "STAFF"), async (req, res) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: "Invalid found item ID." });
        return;
      }
      const { questionText, expectedAnswer } = req.body;
      if (typeof questionText !== "string" || !questionText.trim() || typeof expectedAnswer !== "string" || !expectedAnswer.trim()) {
        res.status(400).json({ success: false, error: "Question text and expected answer are required." });
        return;
      }
      const itemRows = await pool.query("SELECT found_item_id FROM found_items WHERE found_item_id = ?", [foundItemId]);
      if (itemRows.length === 0) {
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      const encrypted = encryptAnswer(expectedAnswer.trim());
      const result = await pool.execute(
        `INSERT INTO verification_questions (found_item_id, question_text, expected_answer, created_by, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [foundItemId, questionText.trim(), encrypted, req.user.userId]
      );
      res.status(201).json({ success: true, questionId: result.insertId, message: "Verification question added." });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.patch("/matches/:id/status", authMiddleware, async (req, res) => {
    try {
      const matchId = parsePositiveInt(req.params.id);
      if (!matchId) {
        res.status(400).json({ success: false, error: "Invalid match ID." });
        return;
      }
      const { status } = req.body;
      if (!["ACCEPTED", "DISMISSED"].includes(status)) {
        res.status(400).json({ success: false, error: "Status must be ACCEPTED or DISMISSED." });
        return;
      }
      const rows = await pool.query(
        `SELECT ms.match_id, lr.user_id
         FROM match_suggestions ms
         INNER JOIN lost_reports lr ON ms.lost_report_id = lr.lost_report_id
         WHERE ms.match_id = ?`,
        [matchId]
      );
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: "Match suggestion not found." });
        return;
      }
      if (rows[0].user_id !== req.user.userId && req.user.role !== "ADMIN") {
        res.status(403).json({ success: false, error: "Unauthorized to update this match." });
        return;
      }
      await pool.execute("UPDATE match_suggestions SET status = ? WHERE match_id = ?", [status, matchId]);
      res.json({ success: true, message: `Match marked as ${status}.` });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  return router;
}

// src/backend/routes/claimsRoutes.ts
import { Router as Router3 } from "express";
function parsePositiveInt2(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}
function createClaimsRouter(pool) {
  const router = Router3();
  router.post("/claims", authMiddleware, async (req, res) => {
    try {
      const { foundItemId, linkedLostReportId, claimDescription, responses } = req.body;
      const parsedItemId = parsePositiveInt2(foundItemId);
      const parsedLinkedLostId = linkedLostReportId !== void 0 && linkedLostReportId !== null && linkedLostReportId !== "" ? parsePositiveInt2(linkedLostReportId) : null;
      if (!parsedItemId || typeof claimDescription !== "string" || !claimDescription.trim()) {
        res.status(400).json({ success: false, error: "Valid found item ID and claim description are required." });
        return;
      }
      if (linkedLostReportId !== void 0 && linkedLostReportId !== null && linkedLostReportId !== "" && !parsedLinkedLostId) {
        res.status(400).json({ success: false, error: "Invalid linked lost report ID." });
        return;
      }
      const itemRows = await pool.query("SELECT found_item_id, status FROM found_items WHERE found_item_id = ?", [parsedItemId]);
      if (itemRows.length === 0) {
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      if (itemRows[0].status === "RETURNED" || itemRows[0].status === "ARCHIVED") {
        res.status(400).json({ success: false, error: "This item has already been returned or archived and cannot receive new claims." });
        return;
      }
      if (parsedLinkedLostId) {
        const lostRows = await pool.query(
          "SELECT lost_report_id, user_id FROM lost_reports WHERE lost_report_id = ?",
          [parsedLinkedLostId]
        );
        if (lostRows.length === 0) {
          res.status(400).json({ success: false, error: "Linked lost report does not exist." });
          return;
        }
        if (lostRows[0].user_id !== req.user.userId && req.user.role !== "ADMIN") {
          res.status(403).json({ success: false, error: "You can only link your own lost report." });
          return;
        }
      }
      const existing = await pool.query(
        "SELECT claim_id FROM claims WHERE found_item_id = ? AND claimant_user_id = ?",
        [parsedItemId, req.user.userId]
      );
      if (existing.length > 0) {
        res.status(409).json({ success: false, error: "You have already submitted a claim for this item." });
        return;
      }
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const claimResult = await conn.execute(
          `INSERT INTO claims (found_item_id, claimant_user_id, linked_lost_report_id, claim_description, status)
           VALUES (?, ?, ?, ?, 'PENDING')`,
          [
            parsedItemId,
            req.user.userId,
            parsedLinkedLostId,
            claimDescription.trim()
          ]
        );
        const claimId = claimResult.insertId;
        if (Array.isArray(responses) && responses.length > 0) {
          for (const resp of responses) {
            const qId = parsePositiveInt2(resp?.questionId);
            if (qId && typeof resp?.responseText === "string" && resp.responseText.trim()) {
              await conn.execute(
                `INSERT INTO claim_responses (claim_id, question_id, response_text, verification_status)
                 VALUES (?, ?, ?, 'PENDING')`,
                [claimId, qId, resp.responseText.trim()]
              );
            }
          }
        }
        await conn.commit();
        res.status(201).json({ success: true, message: "Ownership claim submitted successfully.", claimId });
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/claims/my", authMiddleware, async (req, res) => {
    try {
      const sql = `
        SELECT
          c.claim_id,
          c.claim_description,
          c.status AS claim_status,
          c.created_at AS submitted_at,
          c.decision_notes,
          c.reviewed_at,
          fi.found_item_id,
          fi.item_title,
          fi.found_datetime,
          fi.status AS item_status,
          cat.category_name,
          loc.building_name,
          hr.handover_id,
          hr.handover_datetime,
          hr.receiver_confirmed
        FROM claims c
        INNER JOIN found_items fi ON c.found_item_id = fi.found_item_id
        INNER JOIN categories cat ON fi.category_id = cat.category_id
        INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
        LEFT JOIN handover_records hr ON hr.claim_id = c.claim_id
        WHERE c.claimant_user_id = ?
        ORDER BY c.created_at DESC
      `;
      const rows = await pool.query(sql, [req.user.userId]);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/admin/claims", authMiddleware, requireRole("ADMIN", "STAFF"), async (req, res) => {
    try {
      const { status, itemId } = req.query;
      let sql = `
        SELECT
          c.claim_id,
          c.found_item_id,
          c.claimant_user_id,
          c.linked_lost_report_id,
          c.claim_description,
          c.status AS claim_status,
          c.decision_notes,
          c.created_at,
          c.reviewed_at,
          u.full_name AS claimant_name,
          u.campus_email AS claimant_email,
          u.phone AS claimant_phone,
          u.registration_number,
          u.department,
          fi.item_title,
          fi.status AS item_status,
          cat.category_name,
          loc.building_name,
          rev.full_name AS reviewer_name,
          hr.handover_id,
          hr.handover_datetime,
          (SELECT COUNT(*) FROM claim_responses WHERE claim_id = c.claim_id) AS response_count,
          (SELECT COUNT(*) FROM claim_responses WHERE claim_id = c.claim_id AND verification_status = 'CORRECT') AS correct_response_count
        FROM claims c
        INNER JOIN users u ON c.claimant_user_id = u.user_id
        INNER JOIN found_items fi ON c.found_item_id = fi.found_item_id
        INNER JOIN categories cat ON fi.category_id = cat.category_id
        INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
        LEFT JOIN users rev ON c.reviewed_by = rev.user_id
        LEFT JOIN handover_records hr ON hr.claim_id = c.claim_id
        WHERE 1=1
      `;
      const params = [];
      if (status) {
        sql += ` AND c.status = ?`;
        params.push(status);
      }
      if (itemId && parsePositiveInt2(itemId)) {
        sql += ` AND c.found_item_id = ?`;
        params.push(parsePositiveInt2(itemId));
      }
      sql += ` ORDER BY c.created_at DESC`;
      const rows = await pool.query(sql, params);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/admin/claims/:id/verification", authMiddleware, requireRole("ADMIN", "STAFF"), async (req, res) => {
    try {
      const claimId = parsePositiveInt2(req.params.id);
      if (!claimId) {
        res.status(400).json({ success: false, error: "Invalid claim ID." });
        return;
      }
      const rows = await pool.query(
        `SELECT
          cr.response_id,
          cr.claim_id,
          cr.question_id,
          cr.response_text,
          cr.verification_status,
          cr.verified_at,
          vq.question_text,
          vq.expected_answer,
          v.full_name AS verifier_name
         FROM claim_responses cr
         INNER JOIN verification_questions vq ON cr.question_id = vq.question_id
         LEFT JOIN users v ON cr.verified_by = v.user_id
         WHERE cr.claim_id = ?`,
        [claimId]
      );
      const decryptedRows = rows.map((row) => ({
        ...row,
        expected_answer: decryptAnswer(row.expected_answer)
      }));
      res.json({ success: true, data: decryptedRows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.patch("/claims/:id/withdraw", authMiddleware, async (req, res) => {
    try {
      const claimId = parsePositiveInt2(req.params.id);
      if (!claimId) {
        res.status(400).json({ success: false, error: "Invalid claim ID." });
        return;
      }
      const rows = await pool.query("SELECT claim_id, claimant_user_id, status FROM claims WHERE claim_id = ?", [claimId]);
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: "Claim not found." });
        return;
      }
      const claim = rows[0];
      if (claim.claimant_user_id !== req.user.userId && req.user.role !== "ADMIN") {
        res.status(403).json({ success: false, error: "Unauthorized to withdraw this claim." });
        return;
      }
      if (!["PENDING", "UNDER_REVIEW"].includes(claim.status)) {
        res.status(400).json({ success: false, error: `Cannot withdraw a claim in '${claim.status}' status.` });
        return;
      }
      await pool.execute("UPDATE claims SET status = 'WITHDRAWN' WHERE claim_id = ?", [claimId]);
      res.json({ success: true, message: "Claim withdrawn successfully." });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.patch("/admin/responses/:id", authMiddleware, requireRole("ADMIN", "STAFF"), async (req, res) => {
    try {
      const responseId = parsePositiveInt2(req.params.id);
      const { status } = req.body;
      if (!responseId) {
        res.status(400).json({ success: false, error: "Invalid response ID." });
        return;
      }
      if (!["CORRECT", "INCORRECT"].includes(status)) {
        res.status(400).json({ success: false, error: "Status must be CORRECT or INCORRECT" });
        return;
      }
      const result = await pool.execute(
        `UPDATE claim_responses SET verification_status = ?, verified_by = ?, verified_at = CURRENT_TIMESTAMP WHERE response_id = ?`,
        [status, req.user.userId, responseId]
      );
      if (result.affectedRows === 0) {
        res.status(404).json({ success: false, error: "Claim response not found." });
        return;
      }
      res.json({ success: true, message: "Response verified successfully." });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.patch("/admin/claims/:id/review", authMiddleware, requireRole("ADMIN"), async (req, res) => {
    const claimId = parsePositiveInt2(req.params.id);
    const { action, decisionNotes } = req.body;
    if (!claimId) {
      res.status(400).json({ success: false, error: "Invalid claim ID." });
      return;
    }
    if (!["APPROVE", "REJECT", "UNDER_REVIEW"].includes(action)) {
      res.status(400).json({ success: false, error: "Action must be APPROVE, REJECT, or UNDER_REVIEW" });
      return;
    }
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const claimRows = await conn.query("SELECT * FROM claims WHERE claim_id = ? FOR UPDATE", [claimId]);
      if (claimRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: "Claim not found." });
        return;
      }
      const claim = claimRows[0];
      if (!["PENDING", "UNDER_REVIEW"].includes(claim.status)) {
        await conn.rollback();
        res.status(409).json({
          success: false,
          error: `Cannot ${action.toLowerCase()} claim #${claimId}: current status is '${claim.status}'. Only PENDING or UNDER_REVIEW claims can be reviewed.`
        });
        return;
      }
      if (action === "APPROVE") {
        const itemRows = await conn.query(
          "SELECT found_item_id, status FROM found_items WHERE found_item_id = ? FOR UPDATE",
          [claim.found_item_id]
        );
        if (itemRows.length === 0) {
          await conn.rollback();
          res.status(404).json({ success: false, error: "Linked found item not found." });
          return;
        }
        const foundItem = itemRows[0];
        if (foundItem.status !== "AVAILABLE") {
          await conn.rollback();
          res.status(409).json({
            success: false,
            error: `Cannot approve claim: item is in status '${foundItem.status}'. Only AVAILABLE items can be approved.`
          });
          return;
        }
        const approvedClaims = await conn.query(
          "SELECT claim_id FROM claims WHERE found_item_id = ? AND status = 'APPROVED' AND claim_id != ?",
          [claim.found_item_id, claimId]
        );
        if (approvedClaims.length > 0) {
          await conn.rollback();
          res.status(409).json({ success: false, error: "Another claim for this item has already been approved." });
          return;
        }
        await conn.execute(
          `UPDATE claims SET status = 'APPROVED', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, decision_notes = ? WHERE claim_id = ?`,
          [req.user.userId, typeof decisionNotes === "string" && decisionNotes.trim() || "Claim approved by campus administrator.", claimId]
        );
        await conn.execute(
          `UPDATE found_items SET status = 'RESERVED', updated_at = CURRENT_TIMESTAMP WHERE found_item_id = ?`,
          [claim.found_item_id]
        );
        await conn.commit();
        res.json({ success: true, message: "Claim approved successfully. Item is now RESERVED for handover." });
      } else if (action === "REJECT") {
        await conn.execute(
          `UPDATE claims SET status = 'REJECTED', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, decision_notes = ? WHERE claim_id = ?`,
          [req.user.userId, typeof decisionNotes === "string" && decisionNotes.trim() || "Claim rejected due to insufficient or inaccurate ownership evidence.", claimId]
        );
        await conn.commit();
        res.json({ success: true, message: "Claim rejected." });
      } else {
        await conn.execute(
          `UPDATE claims SET status = 'UNDER_REVIEW', reviewed_by = ?, decision_notes = ? WHERE claim_id = ?`,
          [req.user.userId, typeof decisionNotes === "string" && decisionNotes.trim() || "Claim placed under physical verification review.", claimId]
        );
        await conn.commit();
        res.json({ success: true, message: "Claim placed under review." });
      }
    } catch (err) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });
  router.post("/admin/claims/:id/handover", authMiddleware, requireRole("ADMIN", "STAFF"), async (req, res) => {
    const claimId = parsePositiveInt2(req.params.id);
    const { handoverLocationId, notes } = req.body;
    const parsedLocationId = parsePositiveInt2(handoverLocationId);
    if (!claimId) {
      res.status(400).json({ success: false, error: "Invalid claim ID." });
      return;
    }
    if (!parsedLocationId) {
      res.status(400).json({ success: false, error: "Valid handover location ID is required." });
      return;
    }
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const claimRows = await conn.query(
        "SELECT claim_id, found_item_id, claimant_user_id, linked_lost_report_id, status FROM claims WHERE claim_id = ? FOR UPDATE",
        [claimId]
      );
      if (claimRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: "Claim not found." });
        return;
      }
      const claim = claimRows[0];
      if (claim.status !== "APPROVED") {
        await conn.rollback();
        res.status(400).json({ success: false, error: `Handover requires an APPROVED claim. Current status: ${claim.status}` });
        return;
      }
      const existingHandover = await conn.query(
        "SELECT handover_id FROM handover_records WHERE claim_id = ?",
        [claimId]
      );
      if (existingHandover.length > 0) {
        await conn.rollback();
        res.status(409).json({ success: false, error: "Handover has already been executed for this claim." });
        return;
      }
      const locRows = await conn.query("SELECT location_id FROM campus_locations WHERE location_id = ?", [parsedLocationId]);
      if (locRows.length === 0) {
        await conn.rollback();
        res.status(400).json({ success: false, error: "Invalid handover campus location ID." });
        return;
      }
      const itemRows = await conn.query(
        "SELECT found_item_id, status, storage_location_id, current_custodian_id FROM found_items WHERE found_item_id = ? FOR UPDATE",
        [claim.found_item_id]
      );
      if (itemRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      const foundItem = itemRows[0];
      if (foundItem.status !== "RESERVED") {
        await conn.rollback();
        res.status(400).json({ success: false, error: `Found item must be RESERVED for handover. Current status: ${foundItem.status}` });
        return;
      }
      await conn.execute(
        `INSERT INTO handover_records (claim_id, handed_over_by, received_by, handover_location_id, handover_datetime, receiver_confirmed, notes)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, 1, ?)`,
        [
          claimId,
          req.user.userId,
          claim.claimant_user_id,
          parsedLocationId,
          typeof notes === "string" && notes.trim() || "Verified student physical handover completed."
        ]
      );
      await conn.execute(
        `INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
         VALUES (?, ?, ?, ?, 'HANDED_OVER', ?, ?)`,
        [
          foundItem.found_item_id,
          foundItem.current_custodian_id || req.user.userId,
          claim.claimant_user_id,
          parsedLocationId,
          typeof notes === "string" && notes.trim() || "Item officially handed over to verified owner.",
          req.user.userId
        ]
      );
      await conn.execute(
        `UPDATE found_items SET status = 'RETURNED', current_custodian_id = NULL, storage_location_id = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE found_item_id = ?`,
        [foundItem.found_item_id]
      );
      if (claim.linked_lost_report_id) {
        await conn.execute(
          `UPDATE lost_reports SET status = 'RESOLVED', updated_at = CURRENT_TIMESTAMP WHERE lost_report_id = ?`,
          [claim.linked_lost_report_id]
        );
      }
      await conn.commit();
      res.json({ success: true, message: "Item handover executed and permanently recorded in database." });
    } catch (err) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });
  return router;
}

// src/backend/routes/custodyRoutes.ts
import { Router as Router4 } from "express";
function parsePositiveInt3(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}
function createCustodyRouter(pool) {
  const router = Router4();
  router.get("/found-items/:id/custody", authMiddleware, requireRole("STAFF", "ADMIN"), async (req, res) => {
    try {
      const foundItemId = parsePositiveInt3(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: "Invalid found item ID." });
        return;
      }
      const itemExists = await pool.query("SELECT found_item_id FROM found_items WHERE found_item_id = ?", [foundItemId]);
      if (itemExists.length === 0) {
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      const rows = await pool.query(
        `SELECT
          cr.custody_id,
          cr.found_item_id,
          cr.action,
          cr.notes,
          cr.created_at,
          fu.full_name AS from_user_name,
          tu.full_name AS to_user_name,
          loc.building_name,
          loc.area_name,
          rec.full_name AS recorded_by_name
         FROM custody_records cr
         LEFT JOIN users fu ON cr.from_user_id = fu.user_id
         LEFT JOIN users tu ON cr.to_user_id = tu.user_id
         LEFT JOIN campus_locations loc ON cr.location_id = loc.location_id
         INNER JOIN users rec ON cr.recorded_by = rec.user_id
         WHERE cr.found_item_id = ?
         ORDER BY cr.created_at ASC`,
        [foundItemId]
      );
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.post("/found-items/:id/custody", authMiddleware, requireRole("STAFF", "ADMIN"), async (req, res) => {
    const foundItemId = parsePositiveInt3(req.params.id);
    const { toUserId, toLocationId, action, notes } = req.body;
    const parsedLocationId = parsePositiveInt3(toLocationId);
    const parsedToUserId = toUserId !== void 0 && toUserId !== null && toUserId !== "" ? parsePositiveInt3(toUserId) : null;
    if (!foundItemId) {
      res.status(400).json({ success: false, error: "Invalid found item ID." });
      return;
    }
    if (!parsedLocationId || !["DEPOSITED", "TRANSFERRED"].includes(action)) {
      res.status(400).json({
        success: false,
        error: "Valid destination location ID and custody action (DEPOSITED or TRANSFERRED) are required."
      });
      return;
    }
    if (toUserId !== void 0 && toUserId !== null && toUserId !== "" && !parsedToUserId) {
      res.status(400).json({ success: false, error: "Invalid target custodian user ID." });
      return;
    }
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const itemRows = await conn.query(
        "SELECT found_item_id, status, current_custodian_id, storage_location_id FROM found_items WHERE found_item_id = ? FOR UPDATE",
        [foundItemId]
      );
      if (itemRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: "Found item not found." });
        return;
      }
      const item = itemRows[0];
      if (item.status === "RETURNED" || item.status === "ARCHIVED") {
        await conn.rollback();
        res.status(409).json({
          success: false,
          error: `Cannot transfer physical custody: item is in '${item.status}' status.`
        });
        return;
      }
      const locRows = await conn.query("SELECT location_id FROM campus_locations WHERE location_id = ?", [parsedLocationId]);
      if (locRows.length === 0) {
        await conn.rollback();
        res.status(400).json({ success: false, error: "Destination campus location does not exist." });
        return;
      }
      const targetCustodian = parsedToUserId || req.user.userId;
      if (parsedToUserId) {
        const userRows = await conn.query("SELECT user_id, account_status FROM users WHERE user_id = ?", [parsedToUserId]);
        if (userRows.length === 0) {
          await conn.rollback();
          res.status(400).json({ success: false, error: "Target custodian user does not exist." });
          return;
        }
      }
      const previousCustodian = item.current_custodian_id;
      await conn.execute(
        `INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          foundItemId,
          previousCustodian,
          targetCustodian,
          parsedLocationId,
          action,
          typeof notes === "string" && notes.trim() || "Physical custody movement logged.",
          req.user.userId
        ]
      );
      await conn.execute(
        `UPDATE found_items SET current_custodian_id = ?, storage_location_id = ?, updated_at = CURRENT_TIMESTAMP
         WHERE found_item_id = ?`,
        [targetCustodian, parsedLocationId, foundItemId]
      );
      await conn.commit();
      res.json({ success: true, message: "Custody transfer completed and audit log appended." });
    } catch (err) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });
  router.get("/admin/custody", authMiddleware, requireRole("STAFF", "ADMIN"), async (_req, res) => {
    try {
      const rows = await pool.query(
        `SELECT
          cr.custody_id,
          cr.found_item_id,
          cr.action,
          cr.notes,
          cr.created_at,
          fi.item_title,
          fu.full_name AS from_user_name,
          tu.full_name AS to_user_name,
          loc.building_name,
          loc.area_name,
          rec.full_name AS recorded_by_name
         FROM custody_records cr
         INNER JOIN found_items fi ON cr.found_item_id = fi.found_item_id
         LEFT JOIN users fu ON cr.from_user_id = fu.user_id
         LEFT JOIN users tu ON cr.to_user_id = tu.user_id
         LEFT JOIN campus_locations loc ON cr.location_id = loc.location_id
         INNER JOIN users rec ON cr.recorded_by = rec.user_id
         ORDER BY cr.created_at DESC
         LIMIT 50`
      );
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  return router;
}

// src/backend/routes/dashboardRoutes.ts
import { Router as Router5 } from "express";
function parsePositiveInt4(val) {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}
function createDashboardRouter(pool) {
  const router = Router5();
  router.get("/stats/public", async (_req, res) => {
    try {
      const rows = await pool.query(`
        SELECT
          (SELECT COUNT(*) FROM lost_reports) AS total_lost_reports,
          (SELECT COUNT(*) FROM found_items) AS total_found_items,
          (SELECT COUNT(*) FROM handover_records) AS recovered_items,
          (SELECT COUNT(*) FROM found_items WHERE status = 'AVAILABLE') AS available_items
      `);
      const r = rows[0] || { total_lost_reports: 0, total_found_items: 0, recovered_items: 0, available_items: 0 };
      const totalFound = Number(r.total_found_items || 0);
      const recovered = Number(r.recovered_items || 0);
      const resolvedOrAvailable = recovered + Number(r.available_items || 0);
      const recoveryRate = totalFound > 0 ? Number((recovered / totalFound * 100).toFixed(1)) : 0;
      res.json({
        success: true,
        data: {
          totalLost: Number(r.total_lost_reports || 0),
          totalFound,
          recovered,
          available: Number(r.available_items || 0),
          recoveryRate,
          activePipeline: resolvedOrAvailable
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/admin/found-items", authMiddleware, requireRole("ADMIN", "STAFF"), async (_req, res) => {
    try {
      const rows = await pool.query(`
        SELECT
          fi.found_item_id,
          fi.item_title,
          fi.public_description,
          fi.found_datetime,
          fi.status,
          fi.storage_location_id,
          fi.current_custodian_id,
          c.category_name,
          loc.building_name AS found_building_name,
          sloc.building_name AS storage_building_name,
          sloc.area_name AS storage_area_name,
          finder.full_name AS finder_name,
          cust.full_name AS custodian_name,
          (SELECT COUNT(*) FROM claims WHERE found_item_id = fi.found_item_id) AS claim_count
        FROM found_items fi
        INNER JOIN categories c ON fi.category_id = c.category_id
        INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
        LEFT JOIN campus_locations sloc ON fi.storage_location_id = sloc.location_id
        INNER JOIN users finder ON fi.finder_user_id = finder.user_id
        LEFT JOIN users cust ON fi.current_custodian_id = cust.user_id
        ORDER BY fi.created_at DESC
      `);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/dashboard/admin", authMiddleware, requireRole("ADMIN", "STAFF"), async (_req, res) => {
    try {
      const [kpiRows] = await Promise.all([
        pool.query(`
          SELECT
            (SELECT COUNT(*) FROM users) AS total_users,
            (SELECT COUNT(*) FROM lost_reports) AS total_lost_reports,
            (SELECT COUNT(*) FROM found_items) AS total_found_items,
            (SELECT COUNT(*) FROM claims WHERE status = 'PENDING') AS pending_claims,
            (SELECT COUNT(*) FROM claims WHERE status = 'APPROVED') AS approved_claims,
            (SELECT COUNT(*) FROM claims WHERE status = 'REJECTED') AS rejected_claims,
            (SELECT COUNT(*) FROM handover_records) AS recovered_items,
            (SELECT COUNT(*) FROM found_items WHERE status = 'AVAILABLE') AS unclaimed_items
        `)
      ]);
      const kpis = kpiRows[0];
      const categoryBreakdown = await pool.query(`
        SELECT
          c.category_name,
          COUNT(DISTINCT lr.lost_report_id) AS lost_count,
          COUNT(DISTINCT fi.found_item_id) AS found_count
        FROM categories c
        LEFT JOIN lost_reports lr ON c.category_id = lr.category_id
        LEFT JOIN found_items fi ON c.category_id = fi.category_id
        GROUP BY c.category_id, c.category_name
        ORDER BY (COUNT(DISTINCT lr.lost_report_id) + COUNT(DISTINCT fi.found_item_id)) DESC
        LIMIT 8
      `);
      const locationBreakdown = await pool.query(`
        SELECT
          loc.building_name,
          COUNT(DISTINCT lr.lost_report_id) AS lost_count,
          COUNT(DISTINCT fi.found_item_id) AS found_count,
          COUNT(DISTINCT hr.handover_id) AS returned_count
        FROM campus_locations loc
        LEFT JOIN lost_reports lr ON loc.location_id = lr.location_id
        LEFT JOIN found_items fi ON loc.location_id = fi.found_location_id
        LEFT JOIN claims cl ON cl.found_item_id = fi.found_item_id
        LEFT JOIN handover_records hr ON hr.claim_id = cl.claim_id
        GROUP BY loc.location_id, loc.building_name
        ORDER BY (COUNT(DISTINCT lr.lost_report_id) + COUNT(DISTINCT fi.found_item_id)) DESC
      `);
      const claimsByStatus = await pool.query(`
        SELECT
          status,
          COUNT(*) AS count
        FROM claims
        GROUP BY status
      `);
      const monthlyTrends = await pool.query(`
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
        ORDER BY m.report_month ASC
      `);
      const recentActivity = await pool.query(`
        SELECT
          'HANDOVER' AS type,
          hr.handover_id AS id,
          u.full_name AS actor,
          fi.item_title AS item,
          hr.handover_datetime AS timestamp
        FROM handover_records hr
        INNER JOIN claims c ON hr.claim_id = c.claim_id
        INNER JOIN found_items fi ON c.found_item_id = fi.found_item_id
        INNER JOIN users u ON hr.handed_over_by = u.user_id
        UNION ALL
        SELECT
          'CLAIM' AS type,
          c.claim_id AS id,
          u.full_name AS actor,
          fi.item_title AS item,
          c.created_at AS timestamp
        FROM claims c
        INNER JOIN users u ON c.claimant_user_id = u.user_id
        INNER JOIN found_items fi ON c.found_item_id = fi.found_item_id
        UNION ALL
        SELECT
          'FOUND' AS type,
          fi.found_item_id AS id,
          u.full_name AS actor,
          fi.item_title AS item,
          fi.created_at AS timestamp
        FROM found_items fi
        INNER JOIN users u ON fi.finder_user_id = u.user_id
        ORDER BY timestamp DESC
        LIMIT 10
      `);
      res.json({
        success: true,
        data: {
          databaseEngine: pool.getEngineName(),
          kpis,
          categoryBreakdown,
          locationBreakdown,
          claimsByStatus,
          monthlyTrends,
          recentActivity
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/dashboard/student", authMiddleware, async (req, res) => {
    try {
      const userId = req.user.userId;
      const stats = await pool.query(`
        SELECT
          (SELECT COUNT(*) FROM lost_reports WHERE user_id = ?) AS my_lost_count,
          (SELECT COUNT(*) FROM found_items WHERE finder_user_id = ?) AS my_found_count,
          (SELECT COUNT(*) FROM claims WHERE claimant_user_id = ?) AS my_claims_count,
          (SELECT COUNT(*) FROM claims WHERE claimant_user_id = ? AND status = 'APPROVED') AS my_approved_claims,
          (SELECT COUNT(*) FROM handover_records hr INNER JOIN claims c ON hr.claim_id = c.claim_id WHERE c.claimant_user_id = ?) AS my_recovered_count
      `, [userId, userId, userId, userId, userId]);
      const suggestedMatches = await pool.query(`
        SELECT
          ms.match_id,
          ms.match_score,
          ms.match_reason,
          ms.status AS match_status,
          lr.lost_report_id,
          lr.item_title AS lost_item_title,
          fi.found_item_id,
          fi.item_title AS found_item_title,
          fi.found_datetime,
          c.category_name,
          loc.building_name,
          (SELECT image_url FROM report_images WHERE found_item_id = fi.found_item_id ORDER BY is_primary DESC, image_id ASC LIMIT 1) AS primary_image_url
        FROM match_suggestions ms
        INNER JOIN lost_reports lr ON ms.lost_report_id = lr.lost_report_id
        INNER JOIN found_items fi ON ms.found_item_id = fi.found_item_id
        INNER JOIN categories c ON fi.category_id = c.category_id
        INNER JOIN campus_locations loc ON fi.found_location_id = loc.location_id
        WHERE lr.user_id = ? AND ms.status = 'SUGGESTED' AND fi.status = 'AVAILABLE'
        ORDER BY ms.match_score DESC
        LIMIT 6
      `, [userId]);
      res.json({
        success: true,
        data: {
          stats: stats[0],
          suggestedMatches
        }
      });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.get("/users", authMiddleware, requireRole("ADMIN"), async (_req, res) => {
    try {
      const rows = await pool.query(`
        SELECT
          user_id,
          full_name,
          campus_email,
          role,
          department,
          registration_number,
          phone,
          account_status,
          created_at,
          (SELECT COUNT(*) FROM lost_reports WHERE user_id = users.user_id) AS lost_count,
          (SELECT COUNT(*) FROM found_items WHERE finder_user_id = users.user_id) AS found_count,
          (SELECT COUNT(*) FROM claims WHERE claimant_user_id = users.user_id) AS claims_count
        FROM users
        ORDER BY created_at DESC
      `);
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  router.put("/users/:id/status", authMiddleware, requireRole("ADMIN"), async (req, res) => {
    try {
      const targetUserId = parsePositiveInt4(req.params.id);
      if (!targetUserId) {
        res.status(400).json({ success: false, error: "Invalid user ID." });
        return;
      }
      const { status } = req.body;
      if (!["ACTIVE", "BLOCKED"].includes(status)) {
        res.status(400).json({ success: false, error: "Status must be ACTIVE or BLOCKED" });
        return;
      }
      if (targetUserId === req.user.userId) {
        res.status(400).json({ success: false, error: "Cannot alter your own admin account status." });
        return;
      }
      const result = await pool.execute("UPDATE users SET account_status = ? WHERE user_id = ?", [status, targetUserId]);
      if (result.affectedRows === 0) {
        res.status(404).json({ success: false, error: "User not found." });
        return;
      }
      res.json({ success: true, message: `User status changed to ${status}.` });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
  return router;
}

// server.ts
function isAllowedCorsOrigin(origin) {
  if (!origin) return true;
  const configured = [process.env.CLIENT_URL, process.env.APP_URL].filter((v) => Boolean(v && v !== "MY_APP_URL")).map((v) => v.replace(/\/+$/, ""));
  const normalized = origin.replace(/\/+$/, "");
  if (configured.includes(normalized)) return true;
  try {
    const parsed = new URL(normalized);
    if (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") {
      return true;
    }
    if ((parsed.hostname.endsWith(".run.app") || parsed.hostname === "aistudio.google.com") && parsed.protocol === "https:") {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}
async function createApp(dbOptions) {
  const app = express();
  const pool = await initDatabase(dbOptions);
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(cookieParser());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isAllowedCorsOrigin(origin)) {
          callback(null, true);
        } else {
          const corsErr = new Error("Origin not allowed by CORS policy.");
          corsErr.status = 403;
          callback(corsErr);
        }
      },
      credentials: true
    })
  );
  const uploadsDir = path2.resolve(process.cwd(), "uploads");
  if (!fs2.existsSync(uploadsDir)) {
    fs2.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use("/uploads", express.static(uploadsDir));
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path2.extname(file.originalname).toLowerCase() || ".jpg";
      const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
      const uniqueName = `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${safeExt}`;
      cb(null, uniqueName);
    }
  });
  const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
      const allowed = ["image/jpeg", "image/png", "image/webp"];
      if (allowed.includes(file.mimetype)) {
        cb(null, true);
      } else {
        const err = new Error("Only JPEG, PNG, and WebP images up to 5MB are allowed.");
        err.status = 400;
        cb(err);
      }
    }
  });
  app.post("/api/uploads", authMiddleware, upload.single("image"), (req, res) => {
    if (!req.file) {
      res.status(400).json({ success: false, error: "No image file provided." });
      return;
    }
    res.status(201).json({
      success: true,
      imageUrl: `/uploads/${req.file.filename}`,
      filename: req.file.filename
    });
  });
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "healthy",
      application: "FindIT - Campus Lost & Found Management System",
      databaseEngine: pool.getEngineName(),
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.use("/api/auth", createAuthRouter(pool));
  app.use("/api", createReportsRouter(pool));
  app.use("/api", createClaimsRouter(pool));
  app.use("/api", createCustodyRouter(pool));
  app.use("/api", createDashboardRouter(pool));
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({
        success: false,
        error: err.code === "LIMIT_FILE_SIZE" ? "Image size must not exceed 5MB." : err.message
      });
      return;
    }
    if (!err.status || err.status >= 500) {
      console.error("[FindIT Server Error]:", err);
    }
    res.status(err.status || 500).json({
      success: false,
      error: err.message || "Internal Server Error"
    });
  });
  return { app, pool };
}
async function startServer() {
  const { app, pool } = await createApp();
  const PORT = parseInt(process.env.PORT || "3000", 10);
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    if (fs2.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path2.join(distDir, "index.html"));
      });
    }
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[FindIT] Application running at http://0.0.0.0:${PORT}`);
    console.log(`[FindIT] Active DBMS: ${pool.getEngineName()}`);
  });
}
if (process.argv[1] && (process.argv[1].endsWith("server.ts") || process.argv[1].endsWith("server.js"))) {
  startServer().catch((err) => {
    console.error("[FindIT Fatal Startup Error]:", err);
    process.exit(1);
  });
}
export {
  createApp
};
