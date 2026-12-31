import {
	LINE_HEIGHT,
	printCoverScale,
	printPx,
	type Box,
	type DesignDocument,
	type Font,
	type Layer,
	type Picture,
	type Position,
	type ShapeKind,
	type Surface,
	type TextLayer
} from './document'

/** Every font a setup offers has this weight; words are loaded and drawn at it. */
export const FONT_WEIGHT = 400

/** Every picture the editor draws, by its address: mockups, overlays, frames and position photos. */
export type Pictures = {
	images: Map<string, CanvasImageSource>
	photos: Map<string, ImageBitmap>
	stickers: Map<number, CanvasImageSource>
}

export type View = { kind: 'mockup'; scale: number } | { kind: 'print' }

/** iOS draws a canvas of more than about 16.7 megapixels blank. */
const MAX_CANVAS_PIXELS = 16_000_000

export const backingScale = (width: number, height: number, dpr: number) => Math.min(dpr, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)))

const MAX_PREVIEW_SIDE = 2000

export const previewView = (surface: { mockup: Picture }): View => ({
	kind: 'mockup',
	scale: Math.min(1, MAX_PREVIEW_SIDE / Math.max(surface.mockup.width, surface.mockup.height))
})

/** The print file's pixels: the side's print size with its bleed (a version 1 setup has none). */
export const printFilePx = (surface: Pick<Surface, 'printSize'>) => printPx(surface.printSize)

function canvasSize(surface: Surface, view: View): { width: number; height: number } {
	if (view.kind === 'print') return printFilePx(surface)
	return { width: Math.round(surface.mockup.width * view.scale), height: Math.round(surface.mockup.height * view.scale) }
}

/**
 * A side drawn on its mockup (the stage and the preview), or alone as its print file: clipped to
 * the print area with its corners rounded, and in the print file reaching on into the bleed, so
 * whatever is on the print area's edge is printed past it and trimmed off.
 */
export function drawDesign(ctx: CanvasRenderingContext2D, doc: DesignDocument, surface: Surface, pictures: Pictures, view: View) {
	const area = surface.printArea
	const { width, height } = canvasSize(surface, view)
	ctx.save()
	ctx.setTransform(1, 0, 0, 1, 0, 0)
	ctx.clearRect(0, 0, width, height)
	let bleedX = 0
	let bleedY = 0
	if (view.kind === 'mockup') {
		ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0)
		const mockup = pictures.images.get(surface.mockup.url)
		if (mockup) ctx.drawImage(mockup, 0, 0, surface.mockup.width, surface.mockup.height)
		ctx.translate(area.x, area.y)
	} else {
		const s = printCoverScale(area, surface.printSize)
		ctx.setTransform(s, 0, 0, s, (width - area.width * s) / 2, (height - area.height * s) / 2)
		bleedX = (width - area.width * s) / 2 / s
		bleedY = (height - area.height * s) / 2 / s
	}

	ctx.save()
	const outer = { x: -bleedX, y: -bleedY, width: area.width + 2 * bleedX, height: area.height + 2 * bleedY }
	roundedRect(ctx, outer.x, outer.y, outer.width, outer.height, area.radius > 0 ? area.radius + Math.max(bleedX, bleedY) : 0)
	ctx.clip()
	if (doc.background) {
		ctx.fillStyle = doc.background
		ctx.fillRect(outer.x, outer.y, outer.width, outer.height)
	}
	// A template's frame sits over the photos in its boxes and under everything else: its caption and
	// whatever the shopper adds stay readable on top of it.
	const frame = surface.template?.frame
	const framePicture = frame && pictures.images.get(frame.url)
	const framed = (l: Layer) => !!framePicture && l.type === 'image' && !!l.slot
	for (const layer of doc.layers) if (framed(layer)) drawLayer(ctx, layer, surface, pictures)
	if (framePicture) ctx.drawImage(framePicture, 0, 0, area.width, area.height)
	for (const layer of doc.layers) if (!framed(layer)) drawLayer(ctx, layer, surface, pictures)
	ctx.restore()

	if (view.kind === 'mockup' && surface.overlayUrl) {
		const overlay = pictures.images.get(surface.overlayUrl)
		ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0)
		if (overlay) ctx.drawImage(overlay, 0, 0, surface.mockup.width, surface.mockup.height)
	}
	ctx.restore()
}

function drawLayer(ctx: CanvasRenderingContext2D, layer: Layer, surface: Surface, pictures: Pictures) {
	const { width: w, height: h } = layer
	ctx.save()
	// A photo in a template's box is cropped to the box.
	const slot = layer.slot && layer.type === 'image' ? surface.template?.photoSlots.find((s) => s.id === layer.slot) : undefined
	if (slot) {
		ctx.beginPath()
		ctx.rect(slot.x, slot.y, slot.width, slot.height)
		ctx.clip()
	}
	ctx.globalAlpha = layer.opacity
	ctx.translate(layer.x + w / 2, layer.y + h / 2)
	ctx.rotate((layer.rotation * Math.PI) / 180)
	switch (layer.type) {
		case 'image': {
			const photo = pictures.photos.get(layer.upload_id)
			if (photo) ctx.drawImage(photo, -w / 2, -h / 2, w, h)
			break
		}
		case 'sticker': {
			const sticker = pictures.stickers.get(layer.sticker_media_id)
			if (sticker) ctx.drawImage(sticker, -w / 2, -h / 2, w, h)
			break
		}
		case 'shape':
			ctx.fillStyle = layer.color
			shapePath(ctx, layer.shape, w, h)
			ctx.fill()
			break
		case 'text': {
			ctx.fillStyle = layer.color
			ctx.font = fontOf(layer, surface)
			ctx.textAlign = layer.align
			ctx.textBaseline = 'middle'
			const lines = layer.text.split('\n')
			const step = layer.font_size * LINE_HEIGHT
			const x = layer.align === 'left' ? -w / 2 : layer.align === 'right' ? w / 2 : 0
			lines.forEach((line, i) => ctx.fillText(line, x, (i - (lines.length - 1) / 2) * step))
			break
		}
	}
	ctx.restore()
}

export function fontOf(layer: Pick<TextLayer, 'font' | 'font_size'>, setup: { fonts: Font[] }): string {
	const family = setup.fonts.find((f) => f.key === layer.font)?.family ?? 'sans-serif'
	return `${FONT_WEIGHT} ${layer.font_size}px "${family}"`
}

export function textBox(ctx: CanvasRenderingContext2D, layer: Pick<TextLayer, 'text' | 'font' | 'font_size'>, setup: { fonts: Font[] }) {
	ctx.save()
	ctx.font = fontOf(layer, setup)
	const lines = layer.text.split('\n')
	const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
	ctx.restore()
	return { width: Math.max(widest, layer.font_size * 0.5) + layer.font_size * 0.2, height: lines.length * layer.font_size * LINE_HEIGHT }
}

/** The size words fill a template's box at: the box's own, smaller only where the words would overflow it. */
export function slotFontSize(ctx: CanvasRenderingContext2D, layer: Pick<TextLayer, 'text' | 'font'>, box: Box, size: number, setup: { fonts: Font[] }) {
	const measured = textBox(ctx, { ...layer, font_size: size }, setup)
	return size * Math.min(1, box.width / measured.width, box.height / measured.height)
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
	const r = Math.max(0, Math.min(radius, w / 2, h / 2))
	ctx.beginPath()
	ctx.moveTo(x + r, y)
	ctx.arcTo(x + w, y, x + w, y + h, r)
	ctx.arcTo(x + w, y + h, x, y + h, r)
	ctx.arcTo(x, y + h, x, y, r)
	ctx.arcTo(x, y, x + w, y, r)
	ctx.closePath()
}

function shapePath(ctx: CanvasRenderingContext2D, shape: ShapeKind, w: number, h: number) {
	const at = (u: number, v: number): [number, number] => [-w / 2 + u * w, -h / 2 + v * h]
	ctx.beginPath()
	switch (shape) {
		case 'rect':
			ctx.rect(-w / 2, -h / 2, w, h)
			break
		case 'circle':
			ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, Math.PI * 2)
			break
		case 'heart':
			ctx.moveTo(...at(0.5, 0.25))
			ctx.bezierCurveTo(...at(0.5, 0), ...at(0, 0), ...at(0, 0.3))
			ctx.bezierCurveTo(...at(0, 0.6), ...at(0.5, 0.8), ...at(0.5, 1))
			ctx.bezierCurveTo(...at(0.5, 0.8), ...at(1, 0.6), ...at(1, 0.3))
			ctx.bezierCurveTo(...at(1, 0), ...at(0.5, 0), ...at(0.5, 0.25))
			break
		case 'star':
			for (let i = 0; i < 10; i++) {
				const r = i % 2 ? 0.19 : 0.5
				const a = -Math.PI / 2 + (i * Math.PI) / 5
				ctx.lineTo(...at(0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)))
			}
			break
	}
	ctx.closePath()
}

/** Engraved words on their position's photo, inside its box and turned with it: the live view and the preview. */
export function drawEngraving(
	ctx: CanvasRenderingContext2D,
	position: Position,
	lines: readonly string[],
	family: string,
	photo: CanvasImageSource | undefined,
	scale: number
) {
	const { width, height } = position.photo
	const box = position.box
	ctx.save()
	ctx.setTransform(1, 0, 0, 1, 0, 0)
	ctx.clearRect(0, 0, Math.round(width * scale), Math.round(height * scale))
	ctx.setTransform(scale, 0, 0, scale, 0, 0)
	if (photo) ctx.drawImage(photo, 0, 0, width, height)
	const shown = lines.length ? lines : []
	if (shown.some((l) => l)) {
		ctx.translate(box.x + box.width / 2, box.y + box.height / 2)
		ctx.rotate((box.rotation * Math.PI) / 180)
		const size = engravingSize(ctx, shown, family, box)
		ctx.font = `${FONT_WEIGHT} ${size}px "${family}"`
		ctx.fillStyle = position.ink
		ctx.textAlign = position.align
		ctx.textBaseline = 'middle'
		// A shade under the ink, so gold words read on a gold band as they would cut into it.
		ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
		ctx.shadowBlur = size * 0.04
		ctx.shadowOffsetY = size * 0.03
		const x = position.align === 'left' ? -box.width / 2 : position.align === 'right' ? box.width / 2 : 0
		const step = size * LINE_HEIGHT
		shown.forEach((line, i) => ctx.fillText(line, x, (i - (shown.length - 1) / 2) * step))
	}
	ctx.restore()
}

/** The largest size every line fits the box at, its lines stacked. */
export function engravingSize(ctx: CanvasRenderingContext2D, lines: readonly string[], family: string, box: Box): number {
	const byHeight = box.height / (Math.max(1, lines.length) * LINE_HEIGHT)
	ctx.save()
	ctx.font = `${FONT_WEIGHT} 100px "${family}"`
	const widest = Math.max(1, ...lines.map((l) => ctx.measureText(l).width))
	ctx.restore()
	return Math.max(1, Math.min(byHeight, (box.width * 0.96 * 100) / widest))
}

export function loadPicture(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const img = new Image()
		img.decoding = 'async'
		// A picture from another origin taints the canvas, so the design could not be exported.
		// Asked for with CORS, it loads only where it can be drawn and saved.
		if (new URL(url, location.href).origin !== location.origin) img.crossOrigin = 'anonymous'
		img.onload = () => resolve(img)
		img.onerror = () => reject(new Error(`Could not load ${url}`))
		img.src = url
	})
}

async function toBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg'): Promise<Blob> {
	const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9))
	canvas.width = canvas.height = 0
	if (!blob) throw new Error('Could not draw the design')
	return blob
}

export async function renderPng(doc: DesignDocument, surface: Surface, pictures: Pictures, view: View): Promise<Blob> {
	const canvas = document.createElement('canvas')
	Object.assign(canvas, canvasSize(surface, view))
	const ctx = canvas.getContext('2d')
	if (!ctx) throw new Error('Could not draw the design')
	drawDesign(ctx, doc, surface, pictures, view)
	return toBlob(canvas, 'image/png')
}

/** An engraving's preview: the position's photo with the words on it, at most 2000 pixels a side, as a JPEG. */
export async function renderEngraving(position: Position, lines: readonly string[], family: string, photo: CanvasImageSource): Promise<Blob> {
	const scale = Math.min(1, MAX_PREVIEW_SIDE / Math.max(position.photo.width, position.photo.height))
	const canvas = document.createElement('canvas')
	canvas.width = Math.round(position.photo.width * scale)
	canvas.height = Math.round(position.photo.height * scale)
	const ctx = canvas.getContext('2d')
	if (!ctx) throw new Error('Could not draw the engraving')
	drawEngraving(ctx, position, lines, family, photo, scale)
	return toBlob(canvas, 'image/jpeg')
}
