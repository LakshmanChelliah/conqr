import { Meeple } from "@/components/meeple";
import { isOut, playerName } from "@/components/player-strip";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { describeMission } from "@/lib/mission-client";
import { seatColor } from "@/lib/player-colors";
import type { RoomSnapshot } from "@/types/game-room";

/** Final table: finishing order, what each seat got up to, and the missions they were hiding. */
export function PostMatchDebrief({ snapshot }: { snapshot: RoomSnapshot }) {
  const { matchStats: stats, missionsReveal, players, gameRules, standings } = snapshot;
  const order = standings?.length ? standings.map((s) => s.playerIndex) : players.map((p) => p.playerIndex);
  const name = (i: number) => playerName(players, i);
  const showMissions = gameRules?.winCondition === "missions";
  const big = stats?.biggestBattle;

  return (
    <div className="flex flex-col gap-5">
      <table className="w-full border-separate border-spacing-y-1.5 text-left">
        <thead className="text-sm text-ink-faint">
          <tr>
            <th className="pl-3 font-bold">Finish</th>
            {stats && (
              <>
                <th className="px-2 text-right font-bold">Captures</th>
                <th className="px-2 text-right font-bold">Battles</th>
                <th className="pl-2 pr-3 text-right font-bold">Lost</th>
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {order.map((i, rank) => {
            const p = players[i];
            if (!p) return null;
            const mission = showMissions ? missionsReveal?.find((m) => m.playerIndex === i)?.mission : undefined;
            const cell = "bg-card-muted px-2 text-right font-extrabold tabular-nums text-ink-strong";
            return (
              <tr key={i}>
                <td className="rounded-l-2xl bg-card-muted py-1.5 pl-3 pr-1 last:rounded-r-2xl">
                  <span className="flex items-center gap-2.5">
                    <span className="font-display w-4 text-xl text-ink-strong">{rank + 1}</span>
                    <Meeple color={seatColor(p.colorIndex)} fallen={isOut(p)} className="h-9 w-9" />
                    <span className="min-w-0">
                      <span className="block break-words font-extrabold leading-tight text-ink-strong">{name(i)}</span>
                      {mission && <span className="block text-sm leading-snug text-ink-faint">{describeMission(mission, name)}</span>}
                    </span>
                  </span>
                </td>
                {stats && (
                  <>
                    <td className={cell}>{stats.capturesByPlayer[i] ?? 0}</td>
                    <td className={cell}>{stats.battlesByPlayer[i] ?? 0}</td>
                    <td className={`${cell} rounded-r-2xl pr-3`}>
                      {(stats.attackerLossesByPlayer[i] ?? 0) + (stats.defenderLossesByPlayer[i] ?? 0)}
                    </td>
                  </>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {big && big.combinedLosses > 0 && (
        <p>
          <span className="font-extrabold text-ink-strong">Biggest battle:</span> {name(big.attackerIndex)} attacked{" "}
          {TERRITORY_BY_ID[big.toTerritoryId]?.name ?? big.toTerritoryId}
          {big.defenderIndex >= 0 ? `, held by ${name(big.defenderIndex)}` : ""}. {big.combinedLosses} armies fell.
        </p>
      )}
    </div>
  );
}
