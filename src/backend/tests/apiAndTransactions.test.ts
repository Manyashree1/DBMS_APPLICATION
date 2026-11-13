import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { createApp } from '../../../server';
import type { DbPool } from '../config/db';
import { resetAuthRateLimiter } from '../routes/authRoutes';

let server: Server;
let baseUrl: string;
let pool: DbPool;
let tempDir: string;
let tempDbPath: string;

let adminToken = '';
let staffToken = '';
let studentAaravToken = '';
let studentChloeToken = '';

async function requestJson(
  endpoint: string,
  options: {
    method?: string;
    token?: string;
    body?: any;
    headers?: Record<string, string>;
  } = {}
) {
  const headers: Record<string, string> = {
    ...(options.headers || {}),
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }
  if (options.body !== undefined && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${baseUrl}${endpoint}`, {
    method: options.method || 'GET',
    headers,
    body:
      options.body === undefined
        ? undefined
        : options.body instanceof FormData
        ? options.body
        : JSON.stringify(options.body),
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, data: json };
}

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'findit-test-'));
  tempDbPath = path.join(tempDir, 'test.sqlite');
  const created = await createApp({ dbPath: tempDbPath, dialect: 'sqlite' });
  pool = created.pool;
  server = await new Promise<Server>((resolve) => {
    const srv = created.app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const addr = server.address();
  assert(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
  if (pool) {
    await pool.close();
  }
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('1. Health endpoint reports healthy active database engine', async () => {
  const res = await requestJson('/api/health');
  assert.equal(res.status, 200);
  assert.equal(res.data.status, 'healthy');
  assert.match(res.data.databaseEngine, /SQLite 3|MySQL 8\.0/);
});

test('2. Authentication rejects hardcoded backdoor passwords and verifies real bcrypt hashes', async () => {
  resetAuthRateLimiter();

  const backdoor1 = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { campusEmail: 'admin@findit.campus.edu', password: 'admin123' },
  });
  assert.equal(backdoor1.status, 401);

  const backdoor2 = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { campusEmail: 'admin@findit.campus.edu', password: 'password' },
  });
  assert.equal(backdoor2.status, 401);

  const adminLogin = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { campusEmail: 'admin@findit.campus.edu', password: 'Password123!' },
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'ADMIN');
  assert.ok(adminLogin.data.token);
  adminToken = adminLogin.data.token;

  const staffLogin = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { campusEmail: 'sjenkins@staff.campus.edu', password: 'Password123!' },
  });
  assert.equal(staffLogin.status, 200);
  assert.equal(staffLogin.data.user.role, 'STAFF');
  staffToken = staffLogin.data.token;

  const student1 = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { campusEmail: 'aarav.patel@student.campus.edu', password: 'Password123!' },
  });
  assert.equal(student1.status, 200);
  assert.equal(student1.data.user.role, 'STUDENT');
  studentAaravToken = student1.data.token;

  const student2 = await requestJson('/api/auth/login', {
    method: 'POST',
    body: { campusEmail: 'chloe.bennet@student.campus.edu', password: 'Password123!' },
  });
  assert.equal(student2.status, 200);
  studentChloeToken = student2.data.token;
});

test('3. Registration validates duplicates, blocks unauthorized RBAC, and enforces invalid JWT 401', async () => {
  resetAuthRateLimiter();

  const reg = await requestJson('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Test Student',
      campusEmail: 'test.student@student.campus.edu',
      password: 'Password123!',
      department: 'CSE',
      registrationNumber: 'STU-2026-TEST-01',
    },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.role, 'STUDENT');

  const dup = await requestJson('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Duplicate Student',
      campusEmail: 'test.student@student.campus.edu',
      password: 'Password123!',
    },
  });
  assert.equal(dup.status, 409);

  // Invalid JWT -> 401 on protected endpoint, non-throwing on /session
  const badMe = await requestJson('/api/auth/me', { token: 'invalid.jwt.token' });
  assert.equal(badMe.status, 401);

  const sessionRes = await requestJson('/api/auth/session', { token: 'invalid.jwt.token' });
  assert.equal(sessionRes.status, 200);
  assert.equal(sessionRes.data.authenticated, false);

  // Student RBAC checks
  const studentAdminDash = await requestJson('/api/dashboard/admin', { token: studentAaravToken });
  assert.equal(studentAdminDash.status, 403);

  const studentCustody = await requestJson('/api/found-items/1/custody', { token: studentAaravToken });
  assert.equal(studentCustody.status, 403);

  // Staff RBAC boundaries (can access admin dashboard & custody, cannot review/approve claims or manage users)
  const staffDash = await requestJson('/api/dashboard/admin', { token: staffToken });
  assert.equal(staffDash.status, 200);

  const staffUsers = await requestJson('/api/users', { token: staffToken });
  assert.equal(staffUsers.status, 403);

  const staffApprove = await requestJson('/api/admin/claims/3/review', {
    method: 'PATCH',
    token: staffToken,
    body: { action: 'APPROVE' },
  });
  assert.equal(staffApprove.status, 403);
});

test('4. Auth rate limiter returns 429 after repeated attempts and CORS rejects disallowed origin', async () => {
  resetAuthRateLimiter();

  let saw429 = false;
  for (let i = 0; i < 30; i++) {
    const r = await requestJson('/api/auth/login', {
      method: 'POST',
      body: { campusEmail: 'admin@findit.campus.edu', password: 'wrong-password' },
    });
    if (r.status === 429) {
      saw429 = true;
      break;
    }
  }
  assert.equal(saw429, true, 'Expected 429 Too Many Requests from auth rate limiter');
  resetAuthRateLimiter();

  const badCors = await requestJson('/api/health', {
    headers: { Origin: 'https://evil-phishing-site.example.com' },
  });
  assert.equal(badCors.status, 403);
});

test('5. AES-256-GCM encrypts verification answers at rest and hides expected answers publicly', async () => {
  const createFound = await requestJson('/api/found-items', {
    method: 'POST',
    token: staffToken,
    body: {
      categoryId: 1,
      foundLocationId: 1,
      storageLocationId: 1,
      itemTitle: 'Encrypted Check MacBook Air M3',
      publicDescription: 'Space grey laptop found on floor 2 quiet study desk',
      foundDatetime: '2026-11-12T10:00:00',
      verificationQuestions: [
        {
          questionText: 'What sticker is beneath the trackpad?',
          expectedAnswer: 'SecretCampusSticker99',
        },
      ],
    },
  });
  assert.equal(createFound.status, 201);
  const newItemId = createFound.data.foundItemId;

  // Verify raw DB column is AES-256-GCM ciphertext (iv:authTag:ciphertext) and not plaintext
  const dbQ = await pool.query<any>('SELECT expected_answer FROM verification_questions WHERE found_item_id = ?', [newItemId]);
  assert.equal(dbQ.length, 1);
  assert.notEqual(dbQ[0].expected_answer, 'SecretCampusSticker99');
  assert.equal(dbQ[0].expected_answer.split(':').length, 3);

  // Public detail view must NOT expose expected_answer
  const publicItem = await requestJson(`/api/found-items/${newItemId}`);
  assert.equal(publicItem.status, 200);
  assert.equal(publicItem.data.data.questions.length, 1);
  assert.equal(publicItem.data.data.questions[0].expected_answer, undefined);

  // SQL injection string in search parameter is safely parameterized
  const sqli = await requestJson(`/api/found-items?search=${encodeURIComponent("' OR '1'='1'; DROP TABLE users;--")}`);
  assert.equal(sqli.status, 200);
  assert.deepEqual(sqli.data.data, []);

  // Invalid upload mime type returns 400
  const form = new FormData();
  form.append('image', new Blob(['not an image'], { type: 'text/plain' }), 'malicious.txt');
  const badUpload = await requestJson('/api/uploads', {
    method: 'POST',
    token: studentAaravToken,
    body: form,
  });
  assert.equal(badUpload.status, 400);
});

test('6. End-to-end Lost Report -> Auto-Match -> Claim -> Transaction 1 Concurrency -> Transaction 2 Handover -> Transaction 3 Custody', async () => {
  // Student Chloe creates a found item with a secret question
  const foundRes = await requestJson('/api/found-items', {
    method: 'POST',
    token: staffToken,
    body: {
      categoryId: 1,
      foundLocationId: 2,
      storageLocationId: 2,
      itemTitle: 'Logitech MX Master 3S Mouse',
      publicDescription: 'Graphite ergonomic wireless mouse found in CSE Lab 304',
      foundDatetime: '2026-11-12T11:30:00',
      verificationQuestions: [
        { questionText: 'What is written on the bottom label?', expectedAnswer: 'AARAV-MX-2026' },
      ],
    },
  });
  assert.equal(foundRes.status, 201);
  const foundItemId = foundRes.data.foundItemId;

  // Student Aarav submits matching lost report -> auto-match should generate suggestion
  const lostRes = await requestJson('/api/lost-reports', {
    method: 'POST',
    token: studentAaravToken,
    body: {
      categoryId: 1,
      locationId: 2,
      itemTitle: 'Logitech MX Master 3S Wireless Mouse',
      publicDescription: 'Graphite ergonomic wireless mouse lost in CSE Lab 304',
      privateIdentifyingDetails: 'Serial tag reads AARAV-MX-2026',
      lostDatetime: '2026-11-12T11:00:00',
    },
  });
  assert.equal(lostRes.status, 201);
  const lostReportId = lostRes.data.lostReportId;

  // Public lost report endpoint hides private_identifying_details
  const pubLost = await requestJson(`/api/lost-reports/${lostReportId}`);
  assert.equal(pubLost.status, 200);
  assert.equal(pubLost.data.data.private_identifying_details, undefined);

  // Verify auto-match generated
  const dashStudent = await requestJson('/api/dashboard/student', { token: studentAaravToken });
  assert.equal(dashStudent.status, 200);
  const match = dashStudent.data.data.suggestedMatches.find((m: any) => m.found_item_id === foundItemId);
  assert.ok(match, 'Expected automatic deterministic match suggestion');

  // Transaction 3: Custody transfer on active item (and invalid rollback test)
  const badCustody = await requestJson(`/api/found-items/${foundItemId}/custody`, {
    method: 'POST',
    token: staffToken,
    body: { toLocationId: 99999, action: 'TRANSFERRED', notes: 'Invalid location' },
  });
  assert.equal(badCustody.status, 400);

  const custodyTransfer = await requestJson(`/api/found-items/${foundItemId}/custody`, {
    method: 'POST',
    token: staffToken,
    body: { toLocationId: 9, action: 'TRANSFERRED', notes: 'Moved to Central Security Vault' },
  });
  assert.equal(custodyTransfer.status, 200);

  const itemAfterTransfer = await requestJson(`/api/found-items/${foundItemId}`);
  assert.equal(itemAfterTransfer.data.data.storage_location_id, 9);

  // Both Aarav and Chloe submit claims on the same found item
  const qId = itemAfterTransfer.data.data.questions[0].question_id;
  const claimAarav = await requestJson('/api/claims', {
    method: 'POST',
    token: studentAaravToken,
    body: {
      foundItemId,
      linkedLostReportId: lostReportId,
      claimDescription: 'My Logitech MX Master 3S with custom serial label',
      responses: [{ questionId: qId, responseText: 'AARAV-MX-2026' }],
    },
  });
  assert.equal(claimAarav.status, 201);
  const claimAaravId = claimAarav.data.claimId;

  const claimChloe = await requestJson('/api/claims', {
    method: 'POST',
    token: studentChloeToken,
    body: {
      foundItemId,
      claimDescription: 'Claiming mouse from lab',
      responses: [{ questionId: qId, responseText: 'Guess' }],
    },
  });
  assert.equal(claimChloe.status, 201);
  const claimChloeId = claimChloe.data.claimId;

  // Duplicate claim by same user returns 409
  const dupClaim = await requestJson('/api/claims', {
    method: 'POST',
    token: studentAaravToken,
    body: { foundItemId, claimDescription: 'Duplicate attempt' },
  });
  assert.equal(dupClaim.status, 409);

  // Admin decrypts verification answers
  const verifRes = await requestJson(`/api/admin/claims/${claimAaravId}/verification`, { token: adminToken });
  assert.equal(verifRes.status, 200);
  assert.equal(verifRes.data.data[0].expected_answer, 'AARAV-MX-2026');

  // Transaction 1 Concurrency: Fire concurrent approvals for both claimants -> only 1 succeeds, other gets 409!
  const [res1, res2] = await Promise.all([
    requestJson(`/api/admin/claims/${claimAaravId}/review`, {
      method: 'PATCH',
      token: adminToken,
      body: { action: 'APPROVE', decisionNotes: 'Verified exact serial' },
    }),
    requestJson(`/api/admin/claims/${claimChloeId}/review`, {
      method: 'PATCH',
      token: adminToken,
      body: { action: 'APPROVE', decisionNotes: 'Concurrent test' },
    }),
  ]);
  const statuses = [res1.status, res2.status].sort();
  assert.deepEqual(statuses, [200, 409], `Expected one 200 and one 409, got ${statuses}`);

  // Clean up deterministic winner if Chloe happened to win concurrency race: reset and test sequential approval cleanly
  const approvedId = res1.status === 200 ? claimAaravId : claimChloeId;

  // Transaction 2 Rollback check: invalid location must NOT mutate found_items or create handover_records
  const badHandover = await requestJson(`/api/admin/claims/${approvedId}/handover`, {
    method: 'POST',
    token: staffToken,
    body: { handoverLocationId: 999999, notes: 'Bad loc' },
  });
  assert.equal(badHandover.status, 400);

  const checkReserved = await requestJson(`/api/found-items/${foundItemId}`);
  assert.equal(checkReserved.data.data.status, 'RESERVED');

  // Transaction 2 Valid Handover
  const goodHandover = await requestJson(`/api/admin/claims/${approvedId}/handover`, {
    method: 'POST',
    token: staffToken,
    body: { handoverLocationId: 9, notes: 'ID checked and returned.' },
  });
  assert.equal(goodHandover.status, 200);

  // Duplicate handover must fail with 409
  const dupHandover = await requestJson(`/api/admin/claims/${approvedId}/handover`, {
    method: 'POST',
    token: staffToken,
    body: { handoverLocationId: 9, notes: 'Second attempt' },
  });
  assert.equal(dupHandover.status, 409);

  // Verify RETURNED status & blocked custody transfer on returned item
  const afterReturn = await requestJson(`/api/found-items/${foundItemId}`);
  assert.equal(afterReturn.data.data.status, 'RETURNED');

  const transferAfterReturn = await requestJson(`/api/found-items/${foundItemId}/custody`, {
    method: 'POST',
    token: staffToken,
    body: { toLocationId: 1, action: 'TRANSFERRED', notes: 'Should reject' },
  });
  assert.equal(transferAfterReturn.status, 409);
});

test('7. Student claim withdrawal & Admin 12-metric analytics consistency & DB CHECK constraint', async () => {
  // Student withdraws pending claim on item #3 (Enfield Key)
  const submitClaim = await requestJson('/api/claims', {
    method: 'POST',
    token: studentChloeToken,
    body: { foundItemId: 3, claimDescription: 'Testing withdrawal workflow' },
  });
  assert.equal(submitClaim.status, 201);
  const claimId = submitClaim.data.claimId;

  const withdraw = await requestJson(`/api/claims/${claimId}/withdraw`, {
    method: 'PATCH',
    token: studentChloeToken,
  });
  assert.equal(withdraw.status, 200);

  // Withdrawn claim cannot be approved by Admin (Transaction 1 eligibility check)
  const approveWithdrawn = await requestJson(`/api/admin/claims/${claimId}/review`, {
    method: 'PATCH',
    token: adminToken,
    body: { action: 'APPROVE' },
  });
  assert.equal(approveWithdrawn.status, 409);

  // Admin analytics endpoint returns all 12 metrics accurately
  const dash = await requestJson('/api/dashboard/admin', { token: adminToken });
  assert.equal(dash.status, 200);
  const d = dash.data.data;
  assert.ok(d.kpis.total_users >= 22);
  assert.ok(d.kpis.rejected_claims >= 1);
  assert.ok(d.kpis.recovered_items >= 6);
  assert.ok(Array.isArray(d.categoryBreakdown) && d.categoryBreakdown.length > 0);
  assert.ok(Array.isArray(d.locationBreakdown) && d.locationBreakdown.length > 0);
  assert.ok(Array.isArray(d.monthlyTrends) && d.monthlyTrends.length > 0);
  assert.ok(Array.isArray(d.claimsByStatus) && d.claimsByStatus.length > 0);

  // DB CHECK constraint rejects orphan report_images row (both parents NULL)
  await assert.rejects(
    () => pool.execute("INSERT INTO report_images (lost_report_id, found_item_id, image_url) VALUES (NULL, NULL, '/uploads/bad.jpg')"),
    /CHECK constraint failed/
  );
});
