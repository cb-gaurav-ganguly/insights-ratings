import type { LiveMatchesResponse, ListedInnings } from "./types";

export function matchGroups(data: LiveMatchesResponse) {
  return data.typeMatches.flatMap((type) =>
    (type.seriesMatches ?? []).flatMap(({ seriesAdWrapper: series }) =>
      series?.matches?.length ? [{ ...series, matches: series.matches, matchType: type.matchType }] : [],
    ),
  );
}

export function filterMatchGroups(groups: ReturnType<typeof matchGroups>, matchType: string, format: string) {
  return groups
    .filter((group) => matchType === "All" || group.matchType === matchType)
    .map((group) => ({
      ...group,
      matches: group.matches.filter(({ matchInfo }) => format === "All" || matchInfo.matchFormat.toUpperCase() === format),
    }))
    .filter((group) => group.matches.length > 0);
}

export function formatListedScore(score: Record<string, ListedInnings> | undefined): string {
  if (!score) return "Yet to bat";
  const innings = Object.values(score).sort((a, b) => a.inningsId - b.inningsId);
  if (!innings.length) return "Yet to bat";
  return innings.map((inning) => {
    const runs = `${inning.runs ?? 0}${inning.wickets === 10 ? "" : `-${inning.wickets ?? 0}`}${inning.isDeclared ? " d" : ""}`;
    if (inning.overs === undefined) return runs;
    const overs = Math.floor(inning.overs);
    const balls = Math.round((inning.overs - overs) * 10);
    return `${runs} (${overs + Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ""})`;
  }).join(" & ");
}
