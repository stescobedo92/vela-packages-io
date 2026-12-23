/** One coloured shape of a flag, drawn on a 60 × 60 cloth. */
export interface FlagShape {
  readonly color: 'blue' | 'red' | 'yellow' | 'white' | 'ink';
  readonly path: string;
}

export interface Flag {
  readonly shapes: readonly FlagShape[];
  /** Edge of the cloth, for the outline. */
  readonly edge: string;
  /** Numerals are flown on tapered pennants. */
  readonly pennant: boolean;
}

const CLOTH = 'M0 0H60V60H0z';
const SWALLOWTAIL = 'M0 0H60L46 30L60 60H0z';
const PENNANT = 'M0 0L60 15V45L0 60z';

const LEFT = 'M0 0H30V60H0z';
const RIGHT = 'M30 0H60V60H30z';
const TOP = 'M0 0H60V30H0z';
const BOTTOM = 'M0 30H60V60H0z';
const CROSS = 'M23 0H37V23H60V37H37V60H23V37H0V23H23z';
const SALTIRE = 'M0 0H10L30 20L50 0H60V10L40 30L60 50V60H50L30 40L10 60H0V50L20 30L0 10z';
const SQUARE = 'M19 19H41V41H19z';
const CHECKS = [0, 1, 2, 3]
  .flatMap((row) => [0, 1, 2, 3].filter((column) => (row + column) % 2).map((column) => [row, column]))
  .map(([row, column]) => `M${column * 15} ${row * 15}h15v15h-15z`)
  .join('');

const disc = (radius: number) =>
  `M30 ${30 - radius}a${radius} ${radius} 0 1 0 0 ${2 * radius}a${radius} ${radius} 0 1 0 0-${2 * radius}z`;
const column = (from: number, to: number) => `M${from} 0H${to}V60H${from}z`;
const band = (from: number, to: number) => `M0 ${from}H60V${to}H0z`;

type Pattern = readonly (readonly [FlagShape['color'], string])[];

/** The International Code of Signals: letters, then numerals. */
const PATTERNS: Readonly<Record<string, Pattern>> = {
  a: [['white', SWALLOWTAIL], ['blue', 'M30 0H60L46 30L60 60H30z']],
  b: [['red', SWALLOWTAIL]],
  c: [['blue', CLOTH], ['white', band(12, 48)], ['red', band(24, 36)]],
  d: [['yellow', CLOTH], ['blue', band(15, 45)]],
  e: [['blue', TOP], ['red', BOTTOM]],
  f: [['white', CLOTH], ['red', 'M30 0L60 30L30 60L0 30z']],
  g: [['yellow', CLOTH], ['blue', column(10, 20) + column(30, 40) + column(50, 60)]],
  h: [['white', LEFT], ['red', RIGHT]],
  i: [['yellow', CLOTH], ['ink', disc(14)]],
  j: [['blue', CLOTH], ['white', band(20, 40)]],
  k: [['yellow', LEFT], ['blue', RIGHT]],
  l: [['yellow', CLOTH], ['ink', 'M30 0H60V30H30zM0 30H30V60H0z']],
  m: [['blue', CLOTH], ['white', SALTIRE]],
  n: [['blue', CLOTH], ['white', CHECKS]],
  o: [['red', CLOTH], ['yellow', 'M0 0L60 60H0z']],
  p: [['blue', CLOTH], ['white', SQUARE]],
  q: [['yellow', CLOTH]],
  r: [['red', CLOTH], ['yellow', CROSS]],
  s: [['white', CLOTH], ['blue', SQUARE]],
  t: [['white', CLOTH], ['red', column(0, 20)], ['blue', column(40, 60)]],
  u: [['white', CLOTH], ['red', 'M0 0H30V30H0zM30 30H60V60H30z']],
  v: [['white', CLOTH], ['red', SALTIRE]],
  w: [['blue', CLOTH], ['white', 'M11 11H49V49H11z'], ['red', 'M21 21H39V39H21z']],
  x: [['white', CLOTH], ['blue', CROSS]],
  y: [
    ['yellow', CLOTH],
    ['red', 'M12 0H24L0 24V12zM36 0H48L0 48V36zM60 0V12L12 60H0zM60 24V36L36 60H24zM60 48V60H48z'],
  ],
  z: [
    ['yellow', CLOTH],
    ['ink', 'M0 0L30 30L0 60z'],
    ['blue', 'M60 0V60L30 30z'],
    ['red', 'M0 60L30 30L60 60z'],
  ],
  0: [['yellow', CLOTH], ['red', column(20, 40)]],
  1: [['white', CLOTH], ['red', disc(10)]],
  2: [['blue', CLOTH], ['white', disc(10)]],
  3: [['white', CLOTH], ['red', column(0, 20)], ['blue', column(40, 60)]],
  4: [['red', CLOTH], ['white', CROSS]],
  5: [['yellow', LEFT], ['blue', RIGHT]],
  6: [['ink', TOP], ['white', BOTTOM]],
  7: [['yellow', TOP], ['red', BOTTOM]],
  8: [['white', CLOTH], ['red', CROSS]],
  9: [['white', CLOTH], ['ink', 'M30 0H60V30H30z'], ['red', 'M0 30H30V60H0z'], ['yellow', 'M30 30H60V60H30z']],
};

const FLAGS = new Map<string, Flag>(
  Object.entries(PATTERNS).map(([character, pattern]) => {
    const pennant = character >= '0' && character <= '9';
    return [
      character,
      {
        pennant,
        edge: pennant ? PENNANT : character === 'a' || character === 'b' ? SWALLOWTAIL : CLOTH,
        shapes: pattern.map(([color, path]) => ({ color, path })),
      },
    ];
  }),
);

/** The flag of a letter or digit; undefined for characters the code has no flag for. */
export function flagOf(character: string): Flag | undefined {
  return FLAGS.get(character.normalize('NFD').charAt(0).toLowerCase());
}

/**
 * The letter a package flies: the first one of the last part of its id. `vela.std.log` flies L, because everything
 * under `vela.` would look the same otherwise.
 */
export function packageLetter(id: string): string {
  const parts = id.toLowerCase().split('.').filter(Boolean);
  return /[a-z0-9]/.exec(parts.at(-1) ?? id)?.[0] ?? 'v';
}
