import { FONTS, googleFamily } from '$lib/composer/theme-tokens'
import { sameOriginFontsHref } from '$lib/fonts'
import { allFonts, normaliseSetup, printPixels, type Charge, type CustomizerSetup, type DesignDocument, type Font, type TextLayer } from './document'
import { FONT_WEIGHT, fontOf } from './draw'

export type Upload = { uploadId: string; url: string; width: number; height: number; dpi?: number | null }

export type FileRef = { side: string; uploadId: string }

/** A version 2 document (D630): the sides the shopper put anything on, or the engraved positions. */
export type DocumentV2 =
	| { version: 2; template_id?: string; sides: { key: string; background: string | null; layers: DesignDocument['layers'] }[] }
	| { version: 2; engravings: { position: string; lines: string[]; font: string }[] }

export type DesignSave =
	| { productId: string; variantId: string; previewUploadId: string; printUploadId: string; document: DesignDocument }
	| { productId: string; variantId: string; document: DocumentV2; prints: FileRef[]; previews: FileRef[] }

export type SavedDesign = { designId: string; previewUrl: string; charge?: Charge }

type CustomizerService = {
	setup?: (productId: string) => Promise<Parameters<typeof normaliseSetup>[0] | null>
	upload?: (file: Blob, filename?: string, options?: { dpi?: number }) => Promise<Upload>
	saveDesign?: (design: DesignSave) => Promise<SavedDesign>
}

const customizer = (services: object) => Reflect.get(services, 'customizerService') as CustomizerService | undefined

export async function loadSetup(services: object, productId: string | number | undefined): Promise<CustomizerSetup | null> {
	const svc = customizer(services)
	if (!productId || !svc?.setup || !svc.upload || !svc.saveDesign) return null
	try {
		const raw = await svc.setup(String(productId))
		if (!raw) return null
		const setup = normaliseSetup(raw)
		// A shape this editor cannot draw is a product page without the editor, not a broken one.
		if (setup.mode === 'print' ? !setup.sides.length : !setup.positions.length) return null
		return setup
	} catch {
		return null
	}
}

async function service(): Promise<Required<CustomizerService>> {
	const { services } = await import('kitcommerce.config')
	return customizer(services as object) as Required<CustomizerService>
}

/** A photo or a preview; with `dpi`, a print file, which the engine stamps with that resolution. */
export async function upload(file: Blob, filename?: string, dpi?: number): Promise<Upload> {
	const svc = await service()
	return dpi ? svc.upload(file, filename, { dpi }) : svc.upload(file, filename)
}

export async function saveDesign(design: DesignSave): Promise<SavedDesign> {
	return (await service()).saveDesign(design)
}

export class ShopperError extends Error {}

/** The engine's engraving refusals are written for the shopper (they name the line and the character). */
const SAID_AS_IS = new Set(['engraving_too_long', 'engraving_character', 'engraving_empty'])

export function shopperMessage(err: unknown, fallback: string, tooLarge = fallback): string {
	if (err instanceof ShopperError) return err.message
	const e = err as { status?: unknown; code?: unknown; message?: unknown } | null
	if (typeof e?.code === 'string' && SAID_AS_IS.has(e.code) && typeof e.message === 'string' && e.message) return e.message
	if (e?.code === 'design_charge_currency') return 'This design can be bought in the store’s own currency only. Switch the currency back and try again.'
	if (e?.status === 413) return tooLarge
	if (e?.status === 429) return 'Too many tries in the last hour. Please wait a while and try again.'
	if (e?.status === 503) return 'The store is busy right now. Please try again in a moment.'
	return fallback
}

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
const MAX_PHOTO_PIXELS = 12_000_000
const UNREADABLE = 'This photo cannot be opened here. Choose a JPEG or PNG photo.'

/** Twice the largest print the setup makes: more pixels than that never reach paper. */
export const photoCap = (setup: Pick<CustomizerSetup, 'sides'>) => {
	const largest = Math.max(1000, ...setup.sides.map((s) => Math.max(s.printPx.width, s.printPx.height, ...Object.values(printPixels(s.printSize)))))
	return 2 * largest
}

/**
 * The engine takes only JPEG and PNG, and refuses some it could read but that cost too much to
 * (16-bit PNGs, progressive CMYK JPEGs); what a canvas writes it always takes.
 */
export async function preparePhoto(file: File, cap: number): Promise<{ blob: Blob; picture: ImageBitmap }> {
	const img = new Image()
	img.src = URL.createObjectURL(file)
	try {
		await new Promise((resolve, reject) => {
			img.onload = resolve
			img.onerror = () => reject(new ShopperError(UNREADABLE))
		})
		if (!img.naturalWidth || !img.naturalHeight) throw new ShopperError(UNREADABLE)
		const scale = Math.min(
			1,
			cap / Math.max(img.naturalWidth, img.naturalHeight),
			Math.sqrt(MAX_PHOTO_PIXELS / (img.naturalWidth * img.naturalHeight))
		)
		const canvas = Object.assign(document.createElement('canvas'), {
			width: Math.round(img.naturalWidth * scale),
			height: Math.round(img.naturalHeight * scale)
		})
		const ctx = canvas.getContext('2d', { willReadFrequently: true })
		if (!ctx) throw new ShopperError(UNREADABLE)
		ctx.imageSmoothingQuality = 'high'
		// Drawn smaller straight from the image element, Chrome decodes a large JPEG at a reduced
		// scale; an ImageBitmap of the file would first hold the whole original.
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
		const type = file.type !== 'image/jpeg' && hasTransparency(ctx, canvas.width, canvas.height) ? 'image/png' : 'image/jpeg'
		const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9))
		const picture = await createImageBitmap(canvas)
		canvas.width = canvas.height = 0
		if (!blob) {
			picture.close()
			throw new ShopperError(UNREADABLE)
		}
		return { blob, picture }
	} finally {
		URL.revokeObjectURL(img.src)
	}
}

function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
	const data = ctx.getImageData(0, 0, width, height).data
	for (let i = 3; i < data.length; i += 4) if (data[i] < 255) return true
	return false
}

const loadedFonts = new Set<string>()

/**
 * A theme font loads as the theme loads it; a print font (D630) by its family, at the one weight
 * every face is drawn at.
 */
export const googleFamilyOf = (f: Font) =>
	f.source !== 'print' && Object.hasOwn(FONTS, f.key) ? googleFamily(FONTS[f.key]) : `${f.family.replaceAll(' ', '+')}:wght@${FONT_WEIGHT}`

/** A canvas draws words in a fallback face until the font has arrived, and would print them so. */
export async function loadFonts(setup: Pick<CustomizerSetup, 'fonts' | 'templates' | 'positions'>): Promise<void> {
	const fonts = allFonts(setup)
	const google = fonts
		.filter((f) => f.source === 'print' || Object.hasOwn(FONTS, f.key))
		.map(googleFamilyOf)
		.filter((g) => !loadedFonts.has(g))
	if (google.length) {
		const link = document.createElement('link')
		link.rel = 'stylesheet'
		link.href = sameOriginFontsHref('https://fonts.googleapis.com/css2?' + google.map((g) => 'family=' + g).join('&') + '&display=swap')
		await new Promise((resolve) => {
			link.onload = link.onerror = resolve
			document.head.appendChild(link)
		})
		google.forEach((g) => loadedFonts.add(g))
	}
	await Promise.all(fonts.map((f) => document.fonts.load(`${FONT_WEIGHT} 32px "${f.family}"`).catch(() => [])))
}

/** A face's Devanagari and latin-ext subsets, which hold ₹, load only for words that use them. */
export async function loadGlyphs(setup: { fonts: Font[] }, words: Pick<TextLayer, 'text' | 'font' | 'font_size'>[]): Promise<void> {
	await Promise.all(words.map((w) => document.fonts.load(fontOf(w, setup), w.text).catch(() => [])))
}
