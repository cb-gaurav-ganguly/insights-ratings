import type { InfoPlayer, PlayerRating } from "./types";

export function selectSquadPlayers(squad: InfoPlayer[], players: Record<string, PlayerRating>): InfoPlayer[] {
  const confirmedXI = squad.filter((p) => !p.substitute).length >= 11;
  return confirmedXI ? squad.filter((p) => !p.substitute || players[String(p.id)]) : squad;
}
