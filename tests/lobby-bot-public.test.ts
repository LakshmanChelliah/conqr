/**
 * Regression: lobby snapshots must expose isBot so quickmatch / roster UI
 * can tell bots from humans (#9).
 */
import { describe, expect, it } from "vitest";
import { lobbyRowToPlayerPublic } from "../party/lobby-public";
import type { LobbyRow } from "../party/risk-engine";

describe("lobbyRowToPlayerPublic", () => {
  it("includes isBot + botDifficulty for bot seats", () => {
    const row: LobbyRow = {
      connectionId: "bot:test",
      connectedAt: 1,
      displayName: "CPU Alpha",
      colorIndex: 2,
      profileApplied: true,
      isBot: true,
      botDifficulty: "veteran",
    };
    const pub = lobbyRowToPlayerPublic(row, 1);
    expect(pub.isBot).toBe(true);
    expect(pub.botDifficulty).toBe("veteran");
    expect(pub.displayName).toBe("CPU Alpha");
    expect(pub.playerIndex).toBe(1);
  });

  it("omits isBot for human seats", () => {
    const row: LobbyRow = {
      connectionId: "human-1",
      connectedAt: 1,
      displayName: "Commander",
      colorIndex: 0,
      profileApplied: true,
    };
    const pub = lobbyRowToPlayerPublic(row, 0);
    expect(pub.isBot).toBeUndefined();
    expect(pub.botDifficulty).toBeUndefined();
  });

  it("defaults botDifficulty to recruit when missing", () => {
    const row: LobbyRow = {
      connectionId: "bot:legacy",
      connectedAt: 1,
      displayName: "CPU Bravo",
      colorIndex: 1,
      profileApplied: true,
      isBot: true,
    };
    const pub = lobbyRowToPlayerPublic(row, 0);
    expect(pub.isBot).toBe(true);
    expect(pub.botDifficulty).toBe("recruit");
  });
});
