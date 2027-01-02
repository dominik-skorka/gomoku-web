import { clsx } from "clsx";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { requestMove } from "./api/client";
import { AboutDialog } from "./components/AboutDialog";
import { AppearanceMenu } from "./components/AppearanceMenu";
import { Board, type PaintedStone } from "./components/Board";
import { Controls } from "./components/Controls";
import { DefragPanel } from "./components/DefragPanel";
import { LanguageMenu } from "./components/LanguageMenu";
import { LevelSettingsDialog } from "./components/LevelSettingsDialog";
import { ModeSwitch } from "./components/ModeSwitch";
import { MoveList } from "./components/MoveList";
import { FIRST, MoveNav } from "./components/MoveNav";
import { NewGameDialog } from "./components/NewGameDialog";
import { NewVersion } from "./components/NewVersion";
import { PlayerBar } from "./components/PlayerBar";
import { ReportDialog } from "./components/ReportDialog";
import { ResignDialog } from "./components/ResignDialog";
import { ResultDialog } from "./components/ResultDialog";
import { SiteVersion } from "./components/SiteVersion";
import { Button, Card, DOUBLE_CLICK_MS, linkClass, NewTabIcon } from "./components/ui";
import { COLORS, type DefragAction, kindAt } from "./defrag/defrag";
import { useDefrag, useIdle } from "./defrag/useDefrag";
import { hintLevel, levelOf, serverOf } from "./game/levels";
import { GAME_MODES, type GameMode, gameModeOf } from "./game/modes";
import { type LoadProblem, readRecording, recordingName, toRecording } from "./game/recording";
import { BLACK, type Cell, type Grid, WHITE } from "./game/rules";
import {
  canResign,
  canUndo,
  type GameSettings,
  inProgress,
  isHumanTurn,
  migrateSettings,
  type Outcome,
  replay,
  type SideSettings,
  sideToMove,
  TIC_TAC_TOE_SETTINGS,
} from "./game/state";
import { useGame } from "./game/useGame";
import { AUTHOR } from "./lib/about";
import { fixBoardLook, useBoardLook } from "./lib/boardLook";
import { config } from "./lib/config";
import { openGameFile, saveGameFile } from "./lib/gameFile";
import { t, useLanguage } from "./lib/i18n";
import { loadProblemText, statusText } from "./lib/status";
import { useTheme } from "./lib/theme";

const footerLink = `${linkClass} inline-flex min-h-6 items-center gap-1 hover:text-fg`;

/** Time to see the last move and the winning line before the result covers them. */
const RESULT_DELAY_MS = 800;

const SETTINGS_KEYS = { gomoku: "gomoku.settings", tictactoe: "gomoku.settings.tictactoe" } as const;
const MODE_KEY = "gomoku.mode";

function loadMode(): GameMode {
  try {
    const saved = localStorage.getItem(MODE_KEY);
    return GAME_MODES.find((m) => m === saved) ?? "gomoku";
  } catch {
    // storage blocked
    return "gomoku";
  }
}

/** Tic-tac-toe is always drawn with X and O; gomoku as the player chose. */
const lookOf = (mode: GameMode) => (mode === "tictactoe" ? "grid" : null);

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // storage blocked: the choice lasts for this page only
  }
}

/** What was saved by "New game", or null. */
function savedSettings(mode: GameMode): unknown {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEYS[mode]) ?? "null");
  } catch {
    // storage blocked or unreadable: the defaults
    return null;
  }
}

/** The saved players of tic-tac-toe; its board and its levels are fixed. */
function loadTicTacToe(): GameSettings {
  const saved = savedSettings("tictactoe");
  if (saved === null) return TIC_TAC_TOE_SETTINGS;
  const { black, white } = migrateSettings(saved);
  const side = ({ kind, preset }: SideSettings) => ({ kind, preset: levelOf("tictactoe", preset).id });
  return { ...TIC_TAC_TOE_SETTINGS, black: side(black), white: side(white) };
}

function GearIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

/** Focus the visible New game button (phone and desktop layouts each have one). */
function focusNewGame() {
  Array.from(document.querySelectorAll<HTMLElement>("[data-new-game]"))
    .find((el) => el.offsetParent !== null)
    ?.focus();
}

/** `script`: the path of the script that runs this page (see `NewVersion`). */
export function App({ script }: { script: string }) {
  useLanguage();
  const [initial] = useState(() => ({ gomoku: migrateSettings(savedSettings("gomoku")), tictactoe: loadTicTacToe() }));
  const [initialMode] = useState(() => {
    const saved = loadMode();
    // The first rendering already has the look of its mode.
    fixBoardLook(lookOf(saved));
    return saved;
  });
  const {
    mode,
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
  } = useGame(initial, initialMode);
  useEffect(() => save(MODE_KEY, mode), [mode]);
  // Before the browser paints: the board never shows in the look of the other mode.
  useLayoutEffect(() => fixBoardLook(lookOf(mode)), [mode]);
  const [resignOpen, setResignOpen] = useState(false);
  // Position on view: null follows the game; a number shows the board after
  // that many moves without changing the game (D6: view only).  Each mode
  // keeps its own while the other is on view.
  const [views, setViews] = useState({
    gomoku: { gameId: games.gomoku.gameId, ply: null as number | null },
    tictactoe: { gameId: games.tictactoe.gameId, ply: null as number | null },
  });
  const viewPly = views[mode].ply;
  const setViewPly = useCallback(
    (ply: number | null) => setViews((all) => ({ ...all, [mode]: { ...all[mode], ply } })),
    [mode],
  );
  const total = state.moves.length;
  const shownPly = viewPly === null ? total : Math.min(viewPly, total);
  const viewing = shownPly < total;
  const goTo = useCallback((ply: number) => setViewPly(ply >= total ? null : Math.max(0, ply)), [total, setViewPly]);
  const { choice, choose } = useTheme();
  useBoardLook();
  const [dialog, setDialog] = useState<"new" | "playOn" | null>(null);
  const dialogOpen = dialog !== null;
  // What New game offers: the last game started there, not one loaded since.
  const [chosen, setChosen] = useState<Readonly<Record<GameMode, GameSettings>>>(initial);
  const fileInput = useRef<HTMLInputElement>(null);
  const [loadNote, setLoadNote] = useState<LoadProblem | "busy" | "busyOther" | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [about, setAbout] = useState<"about" | "report" | null>(null);
  const [hint, setHint] = useState<{ grid: Grid; cell: Cell } | null>(null);
  const [hintLoading, setHintLoading] = useState(false);

  // The result of a game that ended here.  Not of a loaded one: its result
  // belongs to its last move, and a window would stop whoever steps through it.
  const [resultDue, setResultDue] = useState(false);
  // An open dialog hides the page, and so its status line, from screen readers.
  const [resultHeard, setResultHeard] = useState(true);
  const { outcome, replay: fromFile } = state;
  // Back in a finished game: its result was already shown.
  const announced = useRef(new WeakSet<Outcome>());
  useEffect(() => {
    setResultDue(false);
    if (outcome === null || fromFile !== null || announced.current.has(outcome)) return;
    setResultHeard(document.querySelector("dialog[open]") === null);
    const timer = setTimeout(() => {
      announced.current.add(outcome);
      setResultDue(true);
    }, RESULT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [outcome, fromFile]);
  // It waits for a dialog that was open when the game ended.
  const resultOpen = resultDue && !dialogOpen && !settingsOpen && !resignOpen && about === null;

  // Easter egg (#120): left idle on the start screen, the board becomes a
  // disk being defragmented.  An open dialog counts as activity; a new game
  // ends it for good.  It never touches the game state.
  const [defrag, dispatchDefrag] = useDefrag();
  useIdle(
    config.idleDefragSeconds * 1000,
    mode === "gomoku" && !state.started && defrag === null && !dialogOpen && !settingsOpen && about === null,
    () => dispatchDefrag({ type: "start", size: state.settings.size }),
  );
  // Exit and OK remove the window with the focused button: hand focus to the
  // New game button.
  const defragAction = useCallback(
    (action: DefragAction) => {
      dispatchDefrag(action);
      if (action.type === "exit" || action.type === "ok") focusNewGame();
    },
    [dispatchDefrag],
  );
  const paint = useMemo<PaintedStone[] | null>(() => {
    if (!defrag) return null;
    return defrag.disk.cells.map((_, i) => {
      const kind = kindAt(defrag.disk, i);
      return { fill: COLORS[kind], kind, mark: kind === "unmovable" };
    });
  }, [defrag]);

  const humanTurn = isHumanTurn(state);
  const side = sideToMove(state);
  const shownGrid = useMemo(
    () => (viewing ? replay(state.settings, state.moves.slice(0, shownPly)) : state.grid),
    [viewing, state.settings, state.moves, shownPly, state.grid],
  );
  const last = state.moves[shownPly - 1] ?? null;
  // A loaded game keeps its result for the last move.
  const barState = state.replay !== null && viewing ? { ...state, outcome: null } : state;
  const bar = { state: barState, engine, onRetry: retry, onChangePlayers: () => setDialog("playOn") };
  const winLine = !viewing && state.outcome?.kind === "win" ? state.outcome.line : null;

  // A new game (or going on with a loaded one) returns to the live position;
  // a loaded game opens at its first move.
  const loaded = state.replay !== null;
  // Set while rendering, not in an effect: that would first show (and read
  // out) the end of a loaded game.
  if (views[mode].gameId !== state.gameId) {
    setViews({ ...views, [mode]: { gameId: state.gameId, ply: loaded ? FIRST : null } });
  }
  // Playing on removes the button that opened its dialog, so the closed dialog
  // cannot give the focus back.
  const playedOn = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once the game goes on
  useEffect(() => {
    if (playedOn.current) focusNewGame();
    playedOn.current = false;
  }, [state.gameId]);
  // What was said about loading holds until a game starts, ends or is loaded.
  const playing = inProgress(state);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset on these changes only
  useEffect(() => {
    setLoadNote(null);
  }, [state.gameId, playing]);
  // Undo is offered only on the live position (from several moves back it is
  // unclear where it leads), and it always returns there: a view position
  // left behind would come back as the game catches up with it (#130).
  const undoLive = useCallback(() => {
    setViewPly(null);
    undo();
  }, [undo, setViewPly]);

  const onMode = (next: GameMode) => {
    dispatchDefrag({ type: "exit" });
    switchMode(next);
  };

  // Home / ← / → / End anywhere but on the board (whose arrows move its cursor)
  // or in a dialog.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as Element | null;
      if (target?.closest("[role=application], dialog, input, textarea, select")) return;
      const to = { Home: FIRST, ArrowLeft: shownPly - 1, ArrowRight: shownPly + 1, End: total }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      goTo(to);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shownPly, total, goTo]);

  // A hint is only valid for the position it was asked for.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset whenever the position changes
  useEffect(() => {
    setHint(null);
  }, [state.moves.length, state.gameId]);

  const startGame = useCallback(
    (settings: GameSettings) => {
      save(SETTINGS_KEYS[mode], JSON.stringify(settings));
      dispatchDefrag({ type: "exit" });
      setChosen((all) => ({ ...all, [mode]: settings }));
      newGame(settings);
      setDialog(null);
    },
    [mode, newGame, dispatchDefrag],
  );

  // The same players with the other colours.  "New game" keeps offering what was chosen there.
  const rematchAt = useRef(Number.NEGATIVE_INFINITY);
  const rematch = () => {
    rematchAt.current = performance.now();
    const { black, white } = state.settings;
    newGame({ ...state.settings, black: white, white: black });
  };

  // "Rematch" uncovers the board: the second click of a double click must not play there.
  const playCell = (cell: Cell) => {
    if (performance.now() - rematchAt.current > DOUBLE_CLICK_MS) play(cell);
  };

  const loadFile = useCallback(
    async (file: File) => {
      const read = await readRecording(file);
      if ("problem" in read) {
        setLoadNote(read.problem);
        return;
      }
      const other = gameModeOf(read.game.settings);
      if (other !== mode && inProgress(games[other])) {
        setLoadNote("busyOther");
        return;
      }
      setLoadNote(null);
      dispatchDefrag({ type: "exit" });
      load(read.game);
    },
    [mode, games, load, dispatchDefrag],
  );

  const chooseFile = async () => {
    const file = await openGameFile(fileInput.current);
    if (file) await loadFile(file);
  };

  const askHint = useCallback(async () => {
    setHintLoading(true);
    try {
      const preset = hintLevel(mode);
      const move = await requestMove({
        apiBase: serverOf(preset).base,
        grid: state.grid,
        winLength: state.settings.winLength,
        sideToMove: side,
        brain: preset.brain,
        overrides: preset.overrides,
      });
      setHint({ grid: state.grid, cell: move.cell });
    } catch {
      // A failed hint is not worth an error banner.
    } finally {
      setHintLoading(false);
    }
  }, [mode, state.grid, state.settings.winLength, side]);
  // One that comes late belongs to another position, perhaps of the other mode.
  const hintCell = !viewing && hint?.grid === state.grid ? hint.cell : null;

  const controls = {
    state,
    canUndo: canUndo(state) && !viewing,
    canHint: humanTurn && !hintLoading && !viewing,
    canResign: canResign(state),
    paused,
    speed,
    onNewGame: () => setDialog("new"),
    onUndo: undoLive,
    onHint: askHint,
    onResign: () => setResignOpen(true),
    onTogglePause: togglePause,
    onStep: step,
    onSpeed: setSpeed,
    onSave: () => void saveGameFile(recordingName(state.startedAt), toRecording(state)),
    onLoad: () => (playing ? setLoadNote("busy") : void chooseFile()),
    onPlayOn: () => setDialog("playOn"),
    loadNote:
      loadNote === "busy"
        ? t.loadBusy
        : loadNote === "busyOther"
          ? t.loadBusyOther
          : loadNote && loadProblemText(loadNote),
  };

  return (
    <div className="flex min-h-dvh flex-col pb-[env(safe-area-inset-bottom)]">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-4 sm:pt-6">
        <div className="flex items-baseline gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight">Gomoku</h1>
          <span className="hidden text-sm text-muted sm:inline">
            {mode === "tictactoe" ? t.taglineThree : t.tagline}
          </span>
        </div>
        <div className="relative flex items-center gap-1">
          <LanguageMenu />
          <Button
            variant="ghost"
            icon
            onClick={() => setSettingsOpen(true)}
            title={t.levelSettings}
            aria-label={t.levelSettings}
          >
            <GearIcon />
          </Button>
          <AppearanceMenu theme={choice} onTheme={choose} lookNote={mode === "tictactoe" ? t.boardFixed : null} />
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-4 px-4 py-4 sm:gap-6 sm:py-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <section className="flex min-w-0 flex-col items-center gap-3">
          {/* What happens next, for screen readers; the player bars show it visually. */}
          <p className="sr-only" aria-live="polite" data-testid="game-status">
            {statusText(barState, engine)}
          </p>
          {/* Chess-style: White's bar above the board, Black's below, each with its clock. */}
          <div className="flex w-full min-w-[min(100%,16rem)] max-w-[min(100%,calc(100dvh-20.5rem))] flex-col gap-2 lg:max-w-[min(100%,calc(100dvh-22.5rem))]">
            <ModeSwitch mode={mode} onMode={onMode} />
            <PlayerBar {...bar} player={WHITE} />
            <div className="relative aspect-square w-full rounded-[1.25rem] shadow-[var(--shadow)]">
              <Board
                // A loaded board can be smaller than the last: do not keep a cursor outside it.
                key={shownGrid.length}
                grid={shownGrid}
                turn={humanTurn && !viewing ? side : null}
                last={last}
                winLine={winLine}
                hint={hintCell}
                onPlay={playCell}
                // Else the page seems to hang for who clicks the board first.
                onStart={state.started ? null : controls.onNewGame}
                paint={paint}
              />
            </div>
            {defrag ? <DefragPanel defrag={defrag} dispatch={defragAction} /> : <PlayerBar {...bar} player={BLACK} />}
          </div>
          {/* Phone/tablet: navigation right under the board; desktop: above the move list. */}
          <div className="w-full lg:hidden">
            <MoveNav ply={shownPly} total={total} onGo={goTo} />
          </div>
          <div className="w-full lg:hidden">
            <Controls {...controls} />
          </div>
        </section>

        <aside className="flex flex-col gap-4">
          <Card className="hidden flex-col gap-4 lg:flex">
            <Controls {...controls} wide />
          </Card>
          {/* Phones: the card holds only the move list, so hide it while empty. */}
          <Card className={clsx("flex-col gap-3", total > 0 ? "flex" : "hidden lg:flex")}>
            <div className="hidden lg:block">
              <MoveNav ply={shownPly} total={total} onGo={goTo} />
            </div>
            <MoveList moves={state.moves} viewPly={shownPly} onGo={goTo} />
          </Card>
        </aside>
      </main>

      {/* As high as one line and its padding: the wide layout fills the window exactly. */}
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 px-4 pb-2 text-xs text-muted">
        <button type="button" aria-haspopup="dialog" onClick={() => setAbout("about")} className={footerLink}>
          {t.aboutTitle}
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => setAbout("report")} className={footerLink}>
          {t.report}
        </button>
        <span className="inline-flex items-center gap-1">
          {t.author}:
          <a href={AUTHOR.linkedIn} target="_blank" rel="noreferrer" title="LinkedIn" className={footerLink}>
            {AUTHOR.name} <NewTabIcon />
          </a>
        </span>
        {/* The last one, so that on a phone it is what moves to a second line. */}
        <span className="inline-flex min-h-6 items-center gap-1 tabular-nums sm:ml-auto">
          <SiteVersion />
        </span>
      </footer>

      <NewVersion script={script} hasGame={GAME_MODES.some((m) => games[m].moves.length > 0)} onLater={focusNewGame} />

      <ResignDialog
        open={resignOpen}
        onResign={() => {
          resign();
          setResignOpen(false);
        }}
        onClose={() => setResignOpen(false)}
      />

      {/* Before "New game": it has to close, and give the focus back, before that opens. */}
      <ResultDialog
        open={resultOpen}
        heard={resultHeard}
        state={state}
        onRematch={rematch}
        onNewGame={() => {
          setResultDue(false);
          setDialog("new");
        }}
        onClose={() => {
          setResultDue(false);
          setViewPly(null);
        }}
      />

      <AboutDialog open={about === "about"} onClose={() => setAbout(null)} />

      <ReportDialog open={about === "report"} onClose={() => setAbout(null)} />

      <LevelSettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />

      <NewGameDialog
        open={dialogOpen}
        playOn={dialog === "playOn"}
        filePlayers={{
          black: state.replay?.black ?? state.settings.black.file?.source,
          white: state.replay?.white ?? state.settings.white.file?.source,
        }}
        initial={dialog === "playOn" ? state.settings : chosen[mode]}
        onStart={(settings) => {
          if (dialog !== "playOn") return startGame(settings);
          playedOn.current = true;
          (loaded ? playOn : changePlayers)(settings.black, settings.white);
          setDialog(null);
        }}
        onClose={() => setDialog(null)}
      />

      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        data-testid="game-file"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Cleared, so choosing the same file again counts as a change.
          e.target.value = "";
          if (file) void loadFile(file);
        }}
      />
    </div>
  );
}
