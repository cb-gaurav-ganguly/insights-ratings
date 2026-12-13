import { useEffect, useState } from "react";
import { fetchMatches } from "../api";
import { filterMatchGroups, formatListedScore, matchGroups } from "../matchListing";
import type { MatchesResponse, MatchListTab } from "../types";
import MatchParStatus from "./MatchParStatus";

const tabs = [
  { id: "live", label: "Live" },
  { id: "recent", label: "Recent" },
  { id: "upcoming", label: "Upcoming" },
] as const;

export default function MatchList({ onLoad, tab, onTabChange, filter, onFilterChange, format, onFormatChange }: {
  onLoad: (id: number) => void;
  tab: MatchListTab;
  onTabChange: (tab: MatchListTab) => void;
  filter: string;
  onFilterChange: (filter: string) => void;
  format: string;
  onFormatChange: (format: string) => void;
}) {
  const [data, setData] = useState<MatchesResponse>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(undefined);
    fetchMatches(tab, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setData(next); })
      .catch(() => {
        if (!controller.signal.aborted) setError(`Could not fetch ${tab} matches. Try refreshing the list.`);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [tab, refresh]);

  const selectTab = (next: MatchListTab) => {
    if (next === tab) return;
    setData(undefined);
    setError(undefined);
    setLoading(true);
    onTabChange(next);
  };

  const groups = data ? matchGroups(data) : [];
  const types = [...new Set([...(data?.filters?.matchType ?? []), ...groups.map((group) => group.matchType)])];
  const selected = types.includes(filter) ? filter : "All";
  const visible = filterMatchGroups(groups, selected, format);

  return (
    <main id="main-content" className="match-list card" aria-labelledby="matches-title" aria-busy={loading}>
      <div className="card-head">
        <div>
          <h2 id="matches-title">{tabs.find((item) => item.id === tab)!.label} matches</h2>
          <p className="muted match-list-intro">Choose a match to load its score, PAR benchmarks and player ratings.</p>
        </div>
        <button className="btn ghost" type="button" disabled={loading} onClick={() => setRefresh((n) => n + 1)}>
          {loading ? "Refreshing…" : "Refresh matches"}
        </button>
      </div>
      <div className="match-tabs" role="tablist" aria-label="Match schedule">
        {tabs.map((item, index) => <button
          key={item.id} id={`matches-tab-${item.id}`} role="tab" type="button"
          aria-selected={tab === item.id} aria-controls="match-results" tabIndex={tab === item.id ? 0 : -1}
          onClick={() => selectTab(item.id)}
          onKeyDown={(event) => {
            let next: number;
            if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
            else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
            else if (event.key === "Home") next = 0;
            else if (event.key === "End") next = tabs.length - 1;
            else return;
            event.preventDefault();
            selectTab(tabs[next].id);
            document.getElementById(`matches-tab-${tabs[next].id}`)?.focus();
          }}
        >{item.label}</button>)}
      </div>
      <div id="match-results" role="tabpanel" aria-labelledby={`matches-tab-${tab}`} tabIndex={0}>
        {data && <div className="match-filters" role="group" aria-label="Match type">
          <span className="muted">Match type</span>
          {["All", ...types].map((type) => <button
            key={type} type="button" className={`btn ghost${selected === type ? " selected" : ""}`}
            aria-pressed={selected === type} onClick={() => onFilterChange(type)}
          >{type}</button>)}
        </div>}
        {data && <div className="match-filters" role="group" aria-label="Match format">
          <span className="muted">Match format</span>
          {["All", "TEST", "ODI", "T20"].map((value) => <button
            key={value} type="button" className={`btn ghost${format === value ? " selected" : ""}`}
            aria-pressed={format === value} onClick={() => onFormatChange(value)}
          >{value === "TEST" ? "Test" : value}</button>)}
        </div>}
        {error && <p className="source-error" role="alert">{error}</p>}
        {loading && !data && <p className="empty-substate" role="status">Loading {tab} matches…</p>}
        {data && visible.length === 0 && <p className="empty-substate" role="status">No matches available for the selected filters.</p>}
        {visible.map((series) => <section className="match-series" key={`${series.matchType}-${series.seriesId}`}>
          <div className="match-series-heading">
            <h3>{series.seriesName}</h3>
            <span className="tag">{series.matchType}</span>
          </div>
          {series.matches.map(({ matchInfo: info, matchScore: score }) => <div className="match-row" key={info.matchId}>
            <a className="match-summary" href={`?matchId=${info.matchId}`}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onLoad(info.matchId);
              }} aria-label={`Open ${info.team1.teamName} vs ${info.team2.teamName}, ${info.matchDesc}`}>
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
            </a>
            <MatchParStatus matchId={info.matchId} refresh={refresh} />
          </div>)}
        </section>)}
      </div>
    </main>
  );
}
