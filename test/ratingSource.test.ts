import test from "node:test";
import assert from "node:assert/strict";
import { isArchivedRatings } from "../src/ratingSource.ts";
import type { RatingsSnapshot, PARSnapshot } from "../src/types.ts";

const ratings: RatingsSnapshot = { matchId: 1, format: "", calculatedAt: "2026-03-08T17:51:00Z", parPreparedAt: "0001-01-01T00:00:00Z", players: {} };
const par: PARSnapshot = { matchId: 1, formatId: 3, startDate: "2026-03-08T00:00:00Z", preparedAt: "2026-03-08T10:00:00Z", cells: [] };

test("ratings without PAR are archived", () => {
  assert.equal(isArchivedRatings({ matchId: 1, par: null, ratings }), true);
});

test("live ratings with PAR, setup-only PAR and no response are not archived", () => {
  assert.equal(isArchivedRatings({ matchId: 1, par, ratings }), false);
  assert.equal(isArchivedRatings({ matchId: 1, par, ratings: null }), false);
  assert.equal(isArchivedRatings(null), false);
  assert.equal(isArchivedRatings(undefined), false);
});
