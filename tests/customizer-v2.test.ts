import { describe, expect, it } from 'vitest'
import {
	applyTemplate,
	draftIsEmpty,
	emptyDraft,
	mockupFor,
	normaliseSetup,
	printPx,
	summarise,
	surfaceOf,
	type CustomizerSetup,
	type Draft,
	type Font,
	type Layer,
	type Position
} from '$lib/customizer/document'
import { Designer } from '$lib/customizer/designer.svelte'
import { checkEngraving, countChars, fieldMessage, textProblem, trimLine, viewerEngravings } from '$lib/customizer/engraving'
import { designedTotal, engravingCharges, printCharges, sumCharges } from '$lib/customizer/price'
import { engravingDocument, engravingSave, fitDesign, printDocument, printSave, takesDesign, wordsProblem } from '$lib/customizer/save'
import { loadSetup, shopperMessage } from '$lib/customizer/service'
import { lineDesignCharge } from '$lib/customizer/line'

const inter: Font = { key: 'inter', family: 'Inter', subsets: ['latin', 'latin-ext', 'cyrillic'], source: 'theme' }
const greatVibes: Font = { key: 'great-vibes', family: 'Great Vibes', subsets: ['latin', 'latin-ext', 'vietnamese'], source: 'print' }
const cinzel: Font = { key: 'cinzel', family: 'Cinzel', subsets: ['latin', 'latin-ext'], source: 'print' }
const tiro: Font = { key: 'tiro-devanagari-hindi', family: 'Tiro Devanagari Hindi', subsets: ['latin', 'latin-ext', 'devanagari'], source: 'print' }

const mock = (url: string) => ({ url, width: 1000, height: 1200 })

/** A tee printed on two sides, as the connector reads the engine's setup of the second shape. */
const tee: CustomizerSetup = normaliseSetup({
	productId: '41',
	version: 2,
	mode: 'print',
	required: false,
	sides: [
		{
			key: 'front',
			label: 'Front',
			mockup: mock('/m/white.png'),
			overlayUrl: '/m/collar.png',
			printArea: { x: 300, y: 250, width: 400, height: 500, radius: 0 },
			printSize: { widthMm: 240, heightMm: 300, dpi: 150, bleedMm: 3, safeMm: 5 },
			printPx: { width: 1453, height: 1807 },
			charge: null,
			variantMockups: [{ variantId: '98', mockup: mock('/m/black.png') }]
		},
		{
			key: 'back',
			label: 'Back',
			mockup: mock('/m/back.png'),
			overlayUrl: null,
			printArea: { x: 300, y: 200, width: 400, height: 560, radius: 0 },
			printSize: { widthMm: 250, heightMm: 350, dpi: 150, bleedMm: 0, safeMm: 0 },
			printPx: { width: 1476, height: 2067 },
			charge: { amount: 150, amountMinor: 15000, currency: 'INR', display: '₹150.00' },
			variantMockups: []
		}
	],
	templates: [
		{
			id: 'polaroid',
			name: 'Polaroid',
			side: 'front',
			frame: { url: '/m/polaroid.png', width: 400, height: 500 },
			photoSlots: [{ id: 'photo', x: 30, y: 30, width: 340, height: 340 }],
			textSlots: [{ id: 'caption', x: 30, y: 400, width: 340, height: 60, font: greatVibes, color: '#1a1a1a', fontSize: 42, text: 'Goa, 2026', maxChars: 24, align: 'center' }]
		}
	],
	tools: { upload: true, text: true, shapes: true, background: true, stickers: false },
	fonts: [inter],
	stickers: [],
	minPhotoPx: 1000,
	consent: ''
})

const band: Position = {
	key: 'inside',
	label: 'Inside the band',
	photo: { url: '/m/band.jpg', width: 1200, height: 1200 },
	box: { x: 180, y: 520, width: 840, height: 160, rotation: -3 },
	maxLines: 2,
	maxChars: 20,
	fonts: [greatVibes, cinzel],
	align: 'center',
	ink: '#c9a227',
	charge: { amount: 300 },
	anchor: 'band-inner'
}
const tag: Position = { ...band, key: 'tag', label: 'Gift tag', maxLines: 1, maxChars: 16, fonts: [tiro], charge: null, anchor: null }

const ring = (multiple = true): CustomizerSetup =>
	normaliseSetup({ productId: '52', version: 2, mode: 'engrave', required: false, sides: [], positions: [band, tag], multiplePositions: multiple, fonts: [] })

const words = (id: string, text: string, over: Partial<Layer> = {}): Layer =>
	({ id, type: 'text', x: 10, y: 10, width: 200, height: 50, rotation: 0, opacity: 1, text, font: 'inter', color: '#111111', font_size: 40, align: 'center', ...over }) as Layer

const draftOf = (sides: Draft['sides'], template: string | null = null): Draft => ({ template, sides })

describe('the price with charges', () => {
	it('adds a side’s charge only once the design puts something on it', () => {
		expect(printCharges(tee, draftOf({ front: { version: 1, layers: [words('t', 'Asha')] } }))).toEqual([])
		const both = draftOf({ front: { version: 1, layers: [words('t', 'Asha')] }, back: { version: 1, background: '#ffffff', layers: [] } })
		expect(printCharges(tee, both)).toEqual([{ key: 'back', label: 'Back print', amount: 150 }])
		// An empty side costs nothing.
		expect(printCharges(tee, draftOf({ back: { version: 1, layers: [] } }))).toEqual([])
	})

	it('adds an engraving position’s charge only when it has words', () => {
		// The tag is free, and the band has no words.
		expect(engravingCharges(ring(), { inside: ['  ', ''], tag: ['Asha'] })).toEqual([])
		expect(engravingCharges(ring(), { inside: ['Asha & Ravi'] })).toEqual([{ key: 'inside', label: 'Inside the band engraving', amount: 300 }])
	})

	it('totals the variant, the design’s charges and each add-on, to the paisa', () => {
		expect(sumCharges([{ key: 'a', label: '', amount: 0.1 }, { key: 'b', label: '', amount: 0.2 }])).toBe(0.3)
		expect(designedTotal(599, 150, [{ price: 49 }, { price: 29.5 }])).toBe(827.5)
		expect(designedTotal(599, 0)).toBe(599)
	})
})

describe('engraved words, checked as the engine checks them', () => {
	it('trims each line the way Go’s TrimSpace does', () => {
		expect(trimLine('\u00a0 Asha\u0085 ')).toBe('Asha')
		// Go does not take a byte-order mark for a space; JavaScript's trim would.
		expect(trimLine('\ufeffAsha')).toBe('\ufeffAsha')
	})

	it('counts characters as code points', () => {
		expect(countChars('Asha')).toBe(4)
		expect(countChars('😀')).toBe(1)
		expect(countChars('आशा')).toBe(3)
	})

	it('says a line too long with the engine’s words, and the field its own', () => {
		const c = checkEngraving(band, ['Asha & Ravi forever and ever', ''], greatVibes)
		expect(c.errors).toEqual([
			{ line: 0, code: 'engraving_too_long', message: 'Inside the band (inside), line 1 is 28 characters; it takes 20' }
		])
		expect(fieldMessage(c.errors[0], band)).toBe('This line is 28 characters; it takes 20')
	})

	it('drops empty lines after the last words, trims the rest, and keeps an empty line between', () => {
		expect(checkEngraving(band, ['  Asha ', ''], greatVibes).lines).toEqual(['Asha'])
		expect(checkEngraving({ ...band, maxLines: 3 }, ['Asha', ' ', 'Ravi'], greatVibes).lines).toEqual(['Asha', '', 'Ravi'])
		expect(checkEngraving({ ...band, maxLines: 1 }, ['Asha', 'Ravi'], greatVibes).tooMany).toBe('Inside the band (inside) takes at most 1 lines')
	})

	it('refuses an emoji, naming it, its code point and the font', () => {
		const c = checkEngraving(band, ['Asha 😀'], greatVibes)
		expect(c.errors[0].code).toBe('engraving_character')
		expect(c.errors[0].message).toBe('Inside the band (inside), line 1: “😀” (U+1F600) is not in Great Vibes; choose another font or leave it out')
		expect(fieldMessage(c.errors[0], band)).toBe('“😀” (U+1F600) is not in Great Vibes; choose another font or leave it out')
	})

	it('refuses a character outside the font’s subsets, and takes it in a font that has them', () => {
		expect(textProblem('Жанна', cinzel, false)).toBe('“Ж” (U+0416) is not in Cinzel; choose another font or leave it out')
		expect(textProblem('Жанна', inter, false)).toBe('')
		expect(textProblem('आशा', tiro, false)).toBe('')
		expect(textProblem('आशा', greatVibes, false)).toMatch(/^“आ” \(U\+0906\) is not in Great Vibes/)
	})

	it('refuses control and format characters, bidi overrides among them', () => {
		expect(textProblem('Asha\tRavi', greatVibes, false)).toBe('a line cannot hold a line break or a tab; give each line on its own')
		expect(textProblem('Asha\u0007', greatVibes, false)).toBe('the control character U+0007 cannot be printed')
		expect(textProblem('\u202eahsA', greatVibes, false)).toBe('the invisible formatting character U+202E cannot be printed')
		expect(textProblem('As\u00adha', greatVibes, false)).toBe('the invisible formatting character U+00AD cannot be printed')
	})

	it('takes ZWJ and ZWNJ only in a font with the Devanagari subset', () => {
		expect(textProblem('क्\u200dष', tiro, false)).toBe('')
		expect(textProblem('Asha\u200dRavi', greatVibes, false)).toBe('the invisible formatting character U+200D cannot be printed')
	})

	it('lets a printed word layer break over lines, and nothing else', () => {
		expect(textProblem('ASHA\n07', inter, true)).toBe('')
		expect(textProblem('ASHA\n07', inter, false)).toBe('a line cannot hold a line break or a tab; give each line on its own')
	})

	it('checks nothing against a font with no subsets, as an engine before D630 does not', () => {
		expect(textProblem('😀', { family: 'Poppins', subsets: [] }, true)).toBe('')
	})

	it('hands the 3D viewer each engraved position that has an anchor, its lines kept apart', () => {
		expect(viewerEngravings([band, tag], { inside: [' Asha ', 'Ravi'], tag: ['Hi'] })).toEqual([
			{
				anchor: 'band-inner',
				lines: ['Asha', 'Ravi'],
				font: { family: 'Great Vibes', weight: 400 },
				ink: '#c9a227',
				align: 'center',
				box: { width: 840, height: 160 }
			}
		])
		expect(viewerEngravings([band], { inside: ['', ' '] })).toEqual([])
	})

	it('gives the 3D viewer the font the shopper picked, and a blank line between two words', () => {
		const [e] = viewerEngravings([band], { inside: ['', 'Ravi', ' '] }, { inside: 'cinzel' })
		expect(e.lines).toEqual(['', 'Ravi'])
		expect(e.font).toEqual({ family: 'Cinzel', weight: 400 })
		// A font key the place no longer offers falls back to its first.
		expect(viewerEngravings([band], { inside: ['A'] }, { inside: 'gone' })[0].font?.family).toBe('Great Vibes')
	})
})

describe('what a printed design sends', () => {
	const front = { version: 1 as const, layers: [words('t1', 'Asha')] }

	it('names a print and a preview for each side with anything on it, and for no other', () => {
		const draft = draftOf({ front, back: { version: 1, layers: [] } })
		const save = printSave(tee, draft, '98', { front: { preview: 'pv-front', print: 'pr-front' } })
		expect(save).toEqual({
			productId: '41',
			variantId: '98',
			document: { version: 2, sides: [{ key: 'front', background: null, layers: front.layers }] },
			prints: [{ side: 'front', uploadId: 'pr-front' }],
			previews: [{ side: 'front', uploadId: 'pv-front' }]
		})
	})

	it('sends both sides in the setup’s order, each with its background', () => {
		const draft = draftOf({ back: { version: 1, background: '#ffffff', layers: [] }, front })
		const doc = printDocument(tee, draft)
		expect(doc.sides.map((s) => [s.key, s.background])).toEqual([
			['front', null],
			['back', '#ffffff']
		])
	})

	it('names the template only while its side has something on it, and its boxes go with it', () => {
		const started = applyTemplate(emptyDraft(), tee.templates[0])
		expect(started.sides.front.layers).toEqual([
			expect.objectContaining({ type: 'text', slot: 'caption', text: 'Goa, 2026', font: 'great-vibes', font_size: 42, x: 30, y: 400 })
		])
		expect(printDocument(tee, started).template_id).toBe('polaroid')
		const elsewhere = draftOf({ front: { version: 1, layers: [] }, back: { version: 1, layers: [words('b', 'Back', { slot: 'caption' })] } }, 'polaroid')
		const doc = printDocument(tee, elsewhere)
		expect(doc.template_id).toBeUndefined()
		expect(doc.sides[0].layers[0]).not.toHaveProperty('slot')
	})

	it('falls back to a version 1 design of the one side for an engine before D630', () => {
		const old = normaliseSetup({
			productId: '7',
			mockup: mock('/m/case.png'),
			overlayUrl: null,
			printArea: { x: 0, y: 0, width: 400, height: 800, radius: 40 },
			printSize: { widthMm: 75, heightMm: 150, dpi: 300 },
			tools: tee.tools,
			fonts: [{ key: 'inter', family: 'Inter' }],
			stickers: [],
			minPhotoPx: 1000,
			consent: ''
		})
		expect([old.version, old.sides.map((s) => s.key), old.sides[0].printPx]).toEqual([1, ['front'], { width: 886, height: 1772 }])
		expect(printSave(old, draftOf({ front }), '9', { front: { preview: 'pv', print: 'pr' } })).toEqual({
			productId: '7',
			variantId: '9',
			previewUploadId: 'pv',
			printUploadId: 'pr',
			document: front
		})
	})

	it('makes each print file the side’s print size with its bleed, at its dpi', () => {
		expect(printPx(tee.sides[0].printSize)).toEqual(tee.sides[0].printPx)
		expect(printPx(tee.sides[1].printSize)).toEqual(tee.sides[1].printPx)
	})

	it('refuses words the engine would, before anything uploads', () => {
		expect(wordsProblem(tee, draftOf({ front: { version: 1, layers: [words('t', 'Asha 😀')] } }))).toBe(
			'Front: “😀” (U+1F600) is not in Inter; choose another font or leave it out.'
		)
		const long = draftOf({ front: { version: 1, layers: [words('t', 'x'.repeat(25), { slot: 'caption', font: 'great-vibes' })] } }, 'polaroid')
		expect(wordsProblem(tee, long)).toMatch(/is 25 characters; it takes 24\.$/)
		expect(wordsProblem(tee, draftOf({ front }))).toBe('')
	})
})

describe('what an engraving sends', () => {
	it('names only the positions with words, a preview for each and no print', () => {
		const save = engravingSave(ring(), '120', { words: { inside: ['Asha & Ravi', '20.12.2026'], tag: ['  '] }, fonts: { inside: 'cinzel' } }, { inside: 'pv-in' })
		expect(save).toEqual({
			productId: '52',
			variantId: '120',
			document: { version: 2, engravings: [{ position: 'inside', lines: ['Asha & Ravi', '20.12.2026'], font: 'cinzel' }] },
			prints: [],
			previews: [{ side: 'inside', uploadId: 'pv-in' }]
		})
	})

	it('uses a position’s first font until another is picked', () => {
		expect(engravingDocument(ring(), { words: { tag: ['आशा'] }, fonts: {} }).document.engravings).toEqual([
			{ position: 'tag', lines: ['आशा'], font: 'tiro-devanagari-hindi' }
		])
	})

	it('refuses two positions where the piece takes one, and words it cannot engrave', () => {
		expect(() => engravingDocument(ring(false), { words: { inside: ['Asha'], tag: ['Ravi'] }, fonts: {} })).toThrow(/one place only/)
		expect(() => engravingDocument(ring(), { words: { inside: ['Asha 😀'] }, fonts: {} })).toThrow(/U\+1F600/)
		expect(() => engravingDocument(ring(), { words: {}, fonts: {} })).toThrow(/Type the words/)
	})
})

describe('the mode a setup is drawn in', () => {
	it('reads an engraving with positions and no sides, and a print with sides', () => {
		const r = ring()
		expect([r.mode, r.sides.length, r.positions.map((p) => p.key), r.required]).toEqual(['engrave', 0, ['inside', 'tag'], false])
		expect([tee.mode, tee.sides.map((s) => s.key), tee.required]).toEqual(['print', ['front', 'back'], false])
	})

	it('draws without the editor a setup it cannot draw', async () => {
		const services = (raw: object | null) => ({
			customizerService: { setup: async () => raw, upload: async () => ({}), saveDesign: async () => ({}) }
		})
		expect(await loadSetup(services({ productId: '1', version: 2, mode: 'print', sides: [], fonts: [] }), 1)).toBeNull()
		expect(await loadSetup(services({ productId: '1', version: 2, mode: 'engrave', positions: [], fonts: [] }), 1)).toBeNull()
		expect((await loadSetup(services({ productId: '52', version: 2, mode: 'engrave', positions: [band], fonts: [] }), 52))?.mode).toBe('engrave')
		expect(await loadSetup({}, 1)).toBeNull()
	})

	it('draws each side on the chosen variant’s own mockup, else the side’s', () => {
		expect(mockupFor(tee.sides[0], '98').url).toBe('/m/black.png')
		expect(mockupFor(tee.sides[0], '97').url).toBe('/m/white.png')
		expect(surfaceOf(tee, tee.sides[0], '98', 'polaroid').template?.id).toBe('polaroid')
		expect(surfaceOf(tee, tee.sides[1], '98', 'polaroid').template).toBeNull()
	})
})

describe('designing both sides', () => {
	it('keeps each side’s layers apart, and Undo lands on the side it changed', () => {
		const d = new Designer(tee)
		d.add(words('f', 'Front words'))
		d.showSide('back')
		expect(d.doc.layers).toEqual([])
		d.add(words('b', 'Back words'))
		d.showSide('front')
		d.undo()
		expect(d.side).toBe('back')
		expect(d.doc.layers).toEqual([])
		expect(d.draft.sides.front.layers.map((l) => l.id)).toEqual(['f'])
	})

	it('starts a template on its side, and takes its boxes away with it', () => {
		const d = new Designer(tee)
		d.showSide('back')
		d.useTemplate('polaroid')
		expect(d.side).toBe('front')
		expect(d.doc.layers.map((l) => l.slot)).toEqual(['caption'])
		d.useTemplate(null)
		expect(d.doc.layers).toEqual([])
		expect(d.draft.template).toBeNull()
	})

	it('is empty until a side has something on it, and says what each side shows', () => {
		expect(draftIsEmpty(tee, draftOf({ front: { version: 1, layers: [] } }))).toBe(true)
		expect(summarise('Front', { version: 1, layers: [words('t', 'Asha')] })).toBe('Front: words “Asha”')
		expect(summarise('Back', { version: 1, background: '#fff', layers: [] })).toBe('Back: a background colour')
	})
})

describe('a same-design add-on', () => {
	const grip = normaliseSetup({
		productId: '60',
		version: 2,
		mode: 'print',
		sides: [{ ...tee.sides[0], key: 'front', printArea: { x: 0, y: 0, width: 200, height: 200, radius: 100 }, charge: null, variantMockups: [] }],
		tools: { upload: true, text: true, shapes: false, background: true, stickers: false },
		fonts: [inter]
	})

	it('lays the design onto the add-on’s print area by the cover factor, centred, then nudged', () => {
		const doc = { version: 1 as const, layers: [words('t', 'Asha', { x: 0, y: 0, width: 400, height: 500, font_size: 40, slot: 'caption' })] }
		const fitted = fitDesign(doc, { x: 0, y: 0, width: 400, height: 500 }, { x: 0, y: 0, width: 200, height: 200 })
		expect(fitted.layers[0]).toMatchObject({ x: 0, y: -25, width: 200, height: 250, font_size: 20 })
		expect(fitted.layers[0]).not.toHaveProperty('slot')
		const nudged = fitDesign(doc, { x: 0, y: 0, width: 400, height: 500 }, { x: 0, y: 0, width: 200, height: 200 }, { zoom: 1, dx: 0.1, dy: 0 })
		expect(nudged.layers[0].x).toBe(20)
	})

	it('is offered only where the add-on takes every layer of the design', () => {
		expect(takesDesign(grip, { version: 1, layers: [words('t', 'Asha')] })).toBe(true)
		expect(takesDesign(grip, { version: 1, layers: [words('t', 'Asha', { font: 'great-vibes' })] })).toBe(false)
		expect(takesDesign(grip, { version: 1, layers: [{ id: 's', type: 'shape', shape: 'heart', color: '#e11d48', x: 0, y: 0, width: 9, height: 9, rotation: 0, opacity: 1 }] })).toBe(false)
		expect(takesDesign(ring(), { version: 1, layers: [] })).toBe(false)
	})
})

describe('a designed bag line', () => {
	it('says what its design adds, and nothing when it adds nothing', () => {
		expect(lineDesignCharge({ designCharge: 150 })).toBe(150)
		expect(lineDesignCharge({ designCharge: null })).toBeNull()
		expect(lineDesignCharge({})).toBeNull()
	})

	it('tells a shopper the engine’s engraving refusal, and plain words for a charge in another currency', () => {
		expect(shopperMessage({ status: 422, code: 'engraving_character', message: 'Inside the band (inside), line 1: “😀” …' }, 'x')).toBe(
			'Inside the band (inside), line 1: “😀” …'
		)
		expect(shopperMessage({ status: 409, code: 'design_charge_currency', message: 'conflict' }, 'x')).toMatch(/store’s own currency/)
	})
})
