import { Router, Request, Response } from 'express';
import { DbPool } from '../config/db';
import { authMiddleware, requireRole } from '../middleware/authMiddleware';
import { calculateMatchScore } from '../services/matchingService';
import { encryptAnswer } from '../utils/crypto';

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function isValidDateString(val: unknown): boolean {
  if (typeof val !== 'string' || !val.trim()) return false;
  return !Number.isNaN(Date.parse(val));
}

async function upsertMatchSuggestion(
  pool: DbPool,
  lostReportId: number,
  foundItemId: number,
  matchScore: number,
  matchReason: string
) {
  const existing = await pool.query<any>(
    'SELECT match_id FROM match_suggestions WHERE lost_report_id = ? AND found_item_id = ?',
    [lostReportId, foundItemId]
  );
  if (existing.length > 0) {
    await pool.execute(
      'UPDATE match_suggestions SET match_score = ?, match_reason = ? WHERE match_id = ?',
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

export function createReportsRouter(pool: DbPool): Router {
  const router = Router();

  // ==========================================
  // LOOKUP ROUTES: Categories & Campus Locations
  // ==========================================
  router.get('/categories', async (_req: Request, res: Response) => {
    try {
      const rows = await pool.query('SELECT category_id, category_name, description FROM categories ORDER BY category_name ASC');
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  router.get('/locations', async (_req: Request, res: Response) => {
    try {
      const rows = await pool.query('SELECT location_id, building_name, area_name, floor_number, landmark FROM campus_locations ORDER BY building_name ASC, area_name ASC');
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ==========================================
  // LOST REPORTS ROUTES
  // ==========================================

  // GET /api/lost-reports (Public/Student Listing with search, filters, sorting)
  router.get('/lost-reports', async (req: Request, res: Response) => {
    try {
      const { search, categoryId, locationId, status, page = '1', limit = '12' } = req.query;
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
      const params: any[] = [];

      if (typeof search === 'string' && search.trim()) {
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
      if (typeof status === 'string' && ['OPEN', 'MATCHED', 'RESOLVED', 'CANCELLED'].includes(status)) {
        sql += ` AND lr.status = ?`;
        params.push(status);
      }

      sql += ` ORDER BY lr.lost_datetime DESC`;

      const offset = (safePage - 1) * safeLimit;
      sql += ` LIMIT ? OFFSET ?`;
      params.push(safeLimit, offset);

      const rows = await pool.query(sql, params);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/users/me/lost-reports
  router.get('/users/me/lost-reports', authMiddleware, async (req: Request, res: Response) => {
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
      const rows = await pool.query(sql, [req.user!.userId]);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/lost-reports/:id
  router.get('/lost-reports/:id', async (req: Request, res: Response) => {
    try {
      const reportId = parsePositiveInt(req.params.id);
      if (!reportId) {
        res.status(400).json({ success: false, error: 'Invalid lost report ID.' });
        return;
      }

      const rows = await pool.query<any>(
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
        res.status(404).json({ success: false, error: 'Lost report not found.' });
        return;
      }

      const report = rows[0];
      const isOwner = req.user && req.user.userId === report.user_id;
      const isStaffOrAdmin = req.user && (req.user.role === 'ADMIN' || req.user.role === 'STAFF');
      if (!isOwner && !isStaffOrAdmin) {
        delete report.private_identifying_details;
      }

      const images = await pool.query('SELECT image_id, image_url, is_primary FROM report_images WHERE lost_report_id = ?', [reportId]);
      report.images = images;

      res.json({ success: true, data: report });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // POST /api/lost-reports (Create report & auto-generate match suggestions)
  router.post('/lost-reports', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { categoryId, locationId, itemTitle, publicDescription, privateIdentifyingDetails, lostDatetime, imageUrl } = req.body;
      const parsedCategoryId = parsePositiveInt(categoryId);
      const parsedLocationId = parsePositiveInt(locationId);

      if (
        !parsedCategoryId ||
        !parsedLocationId ||
        typeof itemTitle !== 'string' ||
        !itemTitle.trim() ||
        typeof publicDescription !== 'string' ||
        !publicDescription.trim() ||
        !isValidDateString(lostDatetime)
      ) {
        res.status(400).json({
          success: false,
          error: 'Valid category, campus location, title, description, and lost date/time are required.',
        });
        return;
      }

      const [catRows, locRows] = await Promise.all([
        pool.query<any>('SELECT category_id FROM categories WHERE category_id = ?', [parsedCategoryId]),
        pool.query<any>('SELECT location_id FROM campus_locations WHERE location_id = ?', [parsedLocationId]),
      ]);
      if (catRows.length === 0 || locRows.length === 0) {
        res.status(400).json({ success: false, error: 'Selected category or campus location does not exist.' });
        return;
      }

      const result = await pool.execute(
        `INSERT INTO lost_reports (user_id, category_id, location_id, item_title, public_description, private_identifying_details, lost_datetime, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN')`,
        [
          req.user!.userId,
          parsedCategoryId,
          parsedLocationId,
          itemTitle.trim(),
          publicDescription.trim(),
          typeof privateIdentifyingDetails === 'string' && privateIdentifyingDetails.trim() ? privateIdentifyingDetails.trim() : null,
          lostDatetime,
        ]
      );

      const lostReportId = result.insertId;

      if (typeof imageUrl === 'string' && imageUrl.trim()) {
        await pool.execute(
          `INSERT INTO report_images (lost_report_id, image_url, is_primary) VALUES (?, ?, 1)`,
          [lostReportId, imageUrl.trim()]
        );
      }

      // Trigger automatic deterministic matching against eligible found items
      try {
        const foundCandidates = await pool.query<any>(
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
        console.warn('Auto match generation error:', matchErr);
      }

      res.status(201).json({ success: true, message: 'Lost report submitted successfully.', lostReportId });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PATCH /api/lost-reports/:id/cancel
  router.patch('/lost-reports/:id/cancel', authMiddleware, async (req: Request, res: Response) => {
    try {
      const reportId = parsePositiveInt(req.params.id);
      if (!reportId) {
        res.status(400).json({ success: false, error: 'Invalid lost report ID.' });
        return;
      }

      const rows = await pool.query<any>('SELECT user_id, status FROM lost_reports WHERE lost_report_id = ?', [reportId]);
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: 'Report not found' });
        return;
      }

      if (rows[0].user_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
        res.status(403).json({ success: false, error: 'Unauthorized to cancel this report' });
        return;
      }

      await pool.execute("UPDATE lost_reports SET status = 'CANCELLED', updated_at = CURRENT_TIMESTAMP WHERE lost_report_id = ?", [reportId]);
      res.json({ success: true, message: 'Report cancelled successfully.' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // ==========================================
  // FOUND ITEMS ROUTES
  // ==========================================

  // GET /api/found-items (Browse available found items)
  router.get('/found-items', async (req: Request, res: Response) => {
    try {
      const { search, categoryId, locationId, status, page = '1', limit = '24' } = req.query;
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
      const params: any[] = [];

      if (typeof status === 'string' && ['PENDING_REVIEW', 'AVAILABLE', 'RESERVED', 'RETURNED', 'ARCHIVED'].includes(status)) {
        sql += ` AND fi.status = ?`;
        params.push(status);
      } else {
        sql += ` AND fi.status IN ('AVAILABLE', 'RESERVED', 'RETURNED')`;
      }

      if (typeof search === 'string' && search.trim()) {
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
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/found-items/:id
  router.get('/found-items/:id', async (req: Request, res: Response) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: 'Invalid found item ID.' });
        return;
      }

      const rows = await pool.query<any>(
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
        res.status(404).json({ success: false, error: 'Found item not found.' });
        return;
      }

      const item = rows[0];

      const images = await pool.query('SELECT image_id, image_url, is_primary FROM report_images WHERE found_item_id = ?', [foundItemId]);
      item.images = images;

      // Verification questions (NEVER select expected_answer on public/student view)
      const questions = await pool.query(
        'SELECT question_id, question_text FROM verification_questions WHERE found_item_id = ? AND is_active = 1',
        [foundItemId]
      );
      item.questions = questions;

      res.json({ success: true, data: item });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // POST /api/found-items (Report found item, log custody, auto-match)
  router.post('/found-items', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { categoryId, foundLocationId, storageLocationId, itemTitle, publicDescription, foundDatetime, imageUrl, verificationQuestions } = req.body;
      const parsedCategoryId = parsePositiveInt(categoryId);
      const parsedFoundLocId = parsePositiveInt(foundLocationId);
      const parsedStorageLocId = storageLocationId ? parsePositiveInt(storageLocationId) : parsedFoundLocId;

      if (
        !parsedCategoryId ||
        !parsedFoundLocId ||
        !parsedStorageLocId ||
        typeof itemTitle !== 'string' ||
        !itemTitle.trim() ||
        typeof publicDescription !== 'string' ||
        !publicDescription.trim() ||
        !isValidDateString(foundDatetime)
      ) {
        res.status(400).json({
          success: false,
          error: 'Valid category, found location, title, description, and date/time are required.',
        });
        return;
      }

      const [catRows, foundLocRows, storageLocRows] = await Promise.all([
        pool.query<any>('SELECT category_id FROM categories WHERE category_id = ?', [parsedCategoryId]),
        pool.query<any>('SELECT location_id FROM campus_locations WHERE location_id = ?', [parsedFoundLocId]),
        pool.query<any>('SELECT location_id FROM campus_locations WHERE location_id = ?', [parsedStorageLocId]),
      ]);
      if (catRows.length === 0 || foundLocRows.length === 0 || storageLocRows.length === 0) {
        res.status(400).json({ success: false, error: 'Selected category or campus location does not exist.' });
        return;
      }

      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();

        const initialStatus = 'AVAILABLE';
        const custodianId = req.user!.role === 'STAFF' || req.user!.role === 'ADMIN' ? req.user!.userId : null;

        const result = await conn.execute(
          `INSERT INTO found_items (finder_user_id, category_id, found_location_id, storage_location_id, current_custodian_id, item_title, public_description, found_datetime, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user!.userId,
            parsedCategoryId,
            parsedFoundLocId,
            parsedStorageLocId,
            custodianId,
            itemTitle.trim(),
            publicDescription.trim(),
            foundDatetime,
            initialStatus,
          ]
        );

        const foundItemId = result.insertId;

        if (typeof imageUrl === 'string' && imageUrl.trim()) {
          await conn.execute(
            `INSERT INTO report_images (found_item_id, image_url, is_primary) VALUES (?, ?, 1)`,
            [foundItemId, imageUrl.trim()]
          );
        }

        // Initial Custody Record
        await conn.execute(
          `INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
           VALUES (?, NULL, ?, ?, 'REPORTED', 'Found item reported and registered into campus custody.', ?)`,
          [foundItemId, custodianId || req.user!.userId, parsedStorageLocId, req.user!.userId]
        );

        // Optional Verification Questions (encrypted with AES-256-GCM before storage)
        if (Array.isArray(verificationQuestions) && verificationQuestions.length > 0) {
          for (const q of verificationQuestions) {
            if (typeof q?.questionText === 'string' && q.questionText.trim() && typeof q?.expectedAnswer === 'string' && q.expectedAnswer.trim()) {
              const encryptedExpected = encryptAnswer(q.expectedAnswer.trim());
              await conn.execute(
                `INSERT INTO verification_questions (found_item_id, question_text, expected_answer, created_by, is_active)
                 VALUES (?, ?, ?, ?, 1)`,
                [foundItemId, q.questionText.trim(), encryptedExpected, req.user!.userId]
              );
            }
          }
        }

        await conn.commit();

        // Auto-match against open lost reports
        try {
          const lostCandidates = await pool.query<any>(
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
          console.warn('Match generation error:', matchErr);
        }

        res.status(201).json({ success: true, message: 'Found item recorded successfully.', foundItemId });
      } catch (err: any) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/users/me/found-items
  router.get('/users/me/found-items', authMiddleware, async (req: Request, res: Response) => {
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
      const rows = await pool.query(sql, [req.user!.userId]);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PATCH /api/found-items/:id/status (Staff/Admin approve PENDING_REVIEW -> AVAILABLE or ARCHIVED)
  router.patch('/found-items/:id/status', authMiddleware, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: 'Invalid found item ID.' });
        return;
      }

      const { status } = req.body;
      if (!['AVAILABLE', 'ARCHIVED', 'PENDING_REVIEW'].includes(status)) {
        res.status(400).json({ success: false, error: 'Status must be AVAILABLE, PENDING_REVIEW, or ARCHIVED.' });
        return;
      }
      const result = await pool.execute(
        'UPDATE found_items SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE found_item_id = ?',
        [status, foundItemId]
      );
      if (result.affectedRows === 0) {
        res.status(404).json({ success: false, error: 'Found item not found.' });
        return;
      }
      res.json({ success: true, message: `Found item #${foundItemId} status updated to ${status}.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // POST /api/found-items/:id/questions (Staff/Admin adds encrypted verification question)
  router.post('/found-items/:id/questions', authMiddleware, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: 'Invalid found item ID.' });
        return;
      }

      const { questionText, expectedAnswer } = req.body;
      if (typeof questionText !== 'string' || !questionText.trim() || typeof expectedAnswer !== 'string' || !expectedAnswer.trim()) {
        res.status(400).json({ success: false, error: 'Question text and expected answer are required.' });
        return;
      }

      const itemRows = await pool.query<any>('SELECT found_item_id FROM found_items WHERE found_item_id = ?', [foundItemId]);
      if (itemRows.length === 0) {
        res.status(404).json({ success: false, error: 'Found item not found.' });
        return;
      }

      const encrypted = encryptAnswer(expectedAnswer.trim());
      const result = await pool.execute(
        `INSERT INTO verification_questions (found_item_id, question_text, expected_answer, created_by, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [foundItemId, questionText.trim(), encrypted, req.user!.userId]
      );
      res.status(201).json({ success: true, questionId: result.insertId, message: 'Verification question added.' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PATCH /api/matches/:id/status (Student confirms or dismisses match suggestion)
  router.patch('/matches/:id/status', authMiddleware, async (req: Request, res: Response) => {
    try {
      const matchId = parsePositiveInt(req.params.id);
      if (!matchId) {
        res.status(400).json({ success: false, error: 'Invalid match ID.' });
        return;
      }

      const { status } = req.body;
      if (!['ACCEPTED', 'DISMISSED'].includes(status)) {
        res.status(400).json({ success: false, error: 'Status must be ACCEPTED or DISMISSED.' });
        return;
      }
      const rows = await pool.query<any>(
        `SELECT ms.match_id, lr.user_id
         FROM match_suggestions ms
         INNER JOIN lost_reports lr ON ms.lost_report_id = lr.lost_report_id
         WHERE ms.match_id = ?`,
        [matchId]
      );
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: 'Match suggestion not found.' });
        return;
      }
      if (rows[0].user_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
        res.status(403).json({ success: false, error: 'Unauthorized to update this match.' });
        return;
      }
      await pool.execute('UPDATE match_suggestions SET status = ? WHERE match_id = ?', [status, matchId]);
      res.json({ success: true, message: `Match marked as ${status}.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
