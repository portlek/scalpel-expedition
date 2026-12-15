/**
 * Finds the reward rows of the Runeshape Combinations list from pixel colours.
 *
 * Each reward is a light parchment plate (icons on the left, "6x Name" right
 * aligned) on the darker page of the book. The list sits at the left edge of
 * the game and scales with the window height (and the in-game UI scale), so
 * rows are found by colour, not by fixed positions.
 */

import type { RgbaImage } from './image'

export interface Row {
  /** Plate bounds in frame px; x1 / y1 exclusive. */
  x0: number
  y0: number
  x1: number
  y1: number
  /** Left edge of the reward text (the text is right aligned on the plate). */
  textX0: number
  /** The text line's top and bottom (exclusive). Taller rows carry their
   *  icons above the text, so the text is not centred on the plate. */
  textY0: number
  textY1: number
}

/** Plates are a light beige; the page around them is the same hue, darker. */
function isPlate(r: number, g: number, b: number): boolean {
  return r >= 150 && r >= g && g >= b - 4 && r - b >= 8 && r - b <= 70
}

/** Text and icon outlines are dark brown or black. */
function isInk(r: number, g: number, b: number): boolean {
  return Math.max(r, g, b) < 95
}

/** The longest run of plate pixels on row `y` within [xa, xb), allowing small
 *  breaks (letters and icon frames cut a plate into pieces). */
function longestRun(img: RgbaImage, y: number, xa: number, xb: number, gap: number): [number, number] {
  const { data, width } = img
  let best: [number, number] = [0, 0]
  let start = -1
  let last = -1
  for (let x = xa; x < xb; x++) {
    const o = (y * width + x) * 4
    if (isPlate(data[o], data[o + 1], data[o + 2])) {
      if (start < 0 || x - last > gap) start = x
      last = x
      if (last + 1 - start > best[1] - best[0]) best = [start, last + 1]
    }
  }
  return best
}

const median = (xs: number[]) => {
  const s = xs.slice().sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/** Image rows that hold one plate, with each row's plate run. */
interface Band {
  y0: number
  y1: number
  runs: [number, number][]
}

const bandX0 = (b: Band) => median(b.runs.map((r) => r[0]))
const bandX1 = (b: Band) => median(b.runs.map((r) => r[1]))

/** The reward rows, top to bottom. Empty when the list is not on screen. */
export function findRows(img: RgbaImage): Row[] {
  const H = img.height
  const xb = Math.min(img.width, Math.round(H * 1.0))
  const minRun = Math.round(H * 0.25)
  const gap = Math.max(2, Math.round(H * 0.006))

  // Plate lines: image rows with a long plate run.
  const runs: ([number, number] | null)[] = []
  for (let y = 0; y < H; y++) {
    const r = longestRun(img, y, 0, xb, gap)
    runs.push(r[1] - r[0] >= minRun ? r : null)
  }

  // Text and icons across a plate leave shorter runs on its lines; the dark
  // page between plates leaves almost none. Only the plate's own span counts:
  // the game world right of the list can be the colour of a plate.
  const weakRun = Math.round(H * 0.05)
  const crossesPlate = (y: number, b: Band) => {
    const [xa, xz] = b.runs[b.runs.length - 1]
    const r = longestRun(img, y, xa, xz, gap)
    return r[1] - r[0] >= weakRun
  }

  // Bands of consecutive plate lines. Lines through a plate's text or icons
  // neither end a band nor extend it: on a short row they can cut the plate
  // lines for longer than `gap`. Only lines with next to no plate count as a
  // break.
  const bands: Band[] = []
  let cur: Band | null = null
  let miss = 0
  for (let y = 0; y < H; y++) {
    const r = runs[y]
    if (r) {
      if (cur && miss <= gap) {
        cur.y1 = y + 1
        cur.runs.push(r)
      } else {
        cur = { y0: y, y1: y + 1, runs: [r] }
        bands.push(cur)
      }
      miss = 0
    } else if (!cur || !crossesPlate(y, cur)) miss++
  }

  const minH = H * 0.025
  const maxH = H * 0.1

  // Ornaments on a tall plate can break its plate lines between the icons and
  // the text, splitting it in two bands: a band with no text at its right edge
  // joins the band just below it.
  const joinY = Math.round(H * 0.02)
  const joined: Band[] = []
  for (const b of bands) {
    const prev = joined[joined.length - 1]
    if (
      prev &&
      b.y0 - prev.y1 <= joinY &&
      b.y1 - prev.y0 <= maxH &&
      prev.y1 - prev.y0 >= minH &&
      Math.abs(bandX1(prev) - bandX1(b)) <= gap * 2 &&
      textStart(img, bandX0(prev), prev.y0, bandX1(prev), prev.y1) === null
    ) {
      prev.y1 = b.y1
      prev.runs.push(...b.runs)
    } else joined.push(b)
  }

  const rows: Row[] = []
  for (const b of joined) {
    const h = b.y1 - b.y0
    if (h < minH || h > maxH) continue
    const x0 = bandX0(b)
    const x1 = bandX1(b)
    // Every reward has its text at the right: a band without is no reward.
    const textX0 = textStart(img, x0, b.y0, x1, b.y1)
    if (textX0 === null) continue
    const [textY0, textY1] = textLine(img, textX0, x1, b.y0, b.y1)
    rows.push({ x0, y0: b.y0, x1, y1: b.y1, textX0, textY0, textY1 })
  }

  // Rows of one list share their right edge (icons hide part of the left
  // edge): keep the largest group.
  const groups: Row[][] = []
  for (const r of rows) {
    const g = groups.find((g) => Math.abs(g[0].x1 - r.x1) <= gap * 2)
    if (g) g.push(r)
    else groups.push([r])
  }
  return groups.sort((a, b) => b.length - a.length)[0] ?? []
}

/** The text's left edge: the rightmost cluster of ink columns, where clusters
 *  are split by a stretch of plain plate wider than a word space. Icons on the
 *  left sit well apart from the text. Null when no ink reaches the plate's
 *  right side (the text is right aligned): an icon strip. */
function textStart(img: RgbaImage, x0: number, y0: number, x1: number, y1: number): number | null {
  const { data, width } = img
  const H = img.height
  // Skip the plate's frame at the top and bottom.
  const ya = y0 + Math.round((y1 - y0) * 0.15)
  const yb = y1 - Math.round((y1 - y0) * 0.15)
  const ink: boolean[] = []
  for (let x = x0; x < x1; x++) {
    let n = 0
    for (let y = ya; y < yb; y++) {
      const o = (y * width + x) * 4
      if (isInk(data[o], data[o + 1], data[o + 2])) n++
    }
    ink.push(n > 0)
  }
  const split = Math.round(H * 0.022)
  // Ignore the plate's right frame.
  let x = ink.length - 1 - Math.round(H * 0.006)
  while (x >= 0 && !ink[x]) x--
  if (x < ink.length - Math.round(H * 0.03)) return null
  let left = x
  let blank = 0
  for (; x >= 0; x--) {
    if (ink[x]) {
      left = x
      blank = 0
    } else if (++blank > split) break
  }
  return x0 + left
}

/** The text line's vertical extent: the lowest run of image rows with ink
 *  between `textX0` and the plate's right frame, allowing the small gaps of
 *  i-dots and apostrophes. Falls back to the whole plate. */
function textLine(img: RgbaImage, textX0: number, x1: number, y0: number, y1: number): [number, number] {
  const { data, width } = img
  const H = img.height
  const xb = x1 - Math.round(H * 0.006)
  const join = Math.max(2, Math.round(H * 0.005))
  const minH = Math.round(H * 0.008)
  const ink: boolean[] = []
  for (let y = y0 + 2; y < y1 - 2; y++) {
    let hit = false
    for (let x = textX0; x < xb && !hit; x++) {
      const o = (y * width + x) * 4
      hit = isInk(data[o], data[o + 1], data[o + 2])
    }
    ink.push(hit)
  }
  // Runs of ink rows, gaps up to `join` closed; keep the lowest tall-enough run.
  let best: [number, number] | null = null
  let start = -1
  let last = -2 * join
  const close = () => {
    if (start >= 0 && last + 1 - start >= minH) best = [y0 + 2 + start, y0 + 2 + last + 1]
  }
  ink.forEach((hit, i) => {
    if (!hit) return
    if (i - last > join + 1) {
      close()
      start = i
    }
    last = i
  })
  close()
  return best ?? [y0, y1]
}
