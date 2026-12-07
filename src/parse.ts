/** Turns an OCR'd reward line ("6x Blacksmith's Whetstone") into a stack size and a name. */

export interface Reward {
  /** Stack size; 1 when the line has no "Nx" prefix. */
  stack: number
  name: string
}

/** OCR slips in the stack prefix: "ix"/"lx" for 1x, "lox"/"i0x" for 10x, ... */
const DIGIT_SLIPS: Record<string, string> = { i: '1', l: '1', I: '1', '|': '1', o: '0', O: '0', b: '6', G: '6', S: '5', s: '5', Z: '2', z: '2' }

/** Normalises the OCR text: curly quotes, stray punctuation, doubled spaces. */
export function cleanLine(text: string): string {
  return text
    .replace(/[‘’ʼ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The stack size and name in a reward line, or null if no name is left. */
export function parseReward(raw: string): Reward | null {
  const text = cleanLine(raw)
  // "6x Name", allowing OCR slips in the digits and a few junk characters
  // (icon edges) before them.
  const m = /(?:^|[\s\W])([0-9ilIoObGSsZz|]{1,3})\s?[xX×]\s+(.+)$/.exec(text)
  let stack = 1
  let name = text
  if (m) {
    const digits = m[1].replace(/./g, (c) => DIGIT_SLIPS[c] ?? c)
    if (/^\d+$/.test(digits)) {
      stack = Number(digits)
      name = m[2]
    }
  }
  name = name
    .replace(/^[^A-Za-z]+/, '') // junk before the name
    .replace(/[^A-Za-z)]+$/, '') // junk after it (a ")" closes "(Level 19)")
    .trim()
  if (name.replace(/[^A-Za-z]/g, '').length < 3 || stack < 1) return null
  return { stack, name }
}
