/**
 * Files a store asks shoppers to send with an order (GoCommerce D444, ext/order-files): a
 * product's, kept with its bag line, and one for the whole order at checkout.
 *
 * Everything here is an extra on a bag and a checkout that must work without it: an older
 * connector, another backend or a store with the feature off asks for nothing, and every read
 * fails quietly to "nothing asked".
 */
import { toast } from 'svelte-sonner'

export type OrderFileAccept = 'images_pdf' | 'images' | 'pdf'
export type OrderFileAsk = { productId: string; label: string; required: boolean; accept: OrderFileAccept }
export type OrderFileAsks = {
	order: { label: string; required: boolean } | null
	products: OrderFileAsk[]
	maxBytes: number
}
export type OrderFile = {
	id: string
	lineId: string | null
	orderLineId: string | null
	label: string
	filename: string
	contentType: string
	size: number
	url?: string
	downloadUrl?: string
}

type OrderFileService = {
	asks?: (productIds: string[]) => Promise<OrderFileAsks>
	list?: (q: { cartId?: string | null }) => Promise<OrderFile[]>
	upload?: (q: { cartId?: string | null; lineId?: string | null; file: Blob; filename?: string }) => Promise<OrderFile>
	remove?: (q: { cartId?: string | null; id: string }) => Promise<void>
}

export const MAX_BYTES = 10 << 20
const NONE: OrderFileAsks = { order: null, products: [], maxBytes: MAX_BYTES }

// Reflect.get, as for WhatsApp: a connector from before the service answers nothing instead of
// failing the build.
async function service(): Promise<OrderFileService | undefined> {
	const { services } = await import('kitcommerce.config')
	return Reflect.get(services as object, 'orderFileService') as OrderFileService | undefined
}

export async function loadAsks(productIds: string[]): Promise<OrderFileAsks> {
	try {
		return (await (await service())?.asks?.(productIds)) ?? NONE
	} catch {
		return NONE
	}
}

export async function listFiles(cartId: string | null | undefined): Promise<OrderFile[]> {
	if (!cartId) return []
	try {
		return (await (await service())?.list?.({ cartId })) ?? []
	} catch {
		return []
	}
}

/** Sends a file for a bag line, or for the whole order without `lineId`. Throws the engine's sentence. */
export async function uploadFile(cartId: string, lineId: string | null, file: File): Promise<OrderFile> {
	const svc = await service()
	if (!svc?.upload) throw new Error('This store does not take files with orders.')
	return svc.upload({ cartId, lineId, file, filename: file.name })
}

export async function removeFile(cartId: string, id: string): Promise<void> {
	await (await service())?.remove?.({ cartId, id })
}

/** The `accept` attribute for what a file may be. */
export function inputAccept(accept: OrderFileAccept = 'images_pdf'): string {
	if (accept === 'images') return 'image/*'
	if (accept === 'pdf') return 'application/pdf,.pdf'
	return 'image/*,application/pdf,.pdf'
}

/** A sentence for a file the browser can already tell is wrong, before it is sent; "" when it may go. */
export function precheck(file: File, accept: OrderFileAccept = 'images_pdf', maxBytes = MAX_BYTES): string {
	if (file.size > maxBytes) return `That file is ${(file.size / (1 << 20)).toFixed(1)} MB. Files can be up to ${Math.round(maxBytes / (1 << 20))} MB.`
	if (file.size === 0) return 'That file is empty.'
	const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
	const image = file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name)
	if (accept === 'pdf' && !pdf) return 'Please choose a PDF.'
	if (accept === 'images' && !image) return 'Please choose a photo or picture.'
	if (accept === 'images_pdf' && !pdf && !image) return 'Please choose a photo or a PDF.'
	return ''
}

export function fileSize(bytes: number): string {
	if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`
	return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/**
 * The file chosen on a product page, sent once the add button has put the product in the bag: the
 * picker and the button sit in different components (and the button twice: in the buy box and in
 * the phone's sticky bar). Keyed by product, so another product's page starts empty.
 */
export const pickedFile = $state<{ productId: string; file: File | null }>({ productId: '', file: null })

/**
 * The bag's files and what its products ask for, shared by every bag line and the checkout, so a
 * file sent from one shows in the others.
 */
export const bagFiles = $state<{ cartId: string; files: OrderFile[]; asks: OrderFileAsks; key: string }>({
	cartId: '',
	files: [],
	asks: NONE,
	key: ''
})

type Bag = { id?: string; lineItems?: { id: string; productId?: string; title?: string }[] } | null | undefined

/** Reads the bag's files and asks again when the bag or its products changed since the last read. */
export async function refreshBag(cart: Bag, force = false) {
	const cartId = cart?.id ?? ''
	const products = [...new Set((cart?.lineItems ?? []).map((l) => String(l.productId ?? '')).filter(Boolean))].sort()
	const key = `${cartId}|${products.join(',')}`
	if (!force && key === bagFiles.key) return
	bagFiles.key = key
	// The bag's files are read only when the store asks for one. A store without the module (asks
	// answers nothing without a request) used to get a 404 for every bag read, and the order's
	// confirmation page logged one for the bag the order had just used up (theme audit, 28 Dec 2026).
	const asks = await loadAsks(products)
	const asked = !!asks.order || asks.products.length > 0
	const files = asked ? await listFiles(cartId) : []
	if (bagFiles.key !== key) return
	bagFiles.cartId = cartId
	bagFiles.asks = asks
	bagFiles.files = files
}

export function askFor(productId: string | undefined): OrderFileAsk | undefined {
	return bagFiles.asks.products.find((a) => a.productId === String(productId ?? ''))
}

export function fileFor(lineId: string | null): OrderFile | undefined {
	return bagFiles.files.find((f) => (f.lineId ?? null) === lineId)
}

/** Keeps a file just sent, in place of the one it replaced. */
export function keep(file: OrderFile) {
	bagFiles.files = [...bagFiles.files.filter((f) => (f.lineId ?? null) !== (file.lineId ?? null)), file]
}

export function drop(id: string) {
	bagFiles.files = bagFiles.files.filter((f) => f.id !== id)
}

/** Required files the bag still lacks, as sentences naming each. */
export function missing(cart: Bag): string[] {
	const out: string[] = []
	if (bagFiles.asks.order?.required && !fileFor(null)) out.push(bagFiles.asks.order.label)
	for (const l of cart?.lineItems ?? []) {
		const a = askFor(l.productId)
		if (a?.required && !fileFor(l.id)) out.push(`${a.label} for ${l.title ?? 'an item'}`)
	}
	return out
}

/**
 * Sends the file picked on the product page, once its product is in the bag. The newest line of
 * that product is the one just added. A failure is said and the bag line offers the upload again.
 */
export async function sendPicked(productId: string, cart: Bag) {
	if (pickedFile.productId !== productId || !pickedFile.file || !cart?.id) return
	const file = pickedFile.file
	const line = [...(cart.lineItems ?? [])].reverse().find((l) => String(l.productId) === productId)
	if (!line) return
	pickedFile.file = null
	try {
		keep(await uploadFile(cart.id, line.id, file))
	} catch (err) {
		toast.error('Your file was not sent', {
			description: `${(err as Error)?.message || 'Please try again.'} You can add it from your bag.`
		})
	}
}
