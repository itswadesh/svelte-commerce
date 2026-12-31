/**
 * The engine's checks on engraved words and on a version 2 design's words (docs/customizer.md,
 * "Engraved words"), run here as the shopper types so a refusal is never the first they hear of it.
 * The messages are the engine's own, and so are the rules: lines trimmed the way Go's TrimSpace
 * trims, length in code points, no control or format character (ZWJ and ZWNJ only in a font with
 * the Devanagari subset), and nothing outside the chosen font's Google Fonts subsets.
 */
import type { Engraving as Engraving3D } from '$lib/product/views-3d'
import type { Font, Position } from './document'
import { FONT_WEIGHT } from './draw'

type Range = readonly [number, number]

const r = (...pairs: number[]): Range[] => {
	const out: Range[] = []
	for (let i = 0; i < pairs.length; i += 2) out.push([pairs[i], pairs[i + 1]])
	return out
}

/** Each Google Fonts subset's unicode-range, as the engine keeps them (ext/customizer/fonts.go). */
export const SUBSET_RANGES: Record<string, Range[]> = {
	latin: r(
		0x0000, 0x00ff, 0x0131, 0x0131, 0x0152, 0x0153, 0x02bb, 0x02bc, 0x02c6, 0x02c6, 0x02da, 0x02da,
		0x02dc, 0x02dc, 0x0304, 0x0304, 0x0308, 0x0308, 0x0329, 0x0329, 0x2000, 0x206f, 0x20ac, 0x20ac,
		0x2122, 0x2122, 0x2191, 0x2191, 0x2193, 0x2193, 0x2212, 0x2212, 0x2215, 0x2215, 0xfeff, 0xfeff,
		0xfffd, 0xfffd
	),
	'latin-ext': r(
		0x0100, 0x02ba, 0x02bd, 0x02c5, 0x02c7, 0x02cc, 0x02ce, 0x02d7, 0x02dd, 0x02ff, 0x0304, 0x0304,
		0x0308, 0x0308, 0x0329, 0x0329, 0x1d00, 0x1dbf, 0x1e00, 0x1e9f, 0x1ef2, 0x1eff, 0x2020, 0x2020,
		0x20a0, 0x20ab, 0x20ad, 0x20c4, 0x2113, 0x2113, 0x2c60, 0x2c7f, 0xa720, 0xa7ff
	),
	cyrillic: r(0x0301, 0x0301, 0x0400, 0x045f, 0x0490, 0x0491, 0x04b0, 0x04b1, 0x2116, 0x2116),
	'cyrillic-ext': r(0x0460, 0x052f, 0x1c80, 0x1c8a, 0x20b4, 0x20b4, 0x2de0, 0x2dff, 0xa640, 0xa69f, 0xfe2e, 0xfe2f),
	greek: r(0x0370, 0x0377, 0x037a, 0x037f, 0x0384, 0x038a, 0x038c, 0x038c, 0x038e, 0x03a1, 0x03a3, 0x03ff),
	'greek-ext': r(0x1f00, 0x1fff),
	vietnamese: r(
		0x0102, 0x0103, 0x0110, 0x0111, 0x0128, 0x0129, 0x0168, 0x0169, 0x01a0, 0x01a1, 0x01af, 0x01b0,
		0x0300, 0x0301, 0x0303, 0x0304, 0x0308, 0x0309, 0x0323, 0x0323, 0x0329, 0x0329, 0x1ea0, 0x1ef9,
		0x20ab, 0x20ab
	),
	devanagari: r(
		0x0900, 0x097f, 0x1cd0, 0x1cf4, 0x1cf7, 0x1cf9, 0x200c, 0x200d, 0x20a8, 0x20a8, 0x20b9, 0x20b9,
		0x20f0, 0x20f0, 0x25cc, 0x25cc, 0xa830, 0xa839, 0xa8e0, 0xa8ff, 0x11b00, 0x11b0a
	)
}

const ZWNJ = 0x200c
const ZWJ = 0x200d

// Go's unicode.IsSpace, which strings.TrimSpace trims by: JavaScript's trim() also takes U+FEFF and
// leaves U+0085, so a line it trimmed could still be refused.
const GO_SPACE = /^[\t\n\v\f\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]$/u

export function trimLine(s: string): string {
	const chars = [...s]
	let start = 0
	let end = chars.length
	while (start < end && GO_SPACE.test(chars[start])) start++
	while (end > start && GO_SPACE.test(chars[end - 1])) end--
	return chars.slice(start, end).join('')
}

/** Characters as the engine counts them: code points, not UTF-16 units. */
export const countChars = (s: string) => [...s].length

const CONTROL = /^\p{Cc}$/u
const FORMAT = /^\p{Cf}$/u

const hex = (cp: number) => 'U+' + cp.toString(16).toUpperCase().padStart(4, '0')

function controlProblem(s: string, allowNewline: boolean, joiners: boolean): string {
	for (const ch of s) {
		const cp = ch.codePointAt(0)!
		if (ch === '\n' && allowNewline) continue
		if (ch === '\n' || ch === '\r' || ch === '\t') return 'a line cannot hold a line break or a tab; give each line on its own'
		if (CONTROL.test(ch)) return `the control character ${hex(cp)} cannot be printed`
		if ((cp === ZWJ || cp === ZWNJ) && joiners) continue
		if (FORMAT.test(ch)) return `the invisible formatting character ${hex(cp)} cannot be printed`
	}
	return ''
}

const covers = (subsets: readonly string[], cp: number) =>
	subsets.some((sub) => SUBSET_RANGES[sub]?.some(([lo, hi]) => cp >= lo && cp <= hi))

/**
 * Why words are refused in a font, or '': the engine's textProblem. A font with no subsets (from
 * an engine before D630, which checks none) refuses nothing for its characters.
 */
export function textProblem(s: string, font: Pick<Font, 'family' | 'subsets'>, allowNewline: boolean): string {
	const subsets = font.subsets ?? []
	const problem = controlProblem(s, allowNewline, subsets.includes('devanagari'))
	if (problem) return problem
	if (!subsets.length) return ''
	for (const ch of s) {
		if (ch === '\n') continue
		const cp = ch.codePointAt(0)!
		if (!covers(subsets, cp)) return `“${ch}” (${hex(cp)}) is not in ${font.family}; choose another font or leave it out`
	}
	return ''
}

export type LineError = { line: number; code: 'engraving_too_long' | 'engraving_character'; message: string }

export type EngravingCheck = {
	/** The lines as the engine keeps them: each trimmed, empty lines after the last words dropped. */
	lines: string[]
	/** One per line that breaks a rule, the first rule it breaks, by its index in the fields. */
	errors: LineError[]
	/** Too many lines, which a field per line keeps from happening; said anyway, as the engine would. */
	tooMany: string
}

/** A position's words, checked as the engine checks them (checkEngraving). */
export function checkEngraving(position: Pick<Position, 'label' | 'key' | 'maxLines' | 'maxChars'>, fields: readonly string[], font: Font): EngravingCheck {
	const what = `${position.label} (${position.key})`
	let last = fields.length
	while (last > 0 && !trimLine(fields[last - 1])) last--
	const kept = fields.slice(0, last)
	const tooMany = kept.length > position.maxLines ? `${what} takes at most ${position.maxLines} lines` : ''
	const errors: LineError[] = []
	const lines = kept.map((field, i) => {
		const t = trimLine(field)
		const problem = textProblem(t, font, false)
		if (problem) errors.push({ line: i, code: 'engraving_character', message: `${what}, line ${i + 1}: ${problem}` })
		else if (countChars(t) > position.maxChars) {
			errors.push({ line: i, code: 'engraving_too_long', message: `${what}, line ${i + 1} is ${countChars(t)} characters; it takes ${position.maxChars}` })
		}
		return t
	})
	return { lines, errors, tooMany }
}

/** Words for the shopper's field: the problem without the position's name, which the field's label says. */
export function fieldMessage(err: LineError, position: Pick<Position, 'label' | 'key'>): string {
	const prefix = `${position.label} (${position.key}), line ${err.line + 1}`
	if (!err.message.startsWith(prefix)) return err.message
	const rest = err.message.slice(prefix.length)
	if (rest.startsWith(' is ')) return 'This line is ' + rest.slice(4)
	const said = rest.replace(/^: /, '')
	return said.charAt(0).toUpperCase() + said.slice(1)
}

/** The lines as the engine keeps them: each trimmed, the empty ones after the last words dropped. */
export function keptLines(fields: readonly string[]): string[] {
	const lines = fields.map(trimLine)
	while (lines.length && !lines[lines.length - 1]) lines.pop()
	return lines
}

/**
 * What the 3D viewer cuts at each anchor: each engraved position that has one, its lines as the
 * engine keeps them (a blank line between two stays), in the font the shopper chose for it and
 * the merchant's ink, with the shape of its box.
 */
export function viewerEngravings(
	positions: readonly Pick<Position, 'key' | 'anchor' | 'fonts' | 'ink' | 'align' | 'box'>[],
	words: Record<string, readonly string[]>,
	fonts: Record<string, string> = {}
): Engraving3D[] {
	return positions.flatMap((p) => {
		const lines = keptLines(words[p.key] ?? [])
		if (!p.anchor || !lines.length) return []
		const font = p.fonts.find((f) => f.key === fonts[p.key]) ?? p.fonts[0]
		return [
			{
				anchor: p.anchor,
				lines,
				font: font ? { family: font.family, weight: FONT_WEIGHT } : undefined,
				ink: p.ink,
				align: p.align,
				box: { width: p.box.width, height: p.box.height }
			}
		]
	})
}
