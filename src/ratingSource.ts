import type { RatingStateResponse } from "./types";

// Emerald keeps PAR only in Redis. Once a finished match leaves Redis, ratings come from the
// MariaDB archive and par is null, so ratings without PAR mean an archived match.
export function isArchivedRatings(state: RatingStateResponse | null | undefined): boolean {
  return Boolean(state && state.par === null && state.ratings);
}
