/**
 * Words laid out in a place's box for the 3D view, the way the photo preview lays them out: each
 * line as the shopper typed it on its own row (a blank row between two stays blank), at the largest
 * size at which every line fits the box's width and every row its height. Nothing here draws; the
 * caller measures with the font it will draw in.
 */

/** The customizer's own line spacing (LINE_HEIGHT in customizer/document.ts). */
export const LINE_HEIGHT = 1.2

export type Align = 'left' | 'center' | 'right'
/** How wide `text` is at `size` px in the face being drawn. */
export type Measure = (text: string, size: number) => number
export type LaidLine = { text: string; x: number; y: number }
export type Layout = { size: number; lineHeight: number; align: Align; lines: LaidLine[] }

const REF = 100

export function layoutLines(
	lines: readonly string[],
	measure: Measure,
	box: { width: number; height: number },
	{ align = 'center', margin = 0.06, lineHeight = LINE_HEIGHT }: { align?: Align; margin?: number; lineHeight?: number } = {}
): Layout {
	// The margin keeps a script's swashes, and the cut's walls, off the edge of the texture.
	const padX = box.width * margin
	const padY = box.height * margin
	const innerW = Math.max(1, box.width - 2 * padX)
	const innerH = Math.max(1, box.height - 2 * padY)
	const rows = Math.max(1, lines.length)
	const widest = Math.max(0, ...lines.map((l) => (l ? measure(l, REF) : 0)))
	const byHeight = innerH / (rows * lineHeight)
	const byWidth = widest > 0 ? (innerW * REF) / widest : Infinity
	const size = Math.max(1, Math.min(byHeight, byWidth))
	const step = size * lineHeight
	const x = align === 'left' ? padX : align === 'right' ? box.width - padX : box.width / 2
	return {
		size,
		lineHeight,
		align,
		lines: lines.map((text, i) => ({ text, x, y: box.height / 2 + (i - (rows - 1) / 2) * step }))
	}
}

/** A CSS font shorthand for a family, quoted, with nothing in its name that could break out of it. */
export const fontOf = (family: string, size: number, weight = 400) => `${weight} ${Math.round(size * 100) / 100}px "${family.replace(/["\\]/g, '')}"`

export type FontSet = { load(font: string, text?: string): Promise<unknown>; check(font: string, text?: string): boolean }

/**
 * Waits for the face the words are drawn in, with the subsets their characters need: a canvas
 * draws in a fallback face until then, and would bake that into the texture. The photo preview
 * loads the same family from the store's own font CSS, so this fetches nothing new.
 */
export async function ensureFont(fonts: FontSet | undefined | null, font: string, text: string): Promise<boolean> {
	if (!fonts) return false
	const sample = text || 'A'
	try {
		await fonts.load(font, sample)
	} catch {
		return false
	}
	try {
		return fonts.check(font, sample)
	} catch {
		return true
	}
}

/** A 2D context, as far as drawing the words needs one. */
export type TextContext = Pick<CanvasRenderingContext2D, 'clearRect' | 'fillText' | 'measureText' | 'getImageData'> & {
	font: string
	fillStyle: string | CanvasGradient | CanvasPattern
	textAlign: CanvasTextAlign
	textBaseline: CanvasTextBaseline
}

export type MaskSpec = { lines: readonly string[]; family: string; weight?: number; align?: Align; width: number; height: number }
export type Mask = { data: Uint8ClampedArray; width: number; height: number; size: number; fontReady: boolean }

/**
 * The words as a white-on-clear mask the size of the texture, drawn once their face has loaded.
 * A swash past a letter's advance counts toward its width, so a script's capitals stay inside.
 */
export async function drawMask(spec: MaskSpec, contextFor: (width: number, height: number) => TextContext, fonts: FontSet | undefined | null): Promise<Mask> {
	const weight = spec.weight ?? 400
	const fontReady = await ensureFont(fonts, fontOf(spec.family, 64, weight), spec.lines.join(''))
	// The canvas is sized only now: a draw started earlier and overtaken while its face loaded must
	// not leave its words on this one.
	const ctx = contextFor(spec.width, spec.height)
	const measure: Measure = (text, size) => {
		ctx.font = fontOf(spec.family, size, weight)
		const m = ctx.measureText(text)
		const ink = (m.actualBoundingBoxLeft ?? 0) + (m.actualBoundingBoxRight ?? 0)
		return Math.max(m.width, Number.isFinite(ink) ? ink : 0)
	}
	const layout = layoutLines(spec.lines, measure, spec, { align: spec.align })
	ctx.clearRect(0, 0, spec.width, spec.height)
	ctx.font = fontOf(spec.family, layout.size, weight)
	ctx.fillStyle = '#fff'
	ctx.textAlign = layout.align
	ctx.textBaseline = 'middle'
	for (const line of layout.lines) if (line.text) ctx.fillText(line.text, line.x, line.y)
	const data = ctx.getImageData(0, 0, spec.width, spec.height).data
	return { data, width: spec.width, height: spec.height, size: layout.size, fontReady }
}
