import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMatchScore } from './matchingService';

test('matching logic rejects incompatible categories with 0 score', () => {
  const result = calculateMatchScore(
    { categoryId: 1, locationId: 2, itemTitle: 'Laptop', description: 'Dell', datetime: '2026-11-10T10:00:00' },
    { categoryId: 2, locationId: 2, itemTitle: 'ID Card', description: 'Student', datetime: '2026-11-10T10:00:00' }
  );
  assert.equal(result.matchScore, 0);
  assert.equal(result.isMatch, false);
});

test('matching logic awards full points for exact category, location, and close date', () => {
  const result = calculateMatchScore(
    { categoryId: 1, locationId: 1, itemTitle: 'Dell XPS 13', description: 'Silver laptop with stickers', datetime: '2026-11-10T10:00:00' },
    { categoryId: 1, locationId: 1, itemTitle: 'Dell XPS Ultrabook', description: 'Silver laptop in sleeve', datetime: '2026-11-10T12:00:00' }
  );
  // 35 (category) + 25 (location) + 25 (within 6h) + keywords (laptop, dell, xps, silver)
  assert.ok(result.matchScore >= 85, `Expected high score, got ${result.matchScore}`);
  assert.equal(result.isMatch, true);
  assert.match(result.matchReason, /Category match/);
  assert.match(result.matchReason, /Exact location match/);
});

test('matching logic scales score down for distant dates and locations', () => {
  const result = calculateMatchScore(
    { categoryId: 3, locationId: 1, itemTitle: 'Textbook', description: 'Physics book', datetime: '2026-11-01T10:00:00' },
    { categoryId: 3, locationId: 8, itemTitle: 'Calculus', description: 'Math textbook', datetime: '2026-11-10T10:00:00' }
  );
  assert.ok(result.matchScore < 50);
  assert.equal(result.isMatch, false);
});
