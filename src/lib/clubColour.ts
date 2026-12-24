/**
 * The club's own colour on a page. It is never bent to suit the page: the text on it is dark or white, whichever reads
 * better. Only where neither can be read is the colour moved, by the smallest step that helps, and the settings page says so.
 */
export const DARK = "#17151c";
export const WHITE = "#ffffff";
/** What a text needs against its ground. */
export const READABLE = 4.5;

export interface ClubColour {
  /** The colour as the page shows it. */
  shown: string;
  /** The text on it. */
  ink: string;
  /** It is not quite the club's own. */
  moved: boolean;
}
const parts = (hex: string): number[] | null => {
  const found = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(hex.trim())?.[1];
  if (found === undefined) return null;
  const long = found.length === 3 ? [...found].map((c) => c + c).join("") : found;
  return [0, 2, 4].map((i) => Number.parseInt(long.slice(i, i + 2), 16));
};
const light = (rgb: readonly number[]): number => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const against = (a: readonly number[], b: readonly number[]): number => {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
export const contrast = (a: string, b: string): number => against(parts(a) ?? [0, 0, 0], parts(b) ?? [0, 0, 0]);
const inkOn = (rgb: readonly number[]): [ink: string, ratio: number] => {
  const [dark, white] = [against(parts(DARK)!, rgb), against(parts(WHITE)!, rgb)];
  return dark >= white ? [DARK, dark] : [WHITE, white];
};
const written = (rgb: readonly number[]): string => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/** Null for what is no colour: the page keeps its own then. */
export function clubColour(typed: unknown): ClubColour | null {
  const rgb = typeof typed === "string" ? parts(typed) : null;
  if (rgb === null) return null;
  const [ink, ratio] = inkOn(rgb);
  if (ratio >= READABLE) return { shown: written(rgb), ink, moved: false };
  for (let step = 0.005; step < 1; step += 0.005)
    for (const towards of [0, 255]) {
      const near = rgb.map((v) => Math.round(v + (towards - v) * step));
      const [best, reads] = inkOn(near);
      if (reads >= READABLE) return { shown: written(near), ink: best, moved: true };
    }
  return null;
}
/** The two values the look reads (`--club`, `--club-fg`). */
export function clubStyle(typed: unknown): Record<string, string> {
  const colour = clubColour(typed);
  return colour === null ? {} : { "--club": colour.shown, "--club-fg": colour.ink };
}
