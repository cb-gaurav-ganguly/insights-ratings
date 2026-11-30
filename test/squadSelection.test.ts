import test from "node:test";
import assert from "node:assert/strict";
import { selectSquadPlayers } from "../src/squadSelection.ts";
import type { InfoPlayer } from "../src/types.ts";

test("shows the whole pre-match squad when only captain and keeper are confirmed", () => {
  const squad: InfoPlayer[] = [
    { id: 1, name: "Captain", substitute: false },
    { id: 2, name: "Keeper", substitute: false },
    { id: 3, name: "Player three", substitute: true },
    { id: 4, name: "Player four", substitute: true },
  ];
  assert.deepEqual(selectSquadPlayers(squad, {}), squad);
});

test("shows the confirmed XI and rated replacements once eleven players are named", () => {
  const eleven: InfoPlayer[] = Array.from({ length: 11 }, (_, i) => ({ id: i + 1, name: `Player ${i + 1}`, substitute: false }));
  const bench: InfoPlayer[] = [
    { id: 12, name: "Unused substitute", substitute: true },
    { id: 13, name: "Rated replacement", substitute: true },
  ];
  const ratings = { "13": { status: "RATED", rating: 6, score: 0, components: null, updatedByEventId: "event" } };
  assert.deepEqual(selectSquadPlayers([...eleven, ...bench], ratings), [...eleven, bench[1]]);
});
