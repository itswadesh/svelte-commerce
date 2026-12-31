/**
 * The design document is the commerce engine's (its customizer contract, docs/customizer.md),
 * sent and stored unchanged, so it keeps the engine's snake_case keys. Every coordinate is in the
 * side's mockup pixels, measured from the print area's top left corner.
 *
 * A setup of the second shape (D630) has sides, templates and charges, or engraving positions;
 * one of the first shape is read here as one side, `front`, so the editor draws both the same way.
 */

export type Picture = { url: string; width: number; height: number }
export type PrintArea = { x: number; y: number; width: number; height: number; radius: number }
export type PrintSize = { widthMm: number; heightMm: number; dpi: number; bleedMm?: number; safeMm?: number }
/** What a side or a position adds to one unit, `amount` in major units; null when it is free. */
export type Charge = { amount: number; amountMinor?: number; currency?: string; display?: string } | null
/** `subsets` are Google Fonts', which the engine checks words against; empty from an engine before D630. */
export type Font = { key: string; family: string; subsets?: string[]; source?: 'theme' | 'print' }

export type Side = {
	key: string
	label: string
	mockup: Picture
	overlayUrl: string | null
	printArea: PrintArea
	printSize: PrintSize
	/** The print file's pixels, bleed included. */
	printPx: { width: number; height: number }
	charge: Charge
	variantMockups: { variantId: string; mockup: Picture }[]
}

export type PhotoSlot = Box & { id: string }
export type TextSlot = Box & { id: string; font: Font; color: string; fontSize: number; text: string; maxChars: number; align: Align }
export type Template = { id: string; name: string; side: string; frame: Picture | null; photoSlots: PhotoSlot[]; textSlots: TextSlot[] }

export type Position = {
	key: string
	label: string
	photo: Picture
	box: Box & { rotation: number }
	maxLines: number
	maxChars: number
	fonts: Font[]
	align: Align
	ink: string
	charge: Charge
	anchor: string | null
}

export type CustomizerSetup = {
	productId: string
	/** 1 from an engine before D630: it takes a version 1 design of the one side. */
	version: 1 | 2
	mode: 'print' | 'engrave'
	/** Sold only designed; false: the product is sold plain too. */
	required: boolean
	sides: Side[]
	templates: Template[]
	positions: Position[]
	multiplePositions: boolean
	tools: Record<Tool, boolean>
	fonts: Font[]
	stickers: { id: number; url: string; width: number; height: number }[]
	minPhotoPx: number
	consent: string
}

/** What one side draws on: its mockup (the variant's, when it has one), print area and template. */
export type Surface = {
	key: string
	label: string
	mockup: Picture
	overlayUrl: string | null
	printArea: PrintArea
	printSize: PrintSize
	printPx: { width: number; height: number }
	/** The template the design started from, when it is on this side. */
	template: Template | null
	fonts: Font[]
}

export type Tool = 'upload' | 'text' | 'shapes' | 'background' | 'stickers'
export type Panel = Tool | 'layers' | 'templates'
export type Align = 'left' | 'center' | 'right'
export type ShapeKind = 'rect' | 'circle' | 'heart' | 'star'

export type Box = { x: number; y: number; width: number; height: number }
type LayerBase = Box & { id: string; rotation: number; opacity: number; slot?: string }

export type ImageLayer = LayerBase & { type: 'image'; upload_id: string }
export type TextLayer = LayerBase & { type: 'text'; text: string; font: string; color: string; font_size: number; align: Align }
export type ShapeLayer = LayerBase & { type: 'shape'; shape: ShapeKind; color: string }
export type StickerLayer = LayerBase & { type: 'sticker'; sticker_media_id: number }
export type Layer = ImageLayer | TextLayer | ShapeLayer | StickerLayer

/** One side's layers and background: a version 1 document, and a side of a version 2 one. */
export type DesignDocument = { version: 1; background?: string; layers: Layer[] }

/** Everything the shopper has made: each side's document, and the template it started from. */
export type Draft = { template: string | null; sides: Record<string, DesignDocument> }

export const emptyDocument = (): DesignDocument => ({ version: 1, layers: [] })

export const emptyDraft = (): Draft => ({ template: null, sides: {} })

export const isEmpty = (doc: DesignDocument) => !doc.layers.length && !doc.background

/** The sides with anything on them, in the setup's order: the ones sent, charged and previewed. */
export const usedSides = (setup: Pick<CustomizerSetup, 'sides'>, draft: Draft): Side[] =>
	setup.sides.filter((s) => draft.sides[s.key] && !isEmpty(draft.sides[s.key]))

export const draftIsEmpty = (setup: Pick<CustomizerSetup, 'sides'>, draft: Draft) => usedSides(setup, draft).length === 0

type RawFont = { key: string; family?: string; subsets?: string[]; source?: string }
type RawSetup = Partial<Omit<CustomizerSetup, 'fonts'>> & {
	productId: string
	fonts?: RawFont[]
	mockup?: Picture | null
	overlayUrl?: string | null
	printArea?: PrintArea | null
	printSize?: PrintSize | null
}

const font = (f: RawFont): Font => ({ key: f.key, family: f.family || f.key, subsets: f.subsets ?? [], source: f.source === 'print' ? 'print' : 'theme' })

/**
 * The setup as the editor reads it, from a connector of either shape: one before 0.133.0 sends the
 * first shape's one mockup and print area, which becomes one side, `front`, with no bleed or charge.
 */
export function normaliseSetup(raw: RawSetup): CustomizerSetup {
	const sides: Side[] = raw.sides?.length
		? raw.sides
		: raw.mockup && raw.printArea && raw.printSize
			? [
					{
						key: 'front',
						label: 'Front',
						mockup: raw.mockup,
						overlayUrl: raw.overlayUrl ?? null,
						printArea: raw.printArea,
						printSize: raw.printSize,
						printPx: printPx(raw.printSize),
						charge: null,
						variantMockups: []
					}
				]
			: []
	return {
		productId: String(raw.productId),
		version: raw.version === 2 ? 2 : 1,
		mode: raw.mode === 'engrave' ? 'engrave' : 'print',
		required: raw.required !== false,
		sides,
		templates: raw.templates ?? [],
		positions: raw.positions ?? [],
		multiplePositions: raw.multiplePositions === true,
		tools: raw.tools ?? { upload: false, text: false, shapes: false, background: false, stickers: false },
		fonts: (raw.fonts ?? []).map(font),
		stickers: raw.stickers ?? [],
		minPhotoPx: raw.minPhotoPx ?? 0,
		consent: raw.consent ?? ''
	}
}

/** The mockup for the chosen variant: its own colour where the shop gave one, else the side's. */
export function mockupFor(side: Side, variantId: string): Picture {
	return side.variantMockups.find((v) => v.variantId === variantId)?.mockup ?? side.mockup
}

export function surfaceOf(setup: CustomizerSetup, side: Side, variantId: string, templateId: string | null): Surface {
	const template = setup.templates.find((t) => t.id === templateId && t.side === side.key) ?? null
	return {
		key: side.key,
		label: side.label,
		mockup: mockupFor(side, variantId),
		overlayUrl: side.overlayUrl,
		printArea: side.printArea,
		printSize: side.printSize,
		printPx: side.printPx,
		template,
		fonts: allFonts(setup)
	}
}

/** Every font a design may draw in: the setup's, its templates' boxes' and its positions'. */
export function allFonts(setup: Pick<CustomizerSetup, 'fonts' | 'templates' | 'positions'>): Font[] {
	const out = new Map<string, Font>()
	for (const f of setup.fonts) out.set(f.key, f)
	for (const t of setup.templates) for (const s of t.textSlots) if (!out.has(s.font.key)) out.set(s.font.key, s.font)
	for (const p of setup.positions) for (const f of p.fonts) if (!out.has(f.key)) out.set(f.key, f)
	return [...out.values()]
}

/** The print area's size in pixels at the print's dpi, without its bleed: a version 1 print file. */
export function printPixels(size: PrintSize): { width: number; height: number } {
	return { width: Math.round((size.widthMm / 25.4) * size.dpi), height: Math.round((size.heightMm / 25.4) * size.dpi) }
}

/** A version 2 print file: round((mm + 2 × bleed) / 25.4 × dpi) each way, as the engine checks it. */
export function printPx(size: PrintSize): { width: number; height: number } {
	const bleed = 2 * (size.bleedMm ?? 0)
	return { width: Math.round(((size.widthMm + bleed) / 25.4) * size.dpi), height: Math.round(((size.heightMm + bleed) / 25.4) * size.dpi) }
}

export function printCoverScale(area: Box, size: PrintSize): number {
	const px = printPixels(size)
	return Math.max(px.width / area.width, px.height / area.height)
}

/** Millimetres on the print as the mockup's pixels: the print area spans the print's width. */
export const mmToMockup = (area: Box, size: PrintSize, mm: number) => (mm * area.width) / size.widthMm

export function coverBox(area: Box, width: number, height: number): Box {
	const s = Math.max(area.width / width, area.height / height)
	return centred(area, width * s, height * s)
}

/** A photo cropped to fill a template's box, centred on it, in the print area's coordinates. */
export function coverSlot(slot: Box, width: number, height: number): Box {
	const box = coverBox(slot, width, height)
	return { ...box, x: toHundredths(slot.x + box.x), y: toHundredths(slot.y + box.y) }
}

export function centredBox(area: Box, aspect: number, fraction = 0.4): Box {
	const width = area.width * fraction
	return centred(area, width, width / aspect)
}

const toHundredths = (n: number) => Math.round(n * 100) / 100

const centred = (area: Box, width: number, height: number): Box => ({
	x: toHundredths((area.width - width) / 2),
	y: toHundredths((area.height - height) / 2),
	width: toHundredths(width),
	height: toHundredths(height)
})

let counter = 0
export const layerId = (type: Layer['type']) => `${type}-${Date.now().toString(36)}${(counter++).toString(36)}`

export const addLayer = (doc: DesignDocument, layer: Layer): DesignDocument => ({ ...doc, layers: [...doc.layers, layer] })

export const removeLayer = (doc: DesignDocument, id: string): DesignDocument => ({ ...doc, layers: doc.layers.filter((l) => l.id !== id) })

export function updateLayer<L extends Layer>(doc: DesignDocument, id: string, patch: Partial<Omit<L, 'id' | 'type'>>): DesignDocument {
	return { ...doc, layers: doc.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as Layer) : l)) }
}

export function moveLayer(doc: DesignDocument, id: string, direction: 'up' | 'down'): DesignDocument {
	const from = doc.layers.findIndex((l) => l.id === id)
	const to = from + (direction === 'up' ? 1 : -1)
	if (from < 0 || to < 0 || to >= doc.layers.length) return doc
	const layers = [...doc.layers]
	;[layers[from], layers[to]] = [layers[to], layers[from]]
	return { ...doc, layers }
}

export function setBackground(doc: DesignDocument, colour: string | null): DesignDocument {
	const { background: _, ...rest } = doc
	return colour ? { ...rest, background: colour } : rest
}

/**
 * The draft started from a template: the last template's boxes are emptied off its side, and each
 * box of words starts with its own words, font, colour and size. Free layers stay where they are.
 */
export function applyTemplate(draft: Draft, template: Template): Draft {
	const sides = { ...draft.sides }
	const old = draft.template
	for (const [key, doc] of Object.entries(sides)) {
		if (old && doc.layers.some((l) => l.slot)) sides[key] = { ...doc, layers: doc.layers.filter((l) => !l.slot) }
	}
	const doc = sides[template.side] ?? emptyDocument()
	const words: TextLayer[] = template.textSlots
		.filter((s) => s.text.trim())
		.map((s) => ({
			id: `slot-${s.id}`.replace(/[^a-zA-Z0-9_-]/g, '-'),
			type: 'text',
			slot: s.id,
			x: s.x,
			y: s.y,
			width: s.width,
			height: s.height,
			rotation: 0,
			opacity: 1,
			text: s.text,
			font: s.font.key,
			color: s.color,
			font_size: s.fontSize,
			align: s.align
		}))
	sides[template.side] = { ...doc, layers: [...doc.layers, ...words] }
	return { template: template.id, sides }
}

/** The draft with no template: its boxes' layers go with it. */
export function dropTemplate(draft: Draft): Draft {
	const sides: Record<string, DesignDocument> = {}
	for (const [key, doc] of Object.entries(draft.sides)) sides[key] = { ...doc, layers: doc.layers.filter((l) => !l.slot) }
	return { template: null, sides }
}

export const normaliseRotation = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

export const SIZE_STEP = 1.1
export const TURN_STEP = 15
const MIN_LAYER_SIDE = 8

export const canResize = (layer: Box, factor: number) => layer.width * factor >= MIN_LAYER_SIDE && layer.height * factor >= MIN_LAYER_SIDE

export function scaleLayer(layer: Layer, factor: number): Partial<Layer> {
	const width = layer.width * factor
	const height = layer.height * factor
	const patch: Partial<TextLayer> = {
		x: layer.x + (layer.width - width) / 2,
		y: layer.y + (layer.height - height) / 2,
		width,
		height
	}
	if (layer.type === 'text') patch.font_size = layer.font_size * factor
	return patch
}

export const SHAPE_NAMES: Record<ShapeKind, string> = { rect: 'Rectangle', circle: 'Circle', heart: 'Heart', star: 'Star' }

export function layerLabel(layer: Layer): string {
	switch (layer.type) {
		case 'image':
			return 'Photo'
		case 'text':
			return `Words: ${layer.text}`
		case 'shape':
			return SHAPE_NAMES[layer.shape]
		case 'sticker':
			return 'Sticker'
	}
}

/** What the canvas shows, said once for a screen reader: "Front: photo, words “Asha”". */
export function summarise(label: string, doc: DesignDocument): string {
	const parts = doc.layers.map((l) => (l.type === 'text' ? `words “${l.text.replace(/\n/g, ' ')}”` : layerLabel(l).toLowerCase()))
	if (doc.background) parts.unshift('a background colour')
	return `${label}: ${parts.length ? parts.join(', ') : 'nothing yet'}`
}

export const LINE_HEIGHT = 1.2

export type History<T = DesignDocument> = { past: T[]; present: T; future: T[] }

const DEPTH = 100

export function startHistory(): History<DesignDocument>
export function startHistory<T>(doc: T): History<T>
export function startHistory<T>(doc?: T): History<T> {
	return { past: [], present: doc ?? (emptyDocument() as T), future: [] }
}

export function commit<T>(h: History<T>, next: T): History<T> {
	if (next === h.present) return h
	return { past: [...h.past, h.present].slice(-DEPTH), present: next, future: [] }
}

export function undo<T>(h: History<T>): History<T> {
	const previous = h.past.at(-1)
	return previous ? { past: h.past.slice(0, -1), present: previous, future: [h.present, ...h.future] } : h
}

export function redo<T>(h: History<T>): History<T> {
	const [next, ...future] = h.future
	return next ? { past: [...h.past, h.present], present: next, future } : h
}

export const PRINT_COLOURS: { name: string; hex: string }[] = [
	{ name: 'Black', hex: '#111827' },
	{ name: 'White', hex: '#ffffff' },
	{ name: 'Grey', hex: '#9ca3af' },
	{ name: 'Red', hex: '#e11d48' },
	{ name: 'Orange', hex: '#f97316' },
	{ name: 'Yellow', hex: '#facc15' },
	{ name: 'Green', hex: '#16a34a' },
	{ name: 'Blue', hex: '#0ea5e9' },
	{ name: 'Indigo', hex: '#4f46e5' },
	{ name: 'Purple', hex: '#a855f7' },
	{ name: 'Pink', hex: '#f9a8d4' },
	{ name: 'Cream', hex: '#fde68a' }
]
