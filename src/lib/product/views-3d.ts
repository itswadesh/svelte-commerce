/**
 * A product's own 3D model or 360° photos (GoCommerce ext/product-3d, T166): what the merchant
 * uploaded to turn the piece round. Nothing here makes a view up: a product without one, a store
 * with the plugin off or a connector without the service shows the photos as it always has.
 */

export type ViewPicture = { url: string; alt: string }
/** A point the merchant named `anchor_<name>` in the model: metres in model space, and its +Z axis. */
export type ViewAnchor = { name: string; position: [number, number, number]; normal: [number, number, number] }

export type ProductView = {
	/** The variant it shows, or null for every variant. */
	variantId: string | null
	kind: 'model' | 'spin'
	model: { url: string; mime: string; sizeBytes: number; sizeMm: { x: number; y: number; z: number } | null; anchors: ViewAnchor[] } | null
	frames: ViewPicture[]
	poster: ViewPicture | null
}

/**
 * Words engraved on the model at one of its named anchors, supplied by a plugin such as the
 * customizer: cut into the surface there, in the face the shopper chose.
 */
export type Engraving = {
	anchor: string
	/** One entry a line, as the shopper typed them (a blank line between two is kept). */
	lines: string[]
	/** A family the page has already loaded, as the photo preview draws it; the 3D view waits for it. */
	font?: { family: string; weight?: number }
	/** The merchant's ink for the place, a #rrggbb colour: it tints the floor of the cut. */
	ink?: string
	align?: 'left' | 'center' | 'right'
	/** The place's box on its close-up photo: only its shape, width over height, is used here. */
	box?: { width: number; height: number }
}

const PLUGIN = 'product-3d'

type Product3dService = { bySlug?: (slug: string) => Promise<{ views?: ProductView[] } | null> }
type PluginList = { list?: () => Promise<{ data?: Array<{ key?: string }> } | null | undefined> }

/**
 * The product's views, or none. The engine is asked only while the store lists the plugin as on;
 * the connector keeps that list a minute and the store record has already read it, so a store with
 * the view off costs no request. A 404 (no view, product not on sale) and any failure read as none.
 */
export async function loadProductViews(services: object, slug: string): Promise<ProductView[]> {
	const svc = Reflect.get(services, 'product3dService') as Product3dService | undefined
	if (!slug || typeof svc?.bySlug !== 'function') return []
	const plugins = (Reflect.get(services, 'pluginService') ?? Reflect.get(services, 'pluginsService')) as PluginList | undefined
	try {
		const listed = await plugins?.list?.()
		if (!listed?.data?.some((p) => p?.key === PLUGIN)) return []
		const found = await svc.bySlug(slug)
		return Array.isArray(found?.views) ? found.views.filter(usable) : []
	} catch {
		return []
	}
}

const usable = (v: ProductView) => (v?.kind === 'model' && !!v.model?.url) || (v?.kind === 'spin' && v.frames?.length > 0)

/** The view of the chosen variant, else the one for every variant, else none. */
export function pickView(views: readonly ProductView[] | null | undefined, variantId: string | number | null | undefined): ProductView | null {
	if (!views?.length) return null
	const id = variantId === null || variantId === undefined || variantId === '' ? null : String(variantId)
	return (id !== null && views.find((v) => v.variantId === id)) || views.find((v) => v.variantId === null) || null
}

/**
 * Each engraving with words whose anchor the model has, with that anchor; one naming an anchor it
 * lacks, or with nothing but blank lines, is left out, and so is a second one at the same anchor.
 */
export function placeEngravings(anchors: readonly ViewAnchor[] | null | undefined, engravings: readonly Engraving[] | null | undefined) {
	if (!anchors?.length || !engravings?.length) return []
	const byName = new Map(anchors.map((a) => [a.name, a]))
	const seen = new Set<string>()
	return engravings.flatMap((e) => {
		const anchor = byName.get(e?.anchor)
		if (!anchor || seen.has(anchor.name) || !Array.isArray(e.lines) || !e.lines.some((l) => l?.trim())) return []
		seen.add(anchor.name)
		return [{ key: anchor.name, engraving: e, anchor }]
	})
}

/**
 * The order a spin's frames are fetched in: the first, then the half turn, the quarters, the
 * eighths… so a shopper who drags before every frame has arrived already turns the whole way
 * round, coarsely, and each pass fills in between.
 */
export function spinLoadOrder(count: number): number[] {
	const order: number[] = []
	const seen = new Set<number>()
	for (let parts = 1; seen.size < count && parts <= count * 2; parts *= 2) {
		for (let k = 0; k < parts; k++) {
			const i = Math.floor((k * count) / parts)
			if (!seen.has(i)) {
				seen.add(i)
				order.push(i)
			}
		}
	}
	for (let i = 0; i < count; i++) if (!seen.has(i)) order.push(i)
	return order
}

/** The frame `steps` on from `from`, round the turn either way. */
export function turnFrame(from: number, steps: number, count: number): number {
	if (count <= 0) return 0
	return (((from + Math.round(steps)) % count) + count) % count
}

/** The nearest frame to `wanted` that has arrived, so a drag never shows a blank. */
export function nearestLoaded(wanted: number, loaded: ReadonlySet<number>, count: number): number {
	if (loaded.has(wanted) || !loaded.size) return wanted
	for (let d = 1; d < count; d++) {
		const back = turnFrame(wanted, -d, count)
		if (loaded.has(back)) return back
		const on = turnFrame(wanted, d, count)
		if (loaded.has(on)) return on
	}
	return wanted
}

// The widths the gallery's own pictures come in, so a spin frame and a photo share the resizer's cache.
const FRAME_WIDTHS = [480, 640, 768, 1024, 1280]

/** The resized width a spin frame is fetched at for a stage this many CSS pixels wide. */
export function frameWidth(stageWidth: number, pixelRatio = 1): number {
	const wanted = Math.ceil(stageWidth * Math.min(Math.max(pixelRatio, 1), 2))
	return FRAME_WIDTHS.find((w) => w >= wanted) ?? FRAME_WIDTHS[FRAME_WIDTHS.length - 1]
}
