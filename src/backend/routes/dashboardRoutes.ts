import { Router, Request, Response } from 'express';
import { DbPool } from '../config/db';
import { authMiddleware, requireRole } from '../middleware/authMiddleware';

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function createDashboardRouter(pool: DbPool): Router {
  const router = Router();

  // GET /api/stats/public - Real SQL aggregates for landing page metrics
  router.get('/stats/public', async (_req: Request, res: Response) => {
    try {
      const rows = await pool.query<any>(`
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
      const recoveryRate = totalFound > 0 ? Number(((recovered / totalFound) * 100).toFixed(1)) : 0;

      res.json({
        success: true,
        data: {
          totalLost: Number(r.total_lost_reports || 0),
          totalFound,
          recovered,
          available: Number(r.available_items || 0),
          recoveryRate,
          activePipeline: resolvedOrAvailable,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/admin/found-items - All found items with custody & storage metadata for Staff/Admin
  router.get('/admin/found-items', authMiddleware, requireRole('ADMIN', 'STAFF'), async (_req: Request, res: Response) => {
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
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/dashboard/admin - Real SQL-driven analytics (12 DBMS metrics)
  router.get('/dashboard/admin', authMiddleware, requireRole('ADMIN', 'STAFF'), async (_req: Request, res: Response) => {
    try {
      // 1. KPI Aggregates (Total Users, Lost Reports, Found Items, Pending/Approved/Rejected Claims, Recovered, Unclaimed)
      const [kpiRows] = await Promise.all([
        pool.query<any>(`
          SELECT
            (SELECT COUNT(*) FROM users) AS total_users,
            (SELECT COUNT(*) FROM lost_reports) AS total_lost_reports,
            (SELECT COUNT(*) FROM found_items) AS total_found_items,
            (SELECT COUNT(*) FROM claims WHERE status = 'PENDING') AS pending_claims,
            (SELECT COUNT(*) FROM claims WHERE status = 'APPROVED') AS approved_claims,
            (SELECT COUNT(*) FROM claims WHERE status = 'REJECTED') AS rejected_claims,
            (SELECT COUNT(*) FROM handover_records) AS recovered_items,
            (SELECT COUNT(*) FROM found_items WHERE status = 'AVAILABLE') AS unclaimed_items
        `),
      ]);

      const kpis = kpiRows[0];

      // 2. Lost vs Found by Category (MySQL 8.0 ONLY_FULL_GROUP_BY safe ORDER BY)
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

      // 3. Reports by Campus Location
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

      // 4. Claims by Status
      const claimsByStatus = await pool.query(`
        SELECT
          status,
          COUNT(*) AS count
        FROM claims
        GROUP BY status
      `);

      // 5. Monthly Lost vs Found & Handover Trends (MySQL DATE_FORMAT / SQLite strftime)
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

      // 6. Recent Activity Stream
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
          recentActivity,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/dashboard/student
  router.get('/dashboard/student', authMiddleware, async (req: Request, res: Response) => {
    try {
      const userId = req.user!.userId;
      const stats = await pool.query<any>(`
        SELECT
          (SELECT COUNT(*) FROM lost_reports WHERE user_id = ?) AS my_lost_count,
          (SELECT COUNT(*) FROM found_items WHERE finder_user_id = ?) AS my_found_count,
          (SELECT COUNT(*) FROM claims WHERE claimant_user_id = ?) AS my_claims_count,
          (SELECT COUNT(*) FROM claims WHERE claimant_user_id = ? AND status = 'APPROVED') AS my_approved_claims,
          (SELECT COUNT(*) FROM handover_records hr INNER JOIN claims c ON hr.claim_id = c.claim_id WHERE c.claimant_user_id = ?) AS my_recovered_count
      `, [userId, userId, userId, userId, userId]);

      // Recent match suggestions for the student's lost items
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
          suggestedMatches,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/users (Admin user management)
  router.get('/users', authMiddleware, requireRole('ADMIN'), async (_req: Request, res: Response) => {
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
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PUT /api/users/:id/status (Admin block/unblock user)
  router.put('/users/:id/status', authMiddleware, requireRole('ADMIN'), async (req: Request, res: Response) => {
    try {
      const targetUserId = parsePositiveInt(req.params.id);
      if (!targetUserId) {
        res.status(400).json({ success: false, error: 'Invalid user ID.' });
        return;
      }

      const { status } = req.body; // 'ACTIVE' or 'BLOCKED'

      if (!['ACTIVE', 'BLOCKED'].includes(status)) {
        res.status(400).json({ success: false, error: 'Status must be ACTIVE or BLOCKED' });
        return;
      }

      if (targetUserId === req.user!.userId) {
        res.status(400).json({ success: false, error: 'Cannot alter your own admin account status.' });
        return;
      }

      const result = await pool.execute('UPDATE users SET account_status = ? WHERE user_id = ?', [status, targetUserId]);
      if (result.affectedRows === 0) {
        res.status(404).json({ success: false, error: 'User not found.' });
        return;
      }
      res.json({ success: true, message: `User status changed to ${status}.` });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  return router;
}
