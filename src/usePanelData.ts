import { useEffect, useRef, useState } from "react";
import { fetchInfo, fetchLivescore, fetchRatingState, postAutoEvent } from "./api";
import { createPoller, REFRESH_MS } from "./poller";
export { REFRESH_MS } from "./poller";
import type { InfoResponse, LivescoreResponse, RatingStateResponse } from "./types";

export interface Source<T> {
  data: T | undefined;
  error: string | undefined;
}

interface PanelState {
  info: Source<InfoResponse>;
  live: Source<LivescoreResponse>;
  rating: Source<RatingStateResponse | null>;
  lastUpdated: number | undefined;
  loading: boolean;
  inProgress: boolean;
}

export interface PanelData extends PanelState {
  refreshing: boolean;
  refresh: () => void;
  activeAction: "match-complete" | "match-setup" | null;
  actionError: string | undefined;
  refreshTillNow: () => Promise<void>;
  setupParAndQuality: () => Promise<void>;
}

const empty = <T>(): Source<T> => ({ data: undefined, error: undefined });

function settle<T>(previous: Source<T>, result: PromiseSettledResult<T>): Source<T> {
  if (result.status === "fulfilled") return { data: result.value, error: undefined };
  const reason = result.reason as Error;
  return { data: previous.data, error: reason?.message ?? "request failed" };
}

export function usePanelData(matchId: number | undefined, paused: boolean): PanelData {
  const [refreshing, setRefreshing] = useState(false);
  const manualRefresh = useRef<() => void>(() => {});
  const [activeAction, setActiveAction] = useState<"match-complete" | "match-setup" | null>(null);
  const [actionError, setActionError] = useState<string>();
  const refreshController = useRef<AbortController | null>(null);
  const ratingEpoch = useRef(0);
  const matchState = useRef<string | undefined>(undefined);
  const [state, setState] = useState<PanelState>(() => ({
    info: empty(),
    live: empty(),
    rating: empty(),
    lastUpdated: undefined,
    loading: matchId !== undefined && !paused,
    inProgress: false,
  }));
  const activeMatchIdRef = useRef(matchId);
  activeMatchIdRef.current = matchId;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    matchState.current = undefined;
    refreshController.current?.abort();
    refreshController.current = null;
    setActiveAction(null);
    setActionError(undefined);
    setState({
      info: empty(),
      live: empty(),
      rating: empty(),
      lastUpdated: undefined,
      loading: matchId !== undefined && !pausedRef.current,
      inProgress: false,
    });
  }, [matchId]);

  useEffect(() => () => refreshController.current?.abort(), []);

  const runRatingAction = async (task: "match-complete" | "match-setup") => {
    const id = activeMatchIdRef.current;
    if (id === undefined || refreshController.current) return;
    const controller = new AbortController();
    refreshController.current = controller;
    ratingEpoch.current++;
    setActiveAction(task);
    setActionError(undefined);
    try {
      await postAutoEvent(id, controller.signal, task);
      const rating = await fetchRatingState(id, controller.signal);
      if (!controller.signal.aborted && activeMatchIdRef.current === id) {
        setState((previous) => ({ ...previous, rating: { data: rating, error: undefined } }));
      }
    } catch (error) {
      if (!controller.signal.aborted && activeMatchIdRef.current === id) {
        const label = task === "match-complete" ? "Refresh till now" : "Setup PAR and Quality";
        setActionError(`${label} failed: ${error instanceof Error ? error.message : "Request failed"}`);
      }
    } finally {
      if (refreshController.current === controller) {
        ratingEpoch.current++;
        refreshController.current = null;
        setActiveAction(null);
      }
    }
  };

  useEffect(() => {
    if (paused) {
      setState((prev) => (prev.loading ? { ...prev, loading: false } : prev));
    } else if (matchId !== undefined) {
      setState((prev) => (prev.lastUpdated === undefined && !prev.loading ? { ...prev, loading: true } : prev));
    }
  }, [paused, matchId]);

  useEffect(() => {
    setRefreshing(false);
    if (matchId === undefined) return;
    let inFlight = false;
    let controller: AbortController | undefined;
    let poller: ReturnType<typeof createPoller> | undefined;

    const stopPolling = () => {
      controller?.abort();
      poller?.stop();
      controller = undefined;
      poller = undefined;
      inFlight = false;
      setRefreshing(false);
    };

    const startPolling = () => {
      if (document.hidden || poller) return;
      const currentController = new AbortController();
      controller = currentController;
      poller = createPoller({
        fetchData: async () => {
          inFlight = true;
          setRefreshing(true);
          const epoch = ratingEpoch.current;
          const [info, live, rating] = await Promise.allSettled([
            fetchInfo(matchId, currentController.signal),
            fetchLivescore(matchId, currentController.signal),
            fetchRatingState(matchId, currentController.signal),
          ]);
          if (currentController.signal.aborted || activeMatchIdRef.current !== matchId) return;
          const infoState = info.status === "fulfilled" ? info.value.matchInfo?.state : undefined;
          const liveState = live.status === "fulfilled" ? live.value.miniscore?.matchScoreDetails?.state : undefined;
          matchState.current = infoState ?? liveState ?? matchState.current;
          const inProgress = matchState.current?.toLowerCase().replace(/\s/g, "") === "inprogress";
          setState((previous) => ({
            info: settle(previous.info, info),
            live: settle(previous.live, live),
            rating: epoch === ratingEpoch.current ? settle(previous.rating, rating) : previous.rating,
            lastUpdated: Date.now(),
            loading: false,
            inProgress,
          }));
          inFlight = false;
          setRefreshing(false);
          if (paused || !inProgress) poller?.stop();
        },
        isHidden: () => document.hidden,
        refreshMs: REFRESH_MS,
      });
      void poller.tick();
    };

    const onVisibilityChange = () => {
      if (document.hidden) stopPolling();
      else if (!paused) startPolling();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    manualRefresh.current = () => {
      if (inFlight) return;
      stopPolling();
      startPolling();
    };
    if (!paused) startPolling();

    return () => {
      manualRefresh.current = () => {};
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [matchId, paused]);

  return {
    ...state,
    refreshing,
    refresh: () => manualRefresh.current(),
    activeAction,
    actionError,
    refreshTillNow: () => runRatingAction("match-complete"),
    setupParAndQuality: () => runRatingAction("match-setup"),
  };
}
