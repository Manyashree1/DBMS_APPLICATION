import { Router, Request, Response } from 'express';
import { DbPool } from '../config/db';
import { authMiddleware, requireRole } from '../middleware/authMiddleware';
import { decryptAnswer } from '../utils/crypto';

function parsePositiveInt(val: unknown): number | null {
  const num = Number(val);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function createClaimsRouter(pool: DbPool): Router {
  const router = Router();

  // POST /api/claims (Student submits ownership claim with optional verification answers)
  router.post('/claims', authMiddleware, async (req: Request, res: Response) => {
    try {
      const { foundItemId, linkedLostReportId, claimDescription, responses } = req.body;
      const parsedItemId = parsePositiveInt(foundItemId);
      const parsedLinkedLostId =
        linkedLostReportId !== undefined && linkedLostReportId !== null && linkedLostReportId !== ''
          ? parsePositiveInt(linkedLostReportId)
          : null;

      if (!parsedItemId || typeof claimDescription !== 'string' || !claimDescription.trim()) {
        res.status(400).json({ success: false, error: 'Valid found item ID and claim description are required.' });
        return;
      }

      if (linkedLostReportId !== undefined && linkedLostReportId !== null && linkedLostReportId !== '' && !parsedLinkedLostId) {
        res.status(400).json({ success: false, error: 'Invalid linked lost report ID.' });
        return;
      }

      // Check item status
      const itemRows = await pool.query<any>('SELECT found_item_id, status FROM found_items WHERE found_item_id = ?', [parsedItemId]);
      if (itemRows.length === 0) {
        res.status(404).json({ success: false, error: 'Found item not found.' });
        return;
      }

      if (itemRows[0].status === 'RETURNED' || itemRows[0].status === 'ARCHIVED') {
        res.status(400).json({ success: false, error: 'This item has already been returned or archived and cannot receive new claims.' });
        return;
      }

      if (parsedLinkedLostId) {
        const lostRows = await pool.query<any>(
          'SELECT lost_report_id, user_id FROM lost_reports WHERE lost_report_id = ?',
          [parsedLinkedLostId]
        );
        if (lostRows.length === 0) {
          res.status(400).json({ success: false, error: 'Linked lost report does not exist.' });
          return;
        }
        if (lostRows[0].user_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
          res.status(403).json({ success: false, error: 'You can only link your own lost report.' });
          return;
        }
      }

      // Check for duplicate claim from the same user
      const existing = await pool.query(
        'SELECT claim_id FROM claims WHERE found_item_id = ? AND claimant_user_id = ?',
        [parsedItemId, req.user!.userId]
      );

      if (existing.length > 0) {
        res.status(409).json({ success: false, error: 'You have already submitted a claim for this item.' });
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
            req.user!.userId,
            parsedLinkedLostId,
            claimDescription.trim(),
          ]
        );

        const claimId = claimResult.insertId;

        // Insert verification question responses
        if (Array.isArray(responses) && responses.length > 0) {
          for (const resp of responses) {
            const qId = parsePositiveInt(resp?.questionId);
            if (qId && typeof resp?.responseText === 'string' && resp.responseText.trim()) {
              await conn.execute(
                `INSERT INTO claim_responses (claim_id, question_id, response_text, verification_status)
                 VALUES (?, ?, ?, 'PENDING')`,
                [claimId, qId, resp.responseText.trim()]
              );
            }
          }
        }

        await conn.commit();
        res.status(201).json({ success: true, message: 'Ownership claim submitted successfully.', claimId });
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

  // GET /api/claims/my (Student's claims)
  router.get('/claims/my', authMiddleware, async (req: Request, res: Response) => {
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
      const rows = await pool.query(sql, [req.user!.userId]);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/admin/claims (Admin/Staff review of all claims)
  router.get('/admin/claims', authMiddleware, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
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
      const params: any[] = [];
      if (status) {
        sql += ` AND c.status = ?`;
        params.push(status);
      }
      if (itemId && parsePositiveInt(itemId)) {
        sql += ` AND c.found_item_id = ?`;
        params.push(parsePositiveInt(itemId));
      }
      sql += ` ORDER BY c.created_at DESC`;

      const rows = await pool.query(sql, params);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // GET /api/admin/claims/:id/verification (Admin/Staff sensitive verification view)
  router.get('/admin/claims/:id/verification', authMiddleware, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
      const claimId = parsePositiveInt(req.params.id);
      if (!claimId) {
        res.status(400).json({ success: false, error: 'Invalid claim ID.' });
        return;
      }

      const rows = await pool.query<any>(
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
        expected_answer: decryptAnswer(row.expected_answer),
      }));
      res.json({ success: true, data: decryptedRows });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PATCH /api/claims/:id/withdraw (Student withdraws own pending claim)
  router.patch('/claims/:id/withdraw', authMiddleware, async (req: Request, res: Response) => {
    try {
      const claimId = parsePositiveInt(req.params.id);
      if (!claimId) {
        res.status(400).json({ success: false, error: 'Invalid claim ID.' });
        return;
      }

      const rows = await pool.query<any>('SELECT claim_id, claimant_user_id, status FROM claims WHERE claim_id = ?', [claimId]);
      if (rows.length === 0) {
        res.status(404).json({ success: false, error: 'Claim not found.' });
        return;
      }
      const claim = rows[0];
      if (claim.claimant_user_id !== req.user!.userId && req.user!.role !== 'ADMIN') {
        res.status(403).json({ success: false, error: 'Unauthorized to withdraw this claim.' });
        return;
      }
      if (!['PENDING', 'UNDER_REVIEW'].includes(claim.status)) {
        res.status(400).json({ success: false, error: `Cannot withdraw a claim in '${claim.status}' status.` });
        return;
      }
      await pool.execute("UPDATE claims SET status = 'WITHDRAWN' WHERE claim_id = ?", [claimId]);
      res.json({ success: true, message: 'Claim withdrawn successfully.' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // PATCH /api/admin/responses/:id (Verify individual answer)
  router.patch('/admin/responses/:id', authMiddleware, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    try {
      const responseId = parsePositiveInt(req.params.id);
      const { status } = req.body; // 'CORRECT' or 'INCORRECT'

      if (!responseId) {
        res.status(400).json({ success: false, error: 'Invalid response ID.' });
        return;
      }

      if (!['CORRECT', 'INCORRECT'].includes(status)) {
        res.status(400).json({ success: false, error: 'Status must be CORRECT or INCORRECT' });
        return;
      }

      const result = await pool.execute(
        `UPDATE claim_responses SET verification_status = ?, verified_by = ?, verified_at = CURRENT_TIMESTAMP WHERE response_id = ?`,
        [status, req.user!.userId, responseId]
      );

      if (result.affectedRows === 0) {
        res.status(404).json({ success: false, error: 'Claim response not found.' });
        return;
      }

      res.json({ success: true, message: 'Response verified successfully.' });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  });

  // =========================================================================
  // TRANSACTION 1: Claim Approval (Atomic row-locking transaction)
  // 1. Begin transaction.
  // 2. Lock claim row & verify claim is PENDING or UNDER_REVIEW.
  // 3. Lock found item using SELECT ... FOR UPDATE.
  // 4. Verify item is AVAILABLE.
  // 5. Ensure NO OTHER claim is already APPROVED.
  // 6. Set claim to APPROVED & found item to RESERVED.
  // 7. Commit.
  // =========================================================================
  router.patch('/admin/claims/:id/review', authMiddleware, requireRole('ADMIN'), async (req: Request, res: Response) => {
    const claimId = parsePositiveInt(req.params.id);
    const { action, decisionNotes } = req.body; // action: 'APPROVE', 'REJECT', 'UNDER_REVIEW'

    if (!claimId) {
      res.status(400).json({ success: false, error: 'Invalid claim ID.' });
      return;
    }

    if (!['APPROVE', 'REJECT', 'UNDER_REVIEW'].includes(action)) {
      res.status(400).json({ success: false, error: 'Action must be APPROVE, REJECT, or UNDER_REVIEW' });
      return;
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Retrieve and lock claim
      const claimRows = await conn.query<any>('SELECT * FROM claims WHERE claim_id = ? FOR UPDATE', [claimId]);
      if (claimRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: 'Claim not found.' });
        return;
      }
      const claim = claimRows[0];

      if (!['PENDING', 'UNDER_REVIEW'].includes(claim.status)) {
        await conn.rollback();
        res.status(409).json({
          success: false,
          error: `Cannot ${action.toLowerCase()} claim #${claimId}: current status is '${claim.status}'. Only PENDING or UNDER_REVIEW claims can be reviewed.`,
        });
        return;
      }

      if (action === 'APPROVE') {
        // Lock found item using SELECT ... FOR UPDATE
        const itemRows = await conn.query<any>(
          'SELECT found_item_id, status FROM found_items WHERE found_item_id = ? FOR UPDATE',
          [claim.found_item_id]
        );

        if (itemRows.length === 0) {
          await conn.rollback();
          res.status(404).json({ success: false, error: 'Linked found item not found.' });
          return;
        }

        const foundItem = itemRows[0];
        if (foundItem.status !== 'AVAILABLE') {
          await conn.rollback();
          res.status(409).json({
            success: false,
            error: `Cannot approve claim: item is in status '${foundItem.status}'. Only AVAILABLE items can be approved.`,
          });
          return;
        }

        // Verify that no other claim for this item is already approved
        const approvedClaims = await conn.query<any>(
          "SELECT claim_id FROM claims WHERE found_item_id = ? AND status = 'APPROVED' AND claim_id != ?",
          [claim.found_item_id, claimId]
        );

        if (approvedClaims.length > 0) {
          await conn.rollback();
          res.status(409).json({ success: false, error: 'Another claim for this item has already been approved.' });
          return;
        }

        // Update claim to APPROVED
        await conn.execute(
          `UPDATE claims SET status = 'APPROVED', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, decision_notes = ? WHERE claim_id = ?`,
          [req.user!.userId, (typeof decisionNotes === 'string' && decisionNotes.trim()) || 'Claim approved by campus administrator.', claimId]
        );

        // Update item to RESERVED
        await conn.execute(
          `UPDATE found_items SET status = 'RESERVED', updated_at = CURRENT_TIMESTAMP WHERE found_item_id = ?`,
          [claim.found_item_id]
        );

        await conn.commit();
        res.json({ success: true, message: 'Claim approved successfully. Item is now RESERVED for handover.' });
      } else if (action === 'REJECT') {
        await conn.execute(
          `UPDATE claims SET status = 'REJECTED', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, decision_notes = ? WHERE claim_id = ?`,
          [req.user!.userId, (typeof decisionNotes === 'string' && decisionNotes.trim()) || 'Claim rejected due to insufficient or inaccurate ownership evidence.', claimId]
        );
        await conn.commit();
        res.json({ success: true, message: 'Claim rejected.' });
      } else {
        // UNDER_REVIEW
        await conn.execute(
          `UPDATE claims SET status = 'UNDER_REVIEW', reviewed_by = ?, decision_notes = ? WHERE claim_id = ?`,
          [req.user!.userId, (typeof decisionNotes === 'string' && decisionNotes.trim()) || 'Claim placed under physical verification review.', claimId]
        );
        await conn.commit();
        res.json({ success: true, message: 'Claim placed under review.' });
      }
    } catch (err: any) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });

  // =========================================================================
  // TRANSACTION 2: Final Item Handover (Atomic Transaction)
  // 1. Begin transaction.
  // 2. Lock claim & verify APPROVED; verify no duplicate handover.
  // 3. Validate handover location exists.
  // 4. Lock item & verify RESERVED.
  // 5. Insert handover_records & custody_records (HANDED_OVER).
  // 6. Update found_items status to RETURNED & linked lost_reports to RESOLVED.
  // 7. Commit.
  // =========================================================================
  router.post('/admin/claims/:id/handover', authMiddleware, requireRole('ADMIN', 'STAFF'), async (req: Request, res: Response) => {
    const claimId = parsePositiveInt(req.params.id);
    const { handoverLocationId, notes } = req.body;
    const parsedLocationId = parsePositiveInt(handoverLocationId);

    if (!claimId) {
      res.status(400).json({ success: false, error: 'Invalid claim ID.' });
      return;
    }

    if (!parsedLocationId) {
      res.status(400).json({ success: false, error: 'Valid handover location ID is required.' });
      return;
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Retrieve claim and lock
      const claimRows = await conn.query<any>(
        'SELECT claim_id, found_item_id, claimant_user_id, linked_lost_report_id, status FROM claims WHERE claim_id = ? FOR UPDATE',
        [claimId]
      );

      if (claimRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: 'Claim not found.' });
        return;
      }

      const claim = claimRows[0];
      if (claim.status !== 'APPROVED') {
        await conn.rollback();
        res.status(400).json({ success: false, error: `Handover requires an APPROVED claim. Current status: ${claim.status}` });
        return;
      }

      // Guard against duplicate handover
      const existingHandover = await conn.query<any>(
        'SELECT handover_id FROM handover_records WHERE claim_id = ?',
        [claimId]
      );
      if (existingHandover.length > 0) {
        await conn.rollback();
        res.status(409).json({ success: false, error: 'Handover has already been executed for this claim.' });
        return;
      }

      // Validate handover location exists before mutation
      const locRows = await conn.query<any>('SELECT location_id FROM campus_locations WHERE location_id = ?', [parsedLocationId]);
      if (locRows.length === 0) {
        await conn.rollback();
        res.status(400).json({ success: false, error: 'Invalid handover campus location ID.' });
        return;
      }

      // Check found item
      const itemRows = await conn.query<any>(
        'SELECT found_item_id, status, storage_location_id, current_custodian_id FROM found_items WHERE found_item_id = ? FOR UPDATE',
        [claim.found_item_id]
      );

      if (itemRows.length === 0) {
        await conn.rollback();
        res.status(404).json({ success: false, error: 'Found item not found.' });
        return;
      }

      const foundItem = itemRows[0];
      if (foundItem.status !== 'RESERVED') {
        await conn.rollback();
        res.status(400).json({ success: false, error: `Found item must be RESERVED for handover. Current status: ${foundItem.status}` });
        return;
      }

      // 1. Insert Handover Record
      await conn.execute(
        `INSERT INTO handover_records (claim_id, handed_over_by, received_by, handover_location_id, handover_datetime, receiver_confirmed, notes)
         VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP, 1, ?)`,
        [
          claimId,
          req.user!.userId,
          claim.claimant_user_id,
          parsedLocationId,
          (typeof notes === 'string' && notes.trim()) || 'Verified student physical handover completed.',
        ]
      );

      // 2. Insert Final Custody Record
      await conn.execute(
        `INSERT INTO custody_records (found_item_id, from_user_id, to_user_id, location_id, action, notes, recorded_by)
         VALUES (?, ?, ?, ?, 'HANDED_OVER', ?, ?)`,
        [
          foundItem.found_item_id,
          foundItem.current_custodian_id || req.user!.userId,
          claim.claimant_user_id,
          parsedLocationId,
          (typeof notes === 'string' && notes.trim()) || 'Item officially handed over to verified owner.',
          req.user!.userId,
        ]
      );

      // 3. Update Found Item to RETURNED
      await conn.execute(
        `UPDATE found_items SET status = 'RETURNED', current_custodian_id = NULL, storage_location_id = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE found_item_id = ?`,
        [foundItem.found_item_id]
      );

      // 4. Update linked lost report to RESOLVED if present
      if (claim.linked_lost_report_id) {
        await conn.execute(
          `UPDATE lost_reports SET status = 'RESOLVED', updated_at = CURRENT_TIMESTAMP WHERE lost_report_id = ?`,
          [claim.linked_lost_report_id]
        );
      }

      await conn.commit();
      res.json({ success: true, message: 'Item handover executed and permanently recorded in database.' });
    } catch (err: any) {
      await conn.rollback();
      res.status(500).json({ success: false, error: err.message });
    } finally {
      conn.release();
    }
  });

  return router;
}
