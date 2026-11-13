export interface MatchResult {
  matchScore: number;
  matchReason: string;
  isMatch: boolean;
}

export interface MatchCandidate {
  categoryId: number;
  locationId: number;
  itemTitle: string;
  description: string;
  datetime: string | Date;
}

/**
 * Deterministic matching algorithm for lost & found reports:
 * - Category match: 35 points
 * - Location match: 25 points
 * - Date proximity: up to 25 points (25pts within 24h, scaling down to 5pts over 7 days)
 * - Description & title keyword overlap: up to 15 points
 * Total potential: 100 points
 */
export function calculateMatchScore(lost: MatchCandidate, found: MatchCandidate): MatchResult {
  // Incompatible categories cannot match
  if (lost.categoryId !== found.categoryId) {
    return {
      matchScore: 0,
      matchReason: 'Incompatible item category.',
      isMatch: false,
    };
  }

  let score = 35; // Base category match
  const reasons: string[] = ['Category match (+35)'];

  // 1. Location Proximity (25 points)
  if (lost.locationId === found.locationId) {
    score += 25;
    reasons.push('Exact location match (+25)');
  } else {
    reasons.push('Different campus locations (+0)');
  }

  // 2. Date Proximity (up to 25 points)
  const lostTime = new Date(lost.datetime).getTime();
  const foundTime = new Date(found.datetime).getTime();
  const diffHours = Math.abs(foundTime - lostTime) / (1000 * 60 * 60);

  if (diffHours <= 6) {
    score += 25;
    reasons.push('Discovery within 6 hours (+25)');
  } else if (diffHours <= 24) {
    score += 20;
    reasons.push('Discovery within 24 hours (+20)');
  } else if (diffHours <= 72) {
    score += 15;
    reasons.push('Discovery within 3 days (+15)');
  } else if (diffHours <= 168) {
    score += 10;
    reasons.push('Discovery within 7 days (+10)');
  } else {
    score += 2;
    reasons.push('Discovery beyond 7 days (+2)');
  }

  // 3. Keyword / Text Similarity (up to 15 points)
  const tokenize = (text: string) =>
    (text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2);

  const lostTokens = new Set([...tokenize(lost.itemTitle), ...tokenize(lost.description)]);
  const foundTokens = new Set([...tokenize(found.itemTitle), ...tokenize(found.description)]);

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
    matchReason: reasons.join(' · '),
    isMatch: score >= 50,
  };
}
