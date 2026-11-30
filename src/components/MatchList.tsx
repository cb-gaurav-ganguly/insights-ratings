import { useEffect, useState } from "react";
import { fetchLiveMatches } from "../api";
import { filterMatchGroups, formatListedScore, matchGroups } from "../matchListing";
import type { LiveMatchesResponse } from "../types";

export default function MatchList({ onLoad }: { onLoad: (id: number) => void }) {
  const [data, setData] = useState<LiveMatchesResponse>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  const [filter, setFilter] = useState("All");
  const [format, setFormat] = useState("All");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    fetchLiveMatches(controller.signal)
      .then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch(() => {
        if (!controller.signal.aborted) setError("Could not fetch live matches. Try refreshing the list.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [refresh]);

  const groups = data ? matchGroups(data) : [];
  const types = [...new Set([...(data?.filters?.matchType ?? []), ...groups.map((group) => group.matchType)])];
  const selected = types.includes(filter) ? filter : "All";
  const visible = filterMatchGroups(groups, selected, format);

  return (
    <main id="main-content" className="match-list card" aria-labelledby="matches-title" aria-busy={loading}>
      <div className="card-head">
        <div>
          <h2 id="matches-title">Live matches</h2>
          <p className="muted match-list-intro">Choose a match to load its score, PAR benchmarks and player ratings.</p>
        </div>
        <button className="btn ghost" type="button" disabled={loading} onClick={() => setRefresh((n) => n + 1)}>
          {loading ? "Refreshing…" : "Refresh matches"}
        </button>
      </div>
      {data && <div className="match-filters" role="group" aria-label="Match type">
        <span className="muted">Match type</span>
        {["All", ...types].map((type) => <button
          key={type} type="button" className={`btn ghost${selected === type ? " selected" : ""}`}
          aria-pressed={selected === type} onClick={() => setFilter(type)}
        >{type}</button>)}
      </div>}
      {data && <div className="match-filters" role="group" aria-label="Match format">
        <span className="muted">Match format</span>
        {["All", "TEST", "ODI", "T20"].map((value) => <button
          key={value} type="button" className={`btn ghost${format === value ? " selected" : ""}`}
          aria-pressed={format === value} onClick={() => setFormat(value)}
        >{value === "TEST" ? "Test" : value}</button>)}
      </div>}
      {error && <p className="source-error" role="alert">{error}</p>}
      {loading && !data && <p className="empty-substate" role="status">Loading live matches…</p>}
      {data && visible.length === 0 && <p className="empty-substate" role="status">No matches available for the selected filters.</p>}
      {visible.map((series) => <section className="match-series" key={`${series.matchType}-${series.seriesId}`}>
        <div className="match-series-heading">
          <h3>{series.seriesName}</h3>
          <span className="tag">{series.matchType}</span>
        </div>
        {series.matches.map(({ matchInfo: info, matchScore: score }) => <article className="match-row" key={info.matchId}>
          <div className="match-summary">
            <div className="match-meta muted">
              <span>{info.matchDesc}</span>
              <span className="format-badge">{info.matchFormat}</span>
              <span className="status-chip">{info.stateTitle || info.state}</span>
            </div>
            {info.venueInfo && <p className="listed-venue muted">{[info.venueInfo.city, info.venueInfo.ground].filter(Boolean).join(", ")}</p>}
            <div className="listed-teams">
              <div><span>{info.team1.teamName}</span><strong className={score?.team1Score ? "" : "score-pending"}>{formatListedScore(score?.team1Score)}</strong></div>
              <div><span>{info.team2.teamName}</span><strong className={score?.team2Score ? "" : "score-pending"}>{formatListedScore(score?.team2Score)}</strong></div>
            </div>
            <p className={`listed-status${info.state === "Complete" ? " complete" : ""}`}>{info.status}</p>
          </div>
          <button className="btn" type="button" onClick={() => onLoad(info.matchId)}
            aria-label={`Load ${info.team1.teamName} vs ${info.team2.teamName}, ${info.matchDesc}`}>
            Load
          </button>
        </article>)}
      </section>)}
    </main>
  );
}
