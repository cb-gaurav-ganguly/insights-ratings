import { useEffect, useRef, useState } from "react";
import { fetchRatingState, postAutoEvent } from "../api";
import { isArchivedRatings } from "../ratingSource";
import { REFRESH_MS } from "../poller";
import type { RatingStateResponse } from "../types";

export default function MatchParStatus({ matchId, refresh }: { matchId: number; refresh: number }) {
  const [rating, setRating] = useState<RatingStateResponse | null>();
  const [error, setError] = useState<string>();
  const [posting, setPosting] = useState(false);
  const [requested, setRequested] = useState(false);
  const [retry, setRetry] = useState(0);
  const action = useRef<AbortController | null>(null);

  useEffect(() => () => action.current?.abort(), [matchId]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const next = await fetchRatingState(matchId, controller.signal);
        if (controller.signal.aborted) return;
        setRating(next);
        setError(undefined);
        if (requested && !next?.par && !isArchivedRatings(next)) {
          timer = setTimeout(load, REFRESH_MS);
        } else {
          setRequested(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError("Could not check PAR. Try again.");
          if (requested) timer = setTimeout(load, REFRESH_MS);
        }
      }
    };
    void load();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [matchId, refresh, retry, requested]);

  const setup = async () => {
    if (action.current || requested) return;
    const controller = new AbortController();
    action.current = controller;
    setPosting(true);
    setError(undefined);
    try {
      await postAutoEvent(matchId, controller.signal, "match-setup");
      if (!controller.signal.aborted) setRequested(true);
    } catch {
      if (!controller.signal.aborted) setError("PAR setup failed. Try again.");
    } finally {
      if (!controller.signal.aborted) setPosting(false);
      if (action.current === controller) action.current = null;
    }
  };

  const archived = isArchivedRatings(rating);
  let label = "PAR not set up";
  if (rating?.par) label = "PAR calculated";
  else if (archived) label = "PAR unavailable (archived)";
  else if (requested) label = "PAR setup requested…";
  else if (rating === undefined) label = error ? "PAR status unavailable" : "Checking PAR…";

  return (
    <div className="listed-par" role="group" aria-label={`PAR for match ${matchId}`}>
      <span className={`small ${rating?.par ? "listed-par-ready" : "muted"}`} role="status">{label}</span>
      {rating !== undefined && !rating?.par && !archived && <button
        className="btn btn-sm" type="button" onClick={setup} disabled={posting || requested}
      >{posting ? "Setting up…" : requested ? "Setup requested" : "Setup PAR"}</button>}
      {error && <>
        <span className="listed-par-error small" role="alert">{error}</span>
        <button className="btn btn-sm ghost" type="button" onClick={() => setRetry((n) => n + 1)}>Recheck PAR</button>
      </>}
    </div>
  );
}
