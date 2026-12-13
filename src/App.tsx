import { useEffect, useState } from "react";
import { usePanelData } from "./usePanelData";
import Header from "./components/Header";
import Scorecard from "./components/Scorecard";
import ParTable from "./components/ParTable";
import Squads from "./components/Squads";
import MatchList from "./components/MatchList";
import type { MatchListTab } from "./types";

function readMatchId(): number | undefined {
  const value = Number(new URLSearchParams(window.location.search).get("matchId"));
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

export default function App() {
  const [matchId, setMatchId] = useState<number | undefined>(readMatchId);
  const [paused, setPaused] = useState(false);
  const [listingTab, setListingTab] = useState<MatchListTab>("live");
  const [listingCategory, setListingCategory] = useState("All");
  const [listingFormat, setListingFormat] = useState("All");
  const data = usePanelData(matchId, paused);

  useEffect(() => {
    const onPopState = () => {
      setMatchId(readMatchId());
      setPaused(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigateToMatch = (next: number | undefined) => {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("matchId", String(next));
    else url.searchParams.delete("matchId");
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
    setMatchId(next);
    setPaused(false);
    window.scrollTo(0, 0);
  };

  const info = data.info.data?.matchInfo;
  useEffect(() => {
    document.title = info
      ? `${info.team1.shortName} v ${info.team2.shortName} · Insights Ratings`
      : "Insights Ratings";
  }, [info]);

  return (
    <div className="app">
      {matchId !== undefined && <nav className="match-navigation" aria-label="Match navigation">
        <button className="btn ghost back-to-matches" type="button" onClick={() => navigateToMatch(undefined)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 5-7 7 7 7M5 12h14" /></svg>
          Back to matches
        </button>
      </nav>}
      <Header
        matchId={matchId}
        onMatchId={navigateToMatch}
        refreshing={data.refreshing}
        onRefresh={data.refresh}
        paused={paused}
        inProgress={data.inProgress}
        onTogglePause={() => setPaused((p) => !p)}
        lastUpdated={data.lastUpdated}
        info={data.info.data}
        errors={[data.info.error, data.live.error, data.rating.error].filter(Boolean) as string[]}
      />
      {matchId === undefined ? (
        <MatchList
          onLoad={navigateToMatch} tab={listingTab} onTabChange={setListingTab}
          filter={listingCategory} onFilterChange={setListingCategory}
          format={listingFormat} onFormatChange={setListingFormat}
        />
      ) : data.loading ? (
        <div className="empty-state card" role="status" aria-live="polite">
          <div className="spinner" aria-hidden="true" />
          <p className="loading-text">Loading match {matchId}…</p>
        </div>
      ) : (
        <main className="grid" id="main-content">
          <Scorecard live={data.live} info={data.info.data} />
          <ParTable rating={data.rating} />
          <Squads
            key={matchId}
            inProgress={data.inProgress}
            info={data.info}
            rating={data.rating}
            activeAction={data.activeAction}
            actionError={data.actionError}
            onRefreshTillNow={data.refreshTillNow}
            onSetupParAndQuality={data.setupParAndQuality}
          />
        </main>
      )}
    </div>
  );
}
