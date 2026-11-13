import { Router, Request, Response } from 'express';
import { DbPool } from '../config/db';
import { authMiddleware, requireRole } from '../middleware/authMiddleware';

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function createCustodyRouter(pool: DbPool): Router {
  const router = Router();

  // GET /api/found-items/:id/custody (Staff/Admin custody audit trail for an item)
  router.get('/found-items/:id/custody', authMiddleware, requireRole('STAFF', 'ADMIN'), async (req: Request, res: Response) => {
    try {
      const foundItemId = parsePositiveInt(req.params.id);
      if (!foundItemId) {
        res.status(400).json({ success: false, error: 'Invalid found item ID.' });
        return;
      }

      const itemExists = await pool.query<any>('SELECT found_item_id FROM found_items WHERE found_item_id = ?', [foundItemId]);
      if (itemExists.length === 0) {
        res.status(404).json({ success: false, error: 'Found item not found.' });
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
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // TRANSACTION 3: Custody Transfer (Atomic Transaction)
  // When authorized staff transfers an item:
  // 1. Begin transaction.
  // 2. Lock found item and verify eligible status.
  // 3. Validate destination location and custodian FKs.
  // 4. Insert custody_records (DEPOSITED or TRANSFERRED).
  // 5. Update found_items current_custodian_id and storage_location_id.
  // 6. Commit.
  // =========================================================================
  router.post('/found-items/:id/custody', authMiddleware, requireRole('STAFF', 'ADMIN'), async (req: Request, res: Response) => {
    const foundItemId = parsePositiveInt(req.params.id);
    const { toUserId, toLocationId, action, notes } = req.body;
    const parsedLocationId = parsePositiveInt(toLocationId);
    const parsedToUserId = toUserId !== undefined && toUserId !== null && toUserId !== '' ? parsePositiveInt(toUserId) : null;

    if (!foundItemId) {
      res.status(400).json({ success: false, error: 'Invalid found item ID.' });
      return;
    }

    if (!parsedLocationId || !['DEPOSITED', 'TRANSFERRED'].includes(action)) {
      res.status(400).json({
        success: false,
        error: 'Valid destination location ID and custody action (DEPOSITED or TRANSFERRED) are required.',
      });
      return;
    }

    if (toUserId !== undefined && toUserId !== null && toUserId !== '' && !parsedToUserId) {
      res.status(400).json({ success: false, error: 'Invalid target custodian user ID.' });
      return;
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const itemRows = await conn.query<any>(
        'SELECT found_item_id, status, current_custodian_id, storage_location_id FROM found_items WHERE found_item_id = ? FOR UPDATE',
        [foundItemId]
      );

      if (itemRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: 'Found item not found.' });
        return;
      }

      const item = itemRows[0];
      if (item.status === 'RETURNED' || item.status === 'ARCHIVED') {
        await conn.rollback();
        res.status(409).json({
          success: false,
          error: `Cannot transfer physical custody: item is in '${item.status}' status.`,
        });
        return;
      }

      const locRows = await conn.query<any>('SELECT location_id FROM campus_locations WHERE location_id = ?', [parsedLocationId]);
      if (locRows.length === 0) {
        await conn.rollback();
        res.status(400).json({ success: false, error: 'Destination campus location does not exist.' });
        return;
      }

      const targetCustodian = parsedToUserId || req.user!.userId;
      if (parsedToUserId) {
        const userRows = await conn.query<any>('SELECT user_id, account_status FROM users WHERE user_id = ?', [parsedToUserId]);
        if (userRows.length === 0) {
          await conn.rollback();
          res.status(400).json({ success: false, error: 'Target custodian user does not exist.' });
          return;
        }
      }

      const previousCustodian = item.current_custodian_id;

      // Insert custody record
      await conn.execute(
        `INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          foundItemId,
          previousCustodian,
          targetCustodian,
          parsedLocationId,
          action,
          (typeof notes === 'string' && notes.trim()) || 'Physical custody movement logged.',
          req.user!.userId,
        ]
      );

      // Update current custody on found_item
      await conn.execute(
        `UPDATE found_items SET current_custodian_id = ?, storage_location_id = ?, updated_at = CURRENT_TIMESTAMP
         WHERE found_item_id = ?`,
        [targetCustodian, parsedLocationId, foundItemId]
      );

      await conn.commit();
      res.json({ success: true, message: 'Custody transfer completed and audit log appended.' });
    } catch (err: any) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });

  // GET /api/admin/custody (All recent custody movements)
  router.get('/admin/custody', authMiddleware, requireRole('STAFF', 'ADMIN'), async (_req: Request, res: Response) => {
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
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
