/**
 * The engravings on a loaded model: one overlay per engraved place, made of that place's own faces
 * and a copy of its metal's material with the cut's maps on it. Typing redraws the maps into the
 * same textures (one upload, no new GPU memory); only a new box shape or a new texture size makes
 * new ones, and the old ones are disposed there and then.
 */
import { Color, DataTexture, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshStandardMaterial, NoColorSpace, RGBAFormat, SRGBColorSpace, UnsignedByteType } from 'three'
import type { BufferGeometry, Material, Object3D } from 'three'
import type { Engraving, ViewAnchor } from '$lib/product/views-3d'
import { placeEngravings } from '$lib/product/views-3d'
import type { Focus } from './camera'
import type { Mask, MaskSpec } from './layout'
import { engraveMaps, recessColour, type Look, type Maps, type RGB } from './maps'
import { anchorUp, collectTriangles, fitSurface, patchGeometry, patchSize, type Fit, type Soup } from './surface'

export type Raster = (spec: MaskSpec) => Promise<Mask>

type Textures = { color: DataTexture; orm: DataTexture; normal: DataTexture }

export type Place = {
	anchor: string
	aspect: number
	fit: Fit
	size: { width: number; height: number }
	geometry: BufferGeometry | null
	material: MeshStandardMaterial | null
	textures: Textures | null
	maps: Maps | null
	mesh: Mesh | null
	/** What the textures show, so an update that changes nothing here draws nothing. */
	drawn: string
}

/** Raised when a named place is not on the model's surface; the caller shows the photo instead. */
export class NoSurfaceError extends Error {
	constructor(readonly anchor: string) {
		super(`The model has no surface at its anchor "${anchor}"`)
	}
}

/** A box's width over its height; a place with no box reads as a long line. */
export const aspectOf = (box?: { width: number; height: number } | null) => (box && box.width > 0 && box.height > 0 ? box.width / box.height : 4)

/** The texture for a patch: `longest` px along its longer side, the other in proportion, in fours. */
export function textureSize(size: { width: number; height: number }, longest: number) {
	const a = size.width / size.height
	const round = (n: number) => Math.max(32, Math.round(n / 4) * 4)
	return a >= 1 ? { width: round(longest), height: round(longest / a) } : { width: round(longest * a), height: round(longest) }
}

const SHARED_MAPS = [
	'map',
	'alphaMap',
	'aoMap',
	'bumpMap',
	'displacementMap',
	'emissiveMap',
	'lightMap',
	'metalnessMap',
	'normalMap',
	'roughnessMap',
	'clearcoatMap',
	'clearcoatNormalMap',
	'clearcoatRoughnessMap',
	'sheenColorMap',
	'sheenRoughnessMap',
	'specularIntensityMap',
	'specularColorMap',
	'iridescenceMap',
	'iridescenceThicknessMap',
	'transmissionMap',
	'thicknessMap',
	'anisotropyMap'
] as const

/** The metal as the cut sees it: its colour and polish, and the floor's, tinted by the ink. */
export function lookOf(material: Material, ink?: string | null): Look {
	const m = material as Partial<MeshStandardMaterial>
	const c = m.color?.isColor ? m.color : new Color(0.83, 0.69, 0.22)
	const base: RGB = [c.r, c.g, c.b]
	let tint: RGB | null = null
	if (ink && /^#[0-9a-f]{6}$/i.test(ink)) {
		// The merchant's ink is a CSS colour, sRGB; three keeps colours linear.
		const t = new Color(ink)
		tint = [t.r, t.g, t.b]
	}
	const baseRoughness = typeof m.roughness === 'number' ? Math.min(1, Math.max(0, m.roughness)) : 0.3
	const metalness = typeof m.metalness === 'number' ? m.metalness : 1
	// How dark the ink is, 0–1: a dark fill (the engine's default) dulls the floor toward a matte
	// oxide; a bright one leaves it metal.
	const dark = tint ? 1 - Math.max(...tint) : 1
	return {
		base,
		recess: recessColour(base, tint),
		baseRoughness,
		recessRoughness: Math.min(1, Math.max(0.6, baseRoughness + 0.4)),
		metalness,
		recessMetalness: metalness * (1 - 0.5 * dark)
	}
}

function overlayMaterial(base: Material, textures: Textures): MeshStandardMaterial {
	const src = base as MeshStandardMaterial
	const m = src.isMeshStandardMaterial ? (src.clone() as MeshStandardMaterial) : new MeshStandardMaterial({ metalness: 1, roughness: 0.3 })
	// The copy shares the metal's own textures, which are mapped by the model's UVs, not the patch's.
	for (const key of SHARED_MAPS) if (key in m) (m as unknown as Record<string, unknown>)[key] = null
	m.name = 'engraving'
	m.color.setRGB(1, 1, 1)
	m.map = textures.color
	m.roughness = 1
	m.metalness = 1
	m.roughnessMap = textures.orm
	m.metalnessMap = textures.orm
	m.normalMap = textures.normal
	m.normalScale.set(1, 1)
	m.transparent = true
	m.depthWrite = false
	// Drawn on the very faces it copies: pulled a hair toward the camera so it always wins.
	m.polygonOffset = true
	m.polygonOffsetFactor = -1
	m.polygonOffsetUnits = -4
	return m
}

function texture(data: Uint8Array, width: number, height: number, srgb: boolean, anisotropy: number) {
	const t = new DataTexture(data, width, height, RGBAFormat, UnsignedByteType)
	t.colorSpace = srgb ? SRGBColorSpace : NoColorSpace
	t.generateMipmaps = true
	t.minFilter = LinearMipmapLinearFilter
	t.magFilter = LinearFilter
	// Read at a slant inside a band: anisotropic filtering keeps the letters sharp there.
	t.anisotropy = anisotropy
	t.needsUpdate = true
	return t
}

export class EngravingLayer {
	readonly places = new Map<string, Place>()
	private soup: Soup | null = null
	private version = 0

	constructor(
		private root: Object3D,
		private opts: { raster: Raster; textureSize: number; anisotropy?: number }
	) {}

	private surface() {
		return (this.soup ??= collectTriangles(this.root, (o) => o.userData?.engraving === true))
	}

	/** The place at an anchor, fitted to the model once and sized to the box's shape. */
	place(anchor: ViewAnchor, aspect: number): Place | null {
		const old = this.places.get(anchor.name)
		if (old && Math.abs(old.aspect - aspect) < 1e-6) return old
		const fit = old?.fit ?? fitSurface(this.surface(), anchor, anchorUp(this.root, anchor))
		const size = fit && patchSize(fit, aspect)
		if (!fit || !size) return null
		// A new shape of box: the old patch's faces and textures no longer fit it.
		if (old) this.release(old)
		const place: Place = { anchor: anchor.name, aspect, fit, size, geometry: null, material: null, textures: null, maps: null, mesh: null, drawn: '' }
		this.places.set(anchor.name, place)
		return place
	}

	/**
	 * Draws each engraving at its place and hides any place no longer engraved. A newer call takes
	 * over from one still waiting for its font, which then stops without drawing.
	 */
	async update(engravings: readonly Engraving[], anchors: readonly ViewAnchor[]): Promise<void> {
		const version = ++this.version
		const shown = new Set<string>()
		for (const { engraving: e, anchor } of placeEngravings(anchors, engravings)) {
			const place = this.place(anchor, aspectOf(e.box))
			if (!place) throw new NoSurfaceError(anchor.name)
			shown.add(anchor.name)
			const family = e.font?.family || 'serif'
			const tex = textureSize(place.size, this.opts.textureSize)
			const drawn = JSON.stringify([e.lines, family, e.font?.weight ?? 400, e.ink ?? '', e.align ?? 'center', tex.width, tex.height])
			if (place.drawn !== drawn) {
				const mask = await this.opts.raster({ lines: e.lines, family, weight: e.font?.weight, align: e.align, width: tex.width, height: tex.height })
				if (version !== this.version) return
				this.paint(place, mask, lookOf(place.fit.material, e.ink))
				place.drawn = drawn
			}
			if (place.mesh) place.mesh.visible = true
		}
		for (const [name, place] of this.places) if (!shown.has(name) && place.mesh) place.mesh.visible = false
	}

	private paint(place: Place, mask: Mask, look: Look) {
		const anisotropy = this.opts.anisotropy ?? 1
		// About 4% of the letters' size: wide enough to see as a wall, narrow enough to keep a hairline.
		const wall = Math.min(8, Math.max(1.2, mask.size * 0.04))
		const maps = engraveMaps(mask, wall, look, place.maps)
		place.maps = maps
		const t = place.textures
		if (t && t.color.image.data === maps.color) {
			// The same arrays, redrawn: upload them again into the textures there already are.
			t.color.needsUpdate = t.orm.needsUpdate = t.normal.needsUpdate = true
		} else {
			if (t) for (const x of Object.values(t)) x.dispose()
			place.textures = {
				color: texture(maps.color, maps.width, maps.height, true, anisotropy),
				orm: texture(maps.orm, maps.width, maps.height, false, anisotropy),
				normal: texture(maps.normal, maps.width, maps.height, false, anisotropy)
			}
			if (place.material) {
				place.material.map = place.textures.color
				place.material.roughnessMap = place.material.metalnessMap = place.textures.orm
				place.material.normalMap = place.textures.normal
			}
		}
		place.material ??= overlayMaterial(place.fit.material, place.textures!)
		place.geometry ??= patchGeometry(this.surface(), place.fit, place.size)
		if (!place.mesh) {
			const mesh = new Mesh(place.geometry, place.material)
			mesh.name = `engraving-${place.anchor}`
			mesh.userData.engraving = true
			mesh.renderOrder = 1
			this.root.add(mesh)
			place.mesh = mesh
		}
	}

	private release(place: Place) {
		place.mesh?.removeFromParent()
		place.geometry?.dispose()
		place.material?.dispose()
		if (place.textures) for (const t of Object.values(place.textures)) t.dispose()
		place.mesh = place.geometry = place.material = place.textures = place.maps = null
		place.drawn = ''
	}

	/** Draws every place again on the next update: a face, or a part of one, has arrived. */
	forgetDrawn() {
		for (const place of this.places.values()) place.drawn = ''
	}

	/** Everything the engravings put on the GPU, gone; a draw still waiting stops. */
	dispose() {
		this.version++
		for (const place of this.places.values()) this.release(place)
		this.places.clear()
		this.soup = null
	}
}

/**
 * What the camera needs to read a place's words: the box's height, and as much of its width as the
 * words take (never under half of it, so a word or two is not read from a hair's breadth away).
 */
export function focusOf(place: Place): Focus {
	const { fit, size } = place
	const [x0, x1] = place.maps?.ink ?? [0, 1]
	const half = Math.min(0.5, Math.max(0.25, 0.5 - x0, x1 - 0.5))
	return {
		kind: fit.kind,
		center: fit.origin,
		normal: fit.normal,
		up: fit.up,
		right: fit.right,
		radius: fit.radius,
		width: 2 * half * size.width,
		height: size.height,
		clearance: fit.clearance
	}
}
