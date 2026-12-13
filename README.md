# insights-ratings

A match panel that loads once for any match and refreshes every 5 seconds only while the match state is **In Progress**. It shows:

- **Mini scorecard**: innings scores, status, current batters and bowlers, run rates, recent balls and latest commentary. Source: `GET /m/mcenter/v1/{matchId}/livescore`.
- **PAR table**: the six PAR cells (innings × powerplay/middle/death), showing par strike rate, runs per over, balls per wicket and source level. Source: insights-emerald `GET /b/insights/v1/player-ratings?matchId={matchId}`.
- **Squads and ratings**: both squads from `GET /m/mcenter/v1/{matchId}/info`, joined with each player's rating, components, batting quality, `updatedByEventId` and, when emerald recorded it, the time of that event (`updatedAt`). Before eleven players are confirmed, the full squad is shown; afterward, the Playing XI and rated replacements are shown. A row briefly highlights when its `updatedByEventId` changes.

## Run

```sh
npm install
npm run dev
# open http://localhost:5173/?matchId=161212
```

The dev server proxies `/cb/*` to `https://cb-prod-api-lb.cricbuzz.com/`, because the API does not allow browser calls from localhost. For a deployed build, set `VITE_API_BASE` to a base URL that serves the same paths and allows CORS (or put the build behind the same proxy):

```sh
VITE_API_BASE=https://example.internal npm run build
```

## Behaviour

- The homepage has **Live**, **Recent**, and **Upcoming** tabs using `GET /m/matches/v1/live`, `GET /a/matches/v1/recent`, and `GET /a/matches/v1/upcoming`. All three group matches by series, and show category and match format (Test, ODI, T20) filters, scores and status. Both filters apply together. **Refresh matches** reloads the listing and PAR statuses. Opening a match's panel and returning via **Back to matches** or browser history preserves the tab, category and format. Tab switching cancels the previous request; arrow keys, Home, and End navigate the tabs. Browser Back/Forward, manual match ID entry and bookmarked URLs also work. Omitted zero runs and wickets display as `0`.
- Each visible match checks its PAR status through the player-ratings endpoint. Matches with missing PAR offer **Setup PAR**, which sends the same match-setup event as the panel without leaving the listing. After setup is accepted, the status checks every 30 seconds until PAR is available; an accepted request is not shown as calculated. Archived matches are labelled separately because their PAR is no longer available. Failed status checks show a retry action.
- Recurring polls run only for **In Progress** matches and stop when the state changes. Other states show a **Snapshot**. Polls start only after the previous refresh finishes. Hiding the page cancels in-flight requests; returning fetches once and resumes the timer only if the match is in progress. **Pause** stops polling.
- **Refresh till now** sends a `match-complete` event to `POST /b/insights/v1/autoevent` with `matchState: inprogress`, then reloads player ratings. The recalculation runs in the background; subsequent polls show its result.
- **Setup PAR and Quality** sends a `match-setup` event to `POST /b/insights/v1/autoevent` for the selected match. Setup runs in the background; subsequent polls show the PAR and quality data.
- If one endpoint fails, the panel keeps that endpoint's last good data and shows a warning. Polling continues if the last known match state is in progress.
- A `404` from the ratings endpoint means match-setup has not prepared PAR yet. The panel shows this as an empty state.
- Emerald keeps PAR only while a match is in Redis (live, and for a day after it finishes). Older matches return ratings from its MariaDB archive with `par: null`; the PAR table then says PAR is not available for archived matches, and the squads header shows "Archived" with the archive time instead of "Calculated".
- PAR rates are derived the same way as `matchperformance.DerivePAR` in insights-emerald.
- **Batting quality** comes from the ratings response's `battingQualities` map. `—` means the player has no stored batting quality (their rating uses the batting-position fallback); hover for the reason.
