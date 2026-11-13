import mysql from 'mysql2/promise';
import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// Configuration from Environment Variables
const DB_HOST = process.env.DB_HOST || 'localhost';
const DB_PORT = parseInt(process.env.DB_PORT || '3306', 10);
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD || '';
const DB_NAME = process.env.DB_NAME || 'findit_db';

export interface InitDatabaseOptions {
  dbPath?: string;
  dialect?: 'mysql' | 'sqlite';
}

export interface QueryResult<T = any> {
  rows: T[];
  insertId?: number;
  affectedRows?: number;
}

export interface DbConnection {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
  execute(sql: string, params?: any[]): Promise<{ insertId: number; affectedRows: number }>;
  beginTransaction(): Promise<void>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
  release(): void;
}

export interface DbPool {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
  execute(sql: string, params?: any[]): Promise<{ insertId: number; affectedRows: number }>;
  getConnection(): Promise<DbConnection>;
  isMySQL(): boolean;
  getEngineName(): string;
  close(): Promise<void>;
}

// Initialize Database Engine
export async function initDatabase(options: InitDatabaseOptions = {}): Promise<DbPool> {
  let mysqlPool: mysql.Pool | null = null;
  let sqliteDb: Database.Database | null = null;
  let usingMySQL = false;

  const requestedDialect = (options.dialect || process.env.DB_DIALECT || 'mysql').toLowerCase();
  const strictMySQL = process.env.DB_STRICT === 'true';

  // 1. Attempt MySQL connection if configured and dialect allows mysql
  if (requestedDialect !== 'sqlite' && process.env.DB_HOST && process.env.DB_NAME) {
    try {
      const testPool = mysql.createPool({
        host: DB_HOST,
        port: DB_PORT,
        user: DB_USER,
        password: DB_PASSWORD,
        database: DB_NAME,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
      });

      const conn = await testPool.getConnection();
      await conn.ping();
      conn.release();

      mysqlPool = testPool;
      usingMySQL = true;
      console.log(`[FindIT DB] Successfully connected to live MySQL Server: ${DB_USER}@${DB_HOST}:${DB_PORT}/${DB_NAME}`);
      return createPoolInterface({ mysqlPool, sqliteDb, usingMySQL });
    } catch (err: any) {
      if (strictMySQL) {
        throw new Error(`Strict MySQL mode enabled (DB_STRICT=true), failed to connect to ${DB_HOST}:${DB_PORT}/${DB_NAME}: ${err.message}`);
      }
      console.warn(`[FindIT DB] MySQL Server not reachable on ${DB_HOST}:${DB_PORT} (${err.message}). Activating SQLite fallback runtime with mirrored 12-table schema & ACID transactions.`);
    }
  }

  // 2. High-fidelity relational SQLite engine fallback for environments without live MySQL daemon
  const dbFilePath = options.dbPath || process.env.SQLITE_PATH || '/tmp/findit.sqlite';
  const dbDir = path.dirname(dbFilePath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  const isNewDb = !fs.existsSync(dbFilePath);

  sqliteDb = new Database(dbFilePath);
  sqliteDb.pragma('foreign_keys = ON');
  sqliteDb.pragma('journal_mode = WAL');

  if (isNewDb || shouldReinitialize(sqliteDb)) {
    bootstrapSqliteSchema(sqliteDb);
  }

  usingMySQL = false;
  console.log(`[FindIT DB] Active Engine: SQLite Relational Database (at ${dbFilePath}) with full 12-table schema, CHECK/FK constraints & ACID transactions.`);
  return createPoolInterface({ mysqlPool, sqliteDb, usingMySQL });
}

function shouldReinitialize(sqliteDb: Database.Database): boolean {
  try {
    const row = sqliteDb.prepare("SELECT count(*) as count FROM sqlite_master WHERE type='table' AND name='users'").get() as any;
    return !row || row.count === 0;
  } catch {
    return true;
  }
}

function bootstrapSqliteSchema(db: Database.Database) {
  console.log('[FindIT DB] Bootstrapping 12 relational tables, constraints, indexes, and seed records...');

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

  // Read seed.sql and apply INSERT statements
  try {
    const seedPath = path.resolve(process.cwd(), 'database', 'seed.sql');
    if (fs.existsSync(seedPath)) {
      const seedContent = fs.readFileSync(seedPath, 'utf8');
      const lines = seedContent.split('\n');
      const statements: string[] = [];
      let current = '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.startsWith('--') || trimmed.startsWith('USE ')) continue;
        if (!trimmed) continue;
        current += ' ' + trimmed;
        if (trimmed.endsWith(';')) {
          statements.push(current.trim());
          current = '';
        }
      }

      for (const stmt of statements) {
        if (stmt.toUpperCase().startsWith('INSERT')) {
          try {
            db.exec(stmt);
          } catch (e: any) {
            if (!e.message.includes('UNIQUE constraint failed')) {
              console.warn('[FindIT DB Seed Notice]:', e.message);
            }
          }
        }
      }
      console.log('[FindIT DB] Seed data loaded successfully. Total seed batches: ' + statements.length);
    }
  } catch (err: any) {
    console.error('[FindIT DB] Failed to seed database:', err.message);
  }
}

export function normalizeSql(sql: string): string {
  // Translate MySQL 8.0 idioms when running on SQLite fallback
  return sql
    .replace(/SELECT\s+\.\.\.\s+FOR UPDATE/gi, '')
    .replace(/FOR UPDATE/gi, '')
    .replace(/DATE_FORMAT\(([^,]+),\s*'%Y-%m'\)/gi, "strftime('%Y-%m', $1)")
    .replace(/TIMESTAMPDIFF\(HOUR,\s*([^,]+),\s*([^)]+)\)/gi, "(strftime('%s', $2) - strftime('%s', $1)) / 3600")
    .replace(/TIMESTAMPDIFF\(DAY,\s*([^,]+),\s*([^)]+)\)/gi, "(strftime('%s', $2) - strftime('%s', $1)) / 86400")
    .replace(/\bIF\(/gi, 'IIF(');
}

function createPoolInterface(state: {
  mysqlPool: mysql.Pool | null;
  sqliteDb: Database.Database | null;
  usingMySQL: boolean;
}): DbPool {
  const { mysqlPool, sqliteDb, usingMySQL } = state;

  return {
    isMySQL: () => usingMySQL,
    getEngineName: () => (usingMySQL ? 'MySQL 8.0 (InnoDB)' : 'SQLite 3 (Relational WAL Mode)'),
    close: async () => {
      if (mysqlPool) {
        await mysqlPool.end();
      }
      if (sqliteDb) {
        sqliteDb.close();
      }
    },
    query: async <T = any>(sql: string, params: any[] = []): Promise<T[]> => {
      if (usingMySQL && mysqlPool) {
        const [rows] = await mysqlPool.query(sql, params);
        return rows as T[];
      } else if (sqliteDb) {
        const preparedSql = normalizeSql(sql);
        const stmt = sqliteDb.prepare(preparedSql);
        return stmt.all(params) as T[];
      }
      throw new Error('Database not initialized');
    },
    execute: async (sql: string, params: any[] = []): Promise<{ insertId: number; affectedRows: number }> => {
      if (usingMySQL && mysqlPool) {
        const [result] = await mysqlPool.execute(sql, params);
        const res = result as any;
        return { insertId: res.insertId, affectedRows: res.affectedRows };
      } else if (sqliteDb) {
        const preparedSql = normalizeSql(sql);
        const stmt = sqliteDb.prepare(preparedSql);
        const info = stmt.run(params);
        return { insertId: Number(info.lastInsertRowid), affectedRows: info.changes };
      }
      throw new Error('Database not initialized');
    },
    getConnection: async (): Promise<DbConnection> => {
      if (usingMySQL && mysqlPool) {
        const conn = await mysqlPool.getConnection();
        return {
          query: async <T = any>(sql: string, params: any[] = []): Promise<T[]> => {
            const [rows] = await conn.query(sql, params);
            return rows as T[];
          },
          execute: async (sql: string, params: any[] = []): Promise<{ insertId: number; affectedRows: number }> => {
            const [result] = await conn.execute(sql, params);
            const res = result as any;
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
          },
        };
      } else if (sqliteDb) {
        let inTransaction = false;
        return {
          query: async <T = any>(sql: string, params: any[] = []): Promise<T[]> => {
            const preparedSql = normalizeSql(sql);
            const stmt = sqliteDb.prepare(preparedSql);
            return stmt.all(params) as T[];
          },
          execute: async (sql: string, params: any[] = []): Promise<{ insertId: number; affectedRows: number }> => {
            const preparedSql = normalizeSql(sql);
            const stmt = sqliteDb.prepare(preparedSql);
            const info = stmt.run(params);
            return { insertId: Number(info.lastInsertRowid), affectedRows: info.changes };
          },
          beginTransaction: async () => {
            if (!inTransaction) {
              sqliteDb.exec('BEGIN IMMEDIATE;');
              inTransaction = true;
            }
          },
          commit: async () => {
            if (inTransaction) {
              sqliteDb.exec('COMMIT;');
              inTransaction = false;
            }
          },
          rollback: async () => {
            if (inTransaction) {
              sqliteDb.exec('ROLLBACK;');
              inTransaction = false;
            }
          },
          release: () => {
            if (inTransaction) {
              try {
                sqliteDb.exec('ROLLBACK;');
              } catch {}
              inTransaction = false;
            }
          },
        };
      }
      throw new Error('Database not initialized');
    },
  };
}
