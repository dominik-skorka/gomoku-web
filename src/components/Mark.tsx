import { BLACK, type Player } from "../game/rules";

/** X (Black) or O (White) around a point, as plain SVG shapes. */
export function Mark({
  player,
  cx,
  cy,
  r = 0.28,
  width = 0.13,
  opacity,
  testId,
}: {
  player: Player;
  cx: number;
  cy: number;
  r?: number;
  width?: number;
  opacity?: number;
  testId?: string;
}) {
  const d = r * 0.86; // the corners of X reach as far out as O
  const common = { fill: "none", strokeWidth: width, opacity, "data-testid": testId };
  return player === BLACK ? (
    <path
      {...common}
      data-mark="x"
      stroke="var(--mark-x)"
      strokeLinecap="round"
      d={`M${cx - d} ${cy - d}L${cx + d} ${cy + d}M${cx + d} ${cy - d}L${cx - d} ${cy + d}`}
    />
  ) : (
    <circle {...common} data-mark="o" stroke="var(--mark-o)" cx={cx} cy={cy} r={r} />
  );
}
