import { useCallback, useEffect, useReducer, useState } from "react";
import { ApiError, requestMove } from "../api/client";
import { gamesReducer, initialGames } from "./games";
import { engineOf, serverOf } from "./levels";
import type { GameMode } from "./modes";
import { enginePlayer } from "./recording";
import type { Cell } from "./rules";
import {
  type GameSettings,
  HUMAN_PLAYER,
  isEngineTurn,
  type LoadedGame,
  modeOf,
  type SideSettings,
  sideSettings,
  sideToMove,
} from "./state";

export type EngineStatus =
  | { kind: "idle" }
  | { kind: "paused" }
  | { kind: "thinking"; since: number }
  | { kind: "error"; error: ApiError; retryAt?: number };

/** Pause between engine moves in engine vs engine, so a game can be followed. */
export const SPEEDS = [0, 500, 1500] as const;
export type Speed = (typeof SPEEDS)[number];

/** How a game of two engines goes on: paused, and how many moves it may still make then. */
interface Flow {
  readonly paused: boolean;
  readonly steps: number;
}
const FLOWING: Flow = { paused: false, steps: 0 };

/**
 * The games (one per mode, `games.ts`) plus the engine loop of the one on view: whenever an engine plays the side to
 * move, ask its level's server (`POST /v1/move`) for its move.  A new game or an undo aborts the
 * request in flight (and the reducer drops any reply that still arrives).
 * So does a change of the mode; back in the game, its engine is asked anew.
 *
 * Engine vs engine plays itself; it can be paused, advanced one move at a
 * time (`step`) and slowed down (`speed`).
 */
export function useGame(initial: Readonly<Record<GameMode, GameSettings>>, initialMode: GameMode) {
  const [all, dispatch] = useReducer(gamesReducer, null, () => initialGames(initial, initialMode, Date.now()));
  const { mode, games } = all;
  const state = games[mode];
  const [engine, setEngine] = useState<EngineStatus>({ kind: "idle" });
  const [attempt, setAttempt] = useState(0);
  const [flows, setFlows] = useState<Readonly<Record<GameMode, Flow>>>({ gomoku: FLOWING, tictactoe: FLOWING });
  const { paused, steps } = flows[mode];
  const setFlow = useCallback(
    (change: (f: Flow) => Flow) => setFlows((all) => ({ ...all, [mode]: change(all[mode]) })),
    [mode],
  );
  const [speed, setSpeed] = useState<Speed>(500);

  const engineTurn = isEngineTurn(state);
  const { gameId, grid } = state;
  const ply = state.moves.length;
  const side = sideToMove(state);
  const { preset: presetId, file } = sideSettings(state.settings, side);
  const selfPlay = modeOf(state.settings) === "engine-engine";
  const held = selfPlay && paused && steps === 0;
  // Delay only between engine moves of a self-play game, never before the first.
  const delay = selfPlay && ply > 0 && !paused ? speed : 0;

  // biome-ignore lint/correctness/useExhaustiveDependencies: `attempt` re-runs the request on retry; `grid` and `side` follow `ply`
  useEffect(() => {
    if (!engineTurn) {
      setEngine({ kind: "idle" });
      return;
    }
    if (held) {
      setEngine({ kind: "paused" });
      return;
    }
    const controller = new AbortController();
    const preset = engineOf({ preset: presetId, file });
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      setEngine({ kind: "thinking", since: Date.now() });
      requestMove(
        { apiBase: serverOf(preset).base, grid, sideToMove: side, brain: preset.brain, overrides: preset.overrides },
        controller.signal,
      )
        .then((move) => {
          if (paused) setFlow((f) => ({ ...f, steps: Math.max(0, f.steps - 1) }));
          dispatch({
            type: "play",
            gameId,
            ply,
            cell: move.cell,
            player: enginePlayer(preset, move.played),
            thinkMs: move.elapsedMs,
            at: Date.now(),
          });
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          const error = err instanceof ApiError ? err : new ApiError("unavailable", undefined, String(err));
          // Rate limited: try again by itself once the server says it may.
          const wait = error.kind === "rate_limited" ? (error.retryAfterS ?? 10) : null;
          setEngine({ kind: "error", error, retryAt: wait === null ? undefined : Date.now() + wait * 1000 });
          if (wait !== null) retryTimer = setTimeout(() => setAttempt((n) => n + 1), wait * 1000);
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [engineTurn, gameId, ply, presetId, file, attempt, held, delay]);

  const play = useCallback(
    (cell: Cell) => dispatch({ type: "play", gameId, ply, cell, player: HUMAN_PLAYER, at: Date.now() }),
    [gameId, ply],
  );
  const newGame = useCallback(
    (settings: GameSettings) => {
      setFlow(() => FLOWING);
      dispatch({ type: "new", settings, at: Date.now() });
    },
    [setFlow],
  );
  const switchMode = useCallback((mode: GameMode) => dispatch({ type: "switch", mode, at: Date.now() }), []);
  /** Show a game from a file, in its mode; ignored while a game is being played there. */
  const load = useCallback((game: LoadedGame) => dispatch({ type: "load", game, at: Date.now() }), []);
  /** Go on with the loaded game on view. */
  const playOn = useCallback(
    (black: SideSettings, white: SideSettings) => {
      setFlow(() => FLOWING);
      dispatch({ type: "playOn", black, white, at: Date.now() });
    },
    [setFlow],
  );
  /** Go on with the game being played, with other players. */
  const changePlayers = useCallback(
    (black: SideSettings, white: SideSettings) => {
      setFlow((f) => ({ ...f, steps: 0 }));
      dispatch({ type: "changePlayers", black, white, at: Date.now() });
    },
    [setFlow],
  );
  const undo = useCallback(() => dispatch({ type: "undo", at: Date.now() }), []);
  const resign = useCallback(() => dispatch({ type: "resign", at: Date.now() }), []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const togglePause = useCallback(() => setFlow((f) => ({ paused: !f.paused, steps: 0 })), [setFlow]);
  const step = useCallback(() => setFlow((f) => ({ ...f, steps: Math.max(1, f.steps) })), [setFlow]);

  return {
    mode,
    /** The game of every mode; `state` is the one on view. */
    games,
    switchMode,
    state,
    engine,
    play,
    newGame,
    load,
    playOn,
    changePlayers,
    undo,
    resign,
    retry,
    paused,
    togglePause,
    step,
    speed,
    setSpeed,
  };
}
