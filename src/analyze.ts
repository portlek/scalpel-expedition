/** Reads the reward rows of the Runeshape Combinations list. */

import { crop, ocrPrep, resize, type RgbaImage } from './image'
import type { Ocr } from './ocr'
import { parseReward, type Reward } from './parse'
import { findList, type Row } from './rows'

export interface Reading {
  row: Row
  /** The raw OCR text, for the log. */
  text: string
  /** Null when no name could be read. */
  reward: Reward | null
}

/** OCR reads this font best with letters about this tall (px). */
const TARGET_ROW_H = 64

/** The text part of a row, ready for OCR. */
export function rowCrop(img: RgbaImage, row: Row): RgbaImage {
  const pad = Math.round(img.height * 0.008)
  const x0 = Math.max(row.x0, row.textX0 - pad)
  const x1 = row.x1 - Math.round(img.height * 0.004)
  // The text line with a margin, inside the plate.
  const y0 = Math.max(row.y0, row.textY0 - pad)
  const y1 = Math.min(row.y1, row.textY1 + pad)
  const part = ocrPrep(crop(img, x0, y0, x1 - x0, y1 - y0))
  const k = Math.min(3, Math.max(1, TARGET_ROW_H / part.height))
  return k > 1.05 ? resize(part, Math.round(part.width * k), Math.round(part.height * k)) : part
}

/** What every reward row says, top to bottom (by default the rows on
 *  screen). */
export async function readRewards(img: RgbaImage, ocr: Ocr, rows: Row[] = findList(img).rows): Promise<Reading[]> {
  return Promise.all(
    rows.map(async (row) => {
      const lines = await ocr(rowCrop(img, row), 'line')
      const text = lines.map((l) => l.text).join(' ')
      return { row, text, reward: parseReward(text) }
    }),
  )
}
