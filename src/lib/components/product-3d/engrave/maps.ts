/**
 * The cut, as three textures made from the words' mask: a colour map (the floor of each letter
 * darker, tinted by the merchant's ink), a roughness/metalness map (the floor duller than the
 * polish round it), and a normal map from the letters' shape, so each letter has walls the light
 * catches. Outside the letters the colour map is clear, and the metal's own surface shows.
 *
 * Rows are written bottom first, the order a DataTexture uploads them in, so v runs up the words.
 */

export type RGB = [number, number, number]

export type Look = {
	/** The metal's colour, linear. */
	base: RGB
	/** The floor of the cut, linear. */
	recess: RGB
	baseRoughness: number
	recessRoughness: number
	metalness: number
	/** The floor's metalness: a cut filled with dark ink is duller than bare metal. */
	recessMetalness?: number
}

export type Maps = {
	width: number
	height: number
	/** RGBA, sRGB: the cut's colour, and where the cut is. */
	color: Uint8Array
	/** RGBA, linear: G roughness and B metalness, as three reads them. */
	orm: Uint8Array
	/** RGBA, linear: a tangent-space normal, +v up. */
	normal: Uint8Array
	/** Where the words are across the texture, 0–1, left to right: what the camera frames. */
	ink: [number, number]
	scratch: Float32Array[]
}

export function newMaps(width: number, height: number): Maps {
	const n = width * height
	return {
		width,
		height,
		color: new Uint8Array(n * 4),
		orm: new Uint8Array(n * 4),
		normal: new Uint8Array(n * 4),
		ink: [0, 1],
		scratch: [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)]
	}
}

/** A box blur of radius r, rows then columns, `passes` times: close to a Gaussian by the third. */
export function boxBlur(src: Float32Array, dst: Float32Array, tmp: Float32Array, w: number, h: number, r: number, passes = 2) {
	r = Math.max(0, Math.floor(r))
	if (r === 0) {
		if (dst !== src) dst.set(src)
		return dst
	}
	let from = src
	for (let p = 0; p < passes; p++) {
		blurRows(from, tmp, w, h, r)
		blurCols(tmp, dst, w, h, r)
		from = dst
	}
	return dst
}

function blurRows(src: Float32Array, out: Float32Array, w: number, h: number, r: number) {
	const scale = 1 / (2 * r + 1)
	for (let y = 0; y < h; y++) {
		const row = y * w
		let sum = 0
		// Past the edge counts as clear: the texture's border is always outside the words.
		for (let i = 0; i <= r && i < w; i++) sum += src[row + i]
		for (let x = 0; x < w; x++) {
			out[row + x] = sum * scale
			const add = x + r + 1
			const drop = x - r
			if (add < w) sum += src[row + add]
			if (drop >= 0) sum -= src[row + drop]
		}
	}
}

function blurCols(src: Float32Array, out: Float32Array, w: number, h: number, r: number) {
	const scale = 1 / (2 * r + 1)
	for (let x = 0; x < w; x++) {
		let sum = 0
		for (let i = 0; i <= r && i < h; i++) sum += src[i * w + x]
		for (let y = 0; y < h; y++) {
			out[y * w + x] = sum * scale
			const add = y + r + 1
			const drop = y - r
			if (add < h) sum += src[add * w + x]
			if (drop >= 0) sum -= src[drop * w + x]
		}
	}
}

const smooth = (a: number, b: number, x: number) => {
	const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
	return t * t * (3 - 2 * t)
}

/** Linear 0–1 to an sRGB byte. */
export const toSRGB8 = (c: number) => {
	const v = Math.min(1, Math.max(0, c))
	return Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055))
}

/**
 * The maps for a mask (RGBA bytes, the words in its alpha). `wall` is about 4% of the letters'
 * size, in pixels: how far in from a letter's edge its wall runs down to the floor.
 *
 * The cut lies inside each letter's outline, as a graver's does: the metal round the letter stays
 * flat and polished, the letter's edge is where the wall starts, and its inside is darker and
 * duller the deeper it goes. A stroke too thin to reach a floor reads as the V a graver leaves.
 */
export function engraveMaps(mask: { data: ArrayLike<number>; width: number; height: number }, wall: number, look: Look, reuse?: Maps | null): Maps {
	const { width: w, height: h } = mask
	const maps = reuse && reuse.width === w && reuse.height === h ? reuse : newMaps(w, h)
	const [m, depth, tmp, edge] = maps.scratch
	const n = w * h
	let left = w
	let right = -1
	for (let i = 0; i < n; i++) {
		const a = (m[i] = mask.data[4 * i + 3] / 255)
		if (a > 0.1) {
			const x = i % w
			if (x < left) left = x
			if (x > right) right = x
		}
	}
	maps.ink = right >= left ? [left / w, (right + 1) / w] : [0.5, 0.5]

	const r = Math.max(1, Math.round(wall / 1.6))
	// The letter's coverage, softened by a pixel so its outline is smooth at any angle.
	boxBlur(m, edge, tmp, w, h, 1, 1)
	// Depth: 0 at the outline (where the blurred mask crosses one half), 1 a wall's width inside.
	boxBlur(m, depth, tmp, w, h, r)
	for (let i = 0; i < n; i++) depth[i] = smooth(0.5, 0.97, depth[i])

	// Steep enough that a wall turns about 45° to the light: depth climbs 0 to 1 in about 1.2·r px.
	const k = 1.3 * r
	const base = look.base.map(toSRGB8)
	const recess = look.recess.map(toSRGB8)
	const metal = Math.round(255 * Math.min(1, Math.max(0, look.metalness)))
	const recessMetal = Math.round(255 * Math.min(1, Math.max(0, look.recessMetalness ?? look.metalness)))
	const { color, orm, normal } = maps
	for (let y = 0; y < h; y++) {
		const out = (h - 1 - y) * w
		const up = Math.max(0, y - 1) * w
		const down = Math.min(h - 1, y + 1) * w
		for (let x = 0; x < w; x++) {
			const i = y * w + x
			const o = 4 * (out + x)
			// The texture's own edge stays clear and flat: a face that runs past the box reads it there.
			if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) {
				color.set(base, o)
				color[o + 3] = 0
				orm[o] = 255
				orm[o + 1] = Math.round(255 * look.baseRoughness)
				orm[o + 2] = metal
				orm[o + 3] = 255
				normal[o] = normal[o + 1] = 128
				normal[o + 2] = normal[o + 3] = 255
				continue
			}
			const hx = (depth[i + 1] - depth[i - 1]) / 2
			const hy = (depth[down + x] - depth[up + x]) / 2
			// The cut goes in: z = -k·depth, so the normal is (k·∂d/∂u, k·∂d/∂v, 1), and v runs up.
			let nx = k * hx
			let ny = -k * hy
			const len = Math.hypot(nx, ny, 1)
			nx /= len
			ny /= len
			const nz = 1 / len
			// The whole letter is in shadow; the deeper, the darker and duller.
			const cut = Math.max(0.85 * edge[i], depth[i])
			color[o] = Math.round(base[0] + (recess[0] - base[0]) * cut)
			color[o + 1] = Math.round(base[1] + (recess[1] - base[1]) * cut)
			color[o + 2] = Math.round(base[2] + (recess[2] - base[2]) * cut)
			color[o + 3] = Math.round(255 * smooth(0.02, 0.5, edge[i]))
			orm[o] = 255
			orm[o + 1] = Math.round(255 * (look.baseRoughness + (look.recessRoughness - look.baseRoughness) * cut))
			orm[o + 2] = Math.round(metal + (recessMetal - metal) * cut)
			orm[o + 3] = 255
			normal[o] = Math.round((nx * 0.5 + 0.5) * 255)
			normal[o + 1] = Math.round((ny * 0.5 + 0.5) * 255)
			normal[o + 2] = Math.round((nz * 0.5 + 0.5) * 255)
			normal[o + 3] = 255
		}
	}
	return maps
}

/**
 * The floor of the cut: the metal darkened as a recess is, and tinted toward the merchant's ink
 * (#1a1a1a, the engine's default, reads as an oxidised cut; a gold ink as a bright one).
 */
export function recessColour(base: RGB, ink: RGB | null): RGB {
	const tint = ink ?? [0.01, 0.01, 0.01]
	// Darker than the polish ever reflects, so the words read whatever the metal mirrors round them.
	return [0, 1, 2].map((i) => (base[i] + (tint[i] - base[i]) * 0.55) * 0.3) as RGB
}
