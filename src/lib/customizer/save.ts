/**
 * A finished design, made into what the engine takes (docs/customizer.md, "The design document"):
 * for each side the shopper put anything on, a preview on its mockup and a print file at its
 * `printPx` uploaded with `?dpi=`; for each engraved position, a preview on its photo. Nothing is
 * sent for an empty side or position, which the engine refuses.
 */
import {
	isEmpty,
	surfaceOf,
	usedSides,
	type Box,
	type CustomizerSetup,
	type DesignDocument,
	type Draft,
	type Layer,
	type Position,
	type Side
} from './document'
import { checkEngraving, countChars, textProblem } from './engraving'
import { previewView, renderEngraving, renderPng, type Pictures } from './draw'
import { MAX_UPLOAD_BYTES, saveDesign, ShopperError, upload, type DesignSave, type DocumentV2, type FileRef, type SavedDesign } from './service'
import { rememberDesign, type DesignPicture, type EngravingView } from './line-design'

const MAX_TEXT = 200

/** The first thing the engine would refuse in a printed design's words, or '': checked before anything uploads. */
export function wordsProblem(setup: CustomizerSetup, draft: Draft): string {
	const fonts = new Map(setup.fonts.map((f) => [f.key, f]))
	const template = setup.templates.find((t) => t.id === draft.template)
	for (const side of usedSides(setup, draft)) {
		for (const l of draft.sides[side.key].layers) {
			if (l.type !== 'text') continue
			const box = l.slot ? template?.textSlots.find((s) => s.id === l.slot) : undefined
			const font = box?.font.key === l.font ? box.font : fonts.get(l.font)
			const most = box?.maxChars ?? MAX_TEXT
			if (countChars(l.text) > most) return `${side.label}: “${l.text.slice(0, 24)}” is ${countChars(l.text)} characters; it takes ${most}.`
			// The engine checks words only in a version 2 document; one before D630 checks none.
			const problem = setup.version === 2 && font ? textProblem(l.text, font, true) : ''
			if (problem) return `${side.label}: ${problem.charAt(0).toUpperCase()}${problem.slice(1)}.`
		}
	}
	return ''
}

/** A layer as the engine takes it: a version 1 document has no boxes. */
const forVersion = (l: Layer, version: 1 | 2): Layer => {
	if (version === 2 || !('slot' in l)) return l
	const { slot: _, ...rest } = l
	return rest as Layer
}

/** The version 2 document of a printed design: each used side, and the template when its side is used. */
export function printDocument(setup: CustomizerSetup, draft: Draft): Extract<DocumentV2, { sides: unknown }> {
	const sides = usedSides(setup, draft)
	const template = setup.templates.find((t) => t.id === draft.template)
	const doc: Extract<DocumentV2, { sides: unknown }> = {
		version: 2,
		sides: sides.map((s) => ({ key: s.key, background: draft.sides[s.key].background ?? null, layers: draft.sides[s.key].layers }))
	}
	if (template && sides.some((s) => s.key === template.side)) doc.template_id = template.id
	else doc.sides = doc.sides.map((s) => ({ ...s, layers: s.layers.map((l) => forVersion(l, 1)) }))
	return doc
}

/**
 * The save request for a printed design, from the files each side's renders were uploaded as.
 * An engine before D630 takes a version 1 document of the first side, with its two files.
 */
export function printSave(
	setup: CustomizerSetup,
	draft: Draft,
	variantId: string,
	files: Record<string, { preview: string; print: string }>
): DesignSave {
	if (setup.version === 1) {
		const first = setup.sides[0]
		const doc = draft.sides[first.key]
		return {
			productId: setup.productId,
			variantId,
			previewUploadId: files[first.key].preview,
			printUploadId: files[first.key].print,
			document: { ...doc, layers: doc.layers.map((l) => forVersion(l, 1)) }
		}
	}
	const document = printDocument(setup, draft)
	const keys = document.sides.map((s) => s.key)
	return {
		productId: setup.productId,
		variantId,
		document,
		prints: keys.map((side) => ({ side, uploadId: files[side].print })),
		previews: keys.map((side) => ({ side, uploadId: files[side].preview }))
	}
}

const TOO_LARGE = 'Your design is too detailed to save as a print file. Make a photo smaller on the print, or use fewer photos, and try again.'
const MISSING_PHOTO = 'A photo in your design did not finish loading. Delete it, add it again, and try again.'

/** Renders, uploads and saves a printed design; the files go one at a time, as the engine asks. */
export async function savePrint(setup: CustomizerSetup, draft: Draft, variantId: string, pictures: Pictures): Promise<SavedDesign> {
	const sides = setup.version === 1 ? setup.sides.slice(0, 1).filter((s) => draft.sides[s.key] && !isEmpty(draft.sides[s.key])) : usedSides(setup, draft)
	if (!sides.length) throw new ShopperError('Add something to your design first.')
	const files: Record<string, { preview: string; print: string }> = {}
	const shown: DesignPicture[] = []
	for (const side of sides) {
		const doc = draft.sides[side.key]
		if (doc.layers.some((l) => l.type === 'image' && !pictures.photos.has(l.upload_id))) throw new ShopperError(MISSING_PHOTO)
		const surface = surfaceOf(setup, side, variantId, draft.template)
		const previewPng = await renderPng(doc, surface, pictures, previewView(surface))
		const printPng = await renderPng(doc, surface, pictures, { kind: 'print' })
		if (printPng.size > MAX_UPLOAD_BYTES || previewPng.size > MAX_UPLOAD_BYTES) throw new ShopperError(TOO_LARGE)
		const preview = await upload(previewPng, `${side.key}-preview.png`)
		const print = await upload(printPng, `${side.key}-print.png`, setup.version === 2 ? side.printSize.dpi : undefined)
		files[side.key] = { preview: preview.uploadId, print: print.uploadId }
		shown.push({ key: side.key, label: side.label, previewUrl: preview.url })
	}
	const saved = await saveDesign(printSave(setup, draft, variantId, files))
	rememberDesign(saved.designId, { kind: 'print', sides: shown, engravings: [] })
	return saved
}

export { TOO_LARGE }

export type Engraving = { words: Record<string, string[]>; fonts: Record<string, string> }

/** The positions with words, each checked as the engine checks them: the first refusal is thrown. */
export function engravingDocument(setup: CustomizerSetup, e: Engraving): { document: Extract<DocumentV2, { engravings: unknown }>; positions: Position[] } {
	const positions: Position[] = []
	const engravings: { position: string; lines: string[]; font: string }[] = []
	for (const p of setup.positions) {
		const font = p.fonts.find((f) => f.key === e.fonts[p.key]) ?? p.fonts[0]
		const check = checkEngraving(p, e.words[p.key] ?? [], font)
		if (!check.lines.some(Boolean)) continue
		if (check.tooMany) throw new ShopperError(check.tooMany)
		if (check.errors.length) throw new ShopperError(check.errors[0].message)
		positions.push(p)
		engravings.push({ position: p.key, lines: check.lines, font: font.key })
	}
	if (!positions.length) throw new ShopperError('Type the words to engrave first.')
	if (positions.length > 1 && !setup.multiplePositions) throw new ShopperError('This piece is engraved in one place only. Clear the words from the others.')
	return { document: { version: 2, engravings }, positions }
}

export function engravingSave(setup: CustomizerSetup, variantId: string, e: Engraving, previews: Record<string, string>): DesignSave {
	const { document, positions } = engravingDocument(setup, e)
	return { productId: setup.productId, variantId, document, prints: [], previews: positions.map((p) => ({ side: p.key, uploadId: previews[p.key] })) }
}

export async function saveEngraving(setup: CustomizerSetup, variantId: string, e: Engraving, photos: Map<string, CanvasImageSource>): Promise<SavedDesign> {
	const { document, positions } = engravingDocument(setup, e)
	const previews: Record<string, string> = {}
	const shown: EngravingView[] = []
	for (const p of positions) {
		const photo = photos.get(p.photo.url)
		if (!photo) throw new ShopperError('The picture of this piece did not finish loading. Please try again.')
		const family = (p.fonts.find((f) => f.key === document.engravings.find((x) => x.position === p.key)?.font) ?? p.fonts[0]).family
		const lines = document.engravings.find((x) => x.position === p.key)!.lines
		const blob = await renderEngraving(p, lines, family, photo)
		const sent = await upload(blob, `${p.key}-preview.jpg`)
		previews[p.key] = sent.uploadId
		shown.push({ key: p.key, label: p.label, previewUrl: sent.url, lines: lines.filter(Boolean), font: family })
	}
	const saved = await saveDesign(engravingSave(setup, variantId, e, previews))
	rememberDesign(saved.designId, { kind: 'engrave', sides: [], engravings: shown })
	return saved
}

export type Fit = { zoom: number; dx: number; dy: number }
export const NO_FIT: Fit = { zoom: 1, dx: 0, dy: 0 }

/**
 * A side's design laid onto another product's print area (a same-design add-on): scaled by the
 * cover factor so it fills the area, centred, then nudged by `fit` (`dx`, `dy` in shares of the
 * area's width and height). Boxes of a template stay behind: the add-on has no template.
 */
export function fitDesign(doc: DesignDocument, from: Box, to: Box, fit: Fit = NO_FIT): DesignDocument {
	const s = Math.max(to.width / from.width, to.height / from.height) * fit.zoom
	const ox = (to.width - from.width * s) / 2 + fit.dx * to.width
	const oy = (to.height - from.height * s) / 2 + fit.dy * to.height
	const round = (n: number) => Math.round(n * 100) / 100
	const layers = doc.layers.map((l) => {
		const { slot: _, ...rest } = l
		const moved = { ...rest, x: round(l.x * s + ox), y: round(l.y * s + oy), width: round(l.width * s), height: round(l.height * s) } as Layer
		if (moved.type === 'text' && l.type === 'text') moved.font_size = round(l.font_size * s)
		return moved
	})
	return { ...doc, layers }
}

/** Whether another product's setup takes this design as it is: its tools, fonts and stickers. */
export function takesDesign(setup: CustomizerSetup, doc: DesignDocument): boolean {
	if (setup.mode !== 'print' || !setup.sides.length) return false
	if (doc.background && !setup.tools.background) return false
	const fonts = new Set(setup.fonts.map((f) => f.key))
	const stickers = new Set(setup.stickers.map((s) => s.id))
	return doc.layers.every((l) => {
		switch (l.type) {
			case 'image':
				return setup.tools.upload
			case 'text':
				return setup.tools.text && fonts.has(l.font)
			case 'shape':
				return setup.tools.shapes
			case 'sticker':
				return setup.tools.stickers && stickers.has(l.sticker_media_id)
		}
	})
}

/** The side of the shopper's design an add-on is made to: the one shown, else the first with anything on it. */
export function addOnSource(setup: CustomizerSetup, draft: Draft, shown: string): Side | null {
	const used = usedSides(setup, draft)
	return used.find((s) => s.key === shown) ?? used[0] ?? null
}

export type { FileRef }
