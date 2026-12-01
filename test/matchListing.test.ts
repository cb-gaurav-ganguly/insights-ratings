import test from "node:test";
import assert from "node:assert/strict";
import { filterMatchGroups, formatListedScore, matchGroups } from "../src/matchListing.ts";
import { fetchMatches } from "../src/api.ts";
import type { MatchesResponse, ListedMatch, MatchListTab } from "../src/types.ts";

test("each schedule tab fetches its own endpoint with cancellation and response validation", async () => {
  const originalFetch = globalThis.fetch;
  const signal = new AbortController().signal;
  const paths: [MatchListTab, string][] = [
    ["live", "/cb/m/matches/v1/live"],
    ["recent", "/cb/a/matches/v1/recent"],
    ["upcoming", "/cb/a/matches/v1/upcoming"],
  ];
  try {
    for (const [tab, path] of paths) {
      globalThis.fetch = async (url, init) => {
        assert.equal(url, path);
        assert.equal(init?.signal, signal);
        return { ok: true, json: async () => ({ typeMatches: [] }) } as Response;
      };
      assert.deepEqual(await fetchMatches(tab, signal), { typeMatches: [] });
      globalThis.fetch = async () => ({ ok: true, json: async () => ({}) }) as Response;
      await assert.rejects(fetchMatches(tab, signal), new RegExp(`Invalid ${tab} matches response`));
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("upcoming matches without scores retain preview status and work with both filters", () => {
  const match = {
    matchInfo: {
      matchId: 151374, matchFormat: "T20", state: "Preview",
      status: "Match starts at Dec 02, 08:15 GMT",
    },
  } as ListedMatch;
  const data: MatchesResponse = { typeMatches: [{
    matchType: "International", seriesMatches: [{}, {
      seriesAdWrapper: { seriesId: 11876, seriesName: "England tour of Australia, 2026", matches: [match] },
    }],
  }] };
  const groups = filterMatchGroups(matchGroups(data), "International", "T20");
  assert.equal(groups[0].matches[0].matchInfo.status, "Match starts at Dec 02, 08:15 GMT");
  assert.equal(formatListedScore(groups[0].matches[0].matchScore?.team1Score), "Yet to bat");
  assert.deepEqual(filterMatchGroups(matchGroups(data), "International", "ODI"), []);
});

test("format and category filters combine, omit empty series and reset with All", () => {
  const match = (matchId: number, matchFormat: string) => ({ matchInfo: { matchId, matchFormat } }) as ListedMatch;
  const groups = [
    { seriesId: 1, seriesName: "International series", matchType: "International", matches: [match(1, "TEST"), match(2, "ODI"), match(3, "T20")] },
    { seriesId: 2, seriesName: "League series", matchType: "League", matches: [match(4, "t20")] },
  ];
  const ids = (type: string, format: string) => filterMatchGroups(groups, type, format).flatMap((group) => group.matches.map((m) => m.matchInfo.matchId));
  assert.deepEqual(ids("All", "All"), [1, 2, 3, 4]);
  assert.deepEqual(ids("All", "TEST"), [1]);
  assert.deepEqual(ids("International", "ODI"), [2]);
  assert.deepEqual(ids("All", "T20"), [3, 4]);
  assert.deepEqual(ids("League", "T20"), [4]);
  assert.deepEqual(filterMatchGroups(groups, "League", "TEST"), []);
  assert.deepEqual(ids("League", "All"), [4]);
  assert.equal(groups[0].matches.length, 3);
});

test("series grouping skips ad entries and empty series while preserving categories and match IDs", () => {
  const match = { matchInfo: { matchId: 161296 } } as ListedMatch;
  const response: MatchesResponse = { typeMatches: [
    { matchType: "International", seriesMatches: [
      {},
      { seriesAdWrapper: { seriesId: 1, seriesName: "Test series", matches: [match] } },
      { seriesAdWrapper: { seriesId: 2, seriesName: "Empty", matches: [] } },
    ] },
    { matchType: "League", seriesMatches: [
      { seriesAdWrapper: { seriesId: 3, seriesName: "League series", matches: [match] } },
    ] },
    { matchType: "Women" },
  ] };
  const groups = matchGroups(response);
  assert.deepEqual(groups.map((group) => [group.matchType, group.seriesName, group.matches[0].matchInfo.matchId]), [
    ["International", "Test series", 161296], ["League", "League series", 161296],
  ]);
  assert.deepEqual(matchGroups({ typeMatches: [] }), []);
});

test("scores handle Test innings, declarations, all out, zero scores and completed overs", () => {
  assert.equal(formatListedScore(undefined), "Yet to bat");
  assert.equal(formatListedScore({}), "Yet to bat");
  assert.equal(formatListedScore({
    inngs2: { inningsId: 3, runs: 307, wickets: 5, overs: 74.6, isDeclared: true },
    inngs1: { inningsId: 1, runs: 356, wickets: 10, overs: 116.3 },
  }), "356 (116.3) & 307-5 d (75)");
  assert.equal(formatListedScore({ inngs1: { inningsId: 1, runs: 188, wickets: 8, overs: 19.6 } }), "188-8 (20)");
  assert.equal(formatListedScore({ inngs1: { inningsId: 1, runs: 0, wickets: 0, overs: 0 } }), "0-0 (0)");
});

test("scores default omitted zero fields instead of printing undefined", () => {
  assert.equal(formatListedScore({ inngs1: { inningsId: 1, runs: 114, overs: 10 } }), "114-0 (10)");
  assert.equal(formatListedScore({ inngs1: { inningsId: 1, overs: 0 } }), "0-0 (0)");
});

test("live match requests use the existing proxy, pass cancellation, and reject failed or invalid responses", async () => {
  const originalFetch = globalThis.fetch;
  const signal = new AbortController().signal;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "/cb/m/matches/v1/live");
      assert.equal(init?.signal, signal);
      return { ok: true, json: async () => ({ typeMatches: [] }) } as Response;
    };
    assert.deepEqual(await fetchMatches("live", signal), { typeMatches: [] });
    globalThis.fetch = async () => ({ ok: false, status: 503 }) as Response;
    await assert.rejects(fetchMatches("live", signal), /503/);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({}) }) as Response;
    await assert.rejects(fetchMatches("live", signal), /Invalid live matches response/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
