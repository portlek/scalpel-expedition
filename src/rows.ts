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

  // Bands of consecutive plate lines (a line or two of text may break one).
  const bands: { y0: number; y1: number; runs: [number, number][] }[] = []
  let cur: (typeof bands)[number] | null = null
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
    } else miss++
  }

  const minH = H * 0.025
  const maxH = H * 0.1
  const rows: Row[] = []
  for (const b of bands) {
    const h = b.y1 - b.y0
    if (h < minH || h > maxH) continue
    const x0 = median(b.runs.map((r) => r[0]))
    const x1 = median(b.runs.map((r) => r[1]))
    rows.push({ x0, y0: b.y0, x1, y1: b.y1, textX0: textStart(img, x0, b.y0, x1, b.y1) })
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
 *  left sit well apart from the text. */
function textStart(img: RgbaImage, x0: number, y0: number, x1: number, y1: number): number {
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
  if (x < 0) return x0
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
