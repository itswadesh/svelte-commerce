import { describe, expect, it, vi } from 'vitest'
import { BufferAttribute, CylinderGeometry, Group, LatheGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Vector2, Vector3 } from 'three'
import { drawMask, ensureFont, fontOf, layoutLines, type FontSet, type TextContext } from '$lib/components/product-3d/engrave/layout'
import { easeInOutCubic, focusPose, poseAt, samePose, tiltFor, turnDuration, upright, type Focus } from '$lib/components/product-3d/engrave/camera'
import { collectTriangles, fitSurface, patchGeometry, patchSize, unroll } from '$lib/components/product-3d/engrave/surface'
import { engraveMaps, recessColour, toSRGB8 } from '$lib/components/product-3d/engrave/maps'
import { aspectOf, EngravingLayer, focusOf, NoSurfaceError, textureSize, type Raster } from '$lib/components/product-3d/engrave/layer'
import type { Engraving, ViewAnchor } from '$lib/product/views-3d'

// A face 0.5 px wide a character at 1 px: measured widths are just characters × size × 0.5.
const measure = (text: string, size: number) => [...text].length * size * 0.5

describe('laying the words out in the place’s box', () => {
	it('keeps each line on its own row, a blank one included', () => {
		const out = layoutLines(['Asha & Ravi', '', '20.12.2026'], measure, { width: 1000, height: 300 })
		expect(out.lines.map((l) => l.text)).toEqual(['Asha & Ravi', '', '20.12.2026'])
		const ys = out.lines.map((l) => l.y)
		expect(ys[1]).toBeCloseTo(150)
		expect(ys[2] - ys[1]).toBeCloseTo(ys[1] - ys[0])
		expect(ys[1] - ys[0]).toBeCloseTo(out.size * 1.2)
	})

	it('fits the longest line to the width, inside the margin', () => {
		const out = layoutLines(['A much longer line of words', 'Hi'], measure, { width: 1000, height: 400 })
		expect(measure('A much longer line of words', out.size)).toBeCloseTo(1000 * 0.88, 5)
		expect(out.size * 1.2 * 2).toBeLessThan(400 * 0.88)
	})

	it('fits a short line to the height, so a word or two fills the box', () => {
		const out = layoutLines(['Asha'], measure, { width: 1000, height: 200 })
		expect(out.size).toBeCloseTo((200 * 0.88) / 1.2, 5)
		expect(out.lines[0]).toMatchObject({ x: 500, y: 100 })
	})

	it('puts a left or right line against the margin', () => {
		expect(layoutLines(['A'], measure, { width: 1000, height: 200 }, { align: 'left' }).lines[0].x).toBeCloseTo(60)
		expect(layoutLines(['A'], measure, { width: 1000, height: 200 }, { align: 'right' }).lines[0].x).toBeCloseTo(940)
	})

	it('quotes the family, and takes nothing that would break out of it', () => {
		expect(fontOf('Great Vibes', 41.234)).toBe('400 41.23px "Great Vibes"')
		expect(fontOf('Bad" , serif', 10, 700)).toBe('700 10px "Bad , serif"')
	})
})

describe('the font, before anything is drawn', () => {
	function fakeContext() {
		const calls: string[] = []
		const ctx = {
			font: '',
			fillStyle: '',
			textAlign: 'start',
			textBaseline: 'alphabetic',
			clearRect: () => calls.push('clear'),
			fillText: (t: string) => calls.push(`fill ${t}`),
			measureText: (t: string) => ({ width: measure(t, parseFloat(ctx.font.split(' ')[1])) }),
			getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) })
		}
		return { ctx: ctx as unknown as TextContext, calls }
	}

	it('waits for the face and its characters to load, then draws', async () => {
		let release!: () => void
		const fonts: FontSet = { load: vi.fn(() => new Promise<void>((r) => (release = r))), check: vi.fn(() => true) }
		const { ctx, calls } = fakeContext()
		const sized = vi.fn(() => ctx)
		const drawing = drawMask({ lines: ['Asha', 'Ravi'], family: 'Great Vibes', width: 200, height: 80 }, sized, fonts)
		await Promise.resolve()
		expect(fonts.load).toHaveBeenCalledWith('400 64px "Great Vibes"', 'AshaRavi')
		// Nothing touches the canvas while the face is on its way: it would draw in a fallback.
		expect(sized).not.toHaveBeenCalled()
		expect(calls).toEqual([])
		release()
		const mask = await drawing
		expect(sized).toHaveBeenCalledWith(200, 80)
		expect(calls).toEqual(['clear', 'fill Asha', 'fill Ravi'])
		expect(mask).toMatchObject({ width: 200, height: 80, fontReady: true })
	})

	it('still draws when the face cannot load, and says so', async () => {
		const fonts: FontSet = { load: () => Promise.reject(new Error('offline')), check: () => false }
		const { ctx, calls } = fakeContext()
		const mask = await drawMask({ lines: ['Asha'], family: 'Cinzel', width: 100, height: 40 }, () => ctx, fonts)
		expect(mask.fontReady).toBe(false)
		expect(calls).toContain('fill Asha')
		expect(await ensureFont(undefined, 'x', 'y')).toBe(false)
	})
})

// The inside of a band, 17 mm across and 5 mm wide: an open cylinder with its normals turned in.
function band(radius = 0.0085, width = 0.005) {
	const g = new CylinderGeometry(radius, radius, width, 160, 6, true)
	const n = g.attributes.normal as BufferAttribute
	for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
	const mesh = new Mesh(g, new MeshStandardMaterial({ color: 0xffc356, metalness: 1, roughness: 0.15 }))
	const root = new Group()
	root.add(mesh)
	return root
}

// A gift tag 30 × 17 mm, its face toward +z.
function tag() {
	const root = new Group()
	root.add(new Mesh(new PlaneGeometry(0.03, 0.017, 12, 8), new MeshStandardMaterial({ color: 0xffc356, metalness: 1, roughness: 0.2 })))
	return root
}

// A slim comfort-fit band as a jeweller models one: a domed inner wall, rounded edges, a flat outside.
const COMFORT = { inner: 0.00875, dome: 0.00022, width: 0.0032, thick: 0.0019, fillet: 0.00055 }
function comfortBand() {
	const { inner, dome, width, thick, fillet: f } = COMFORT
	const half = width / 2
	const wall = (y: number) => inner - dome * (1 - (y / half) ** 2)
	const pts: Vector2[] = []
	const arc = (cx: number, cy: number, a0: number, a1: number) => {
		for (let i = 1; i <= 8; i++) {
			const a = a0 + ((a1 - a0) * i) / 8
			pts.push(new Vector2(cx + f * Math.cos(a), cy + f * Math.sin(a)))
		}
	}
	for (let i = 0; i <= 24; i++) {
		const y = -(half - f) + (i / 24) * (width - 2 * f)
		pts.push(new Vector2(wall(y), y))
	}
	const top = wall(half - f)
	arc(top + f, half - f, Math.PI, Math.PI / 2)
	arc(inner + thick - f, half - f, Math.PI / 2, 0)
	arc(inner + thick - f, -(half - f), 0, -Math.PI / 2)
	arc(top + f, -(half - f), -Math.PI / 2, -Math.PI)
	const g = new LatheGeometry(pts, 200)
	// The solid's normals face out of the metal, so the inner wall's face the axis.
	const n = g.attributes.normal as BufferAttribute
	const p = g.attributes.position as BufferAttribute
	if (n.getX(12) * p.getX(12) + n.getZ(12) * p.getZ(12) > 0) for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i))
	const root = new Group()
	root.add(new Mesh(g, new MeshStandardMaterial({ color: 0xffc356, metalness: 1, roughness: 0.14 })))
	return root
}

const inside: ViewAnchor = { name: 'band-inner', position: [0, 0, -0.0085], normal: [0, 0, 1] }
const face: ViewAnchor = { name: 'gift-tag', position: [0.002, 0, 0], normal: [0, 0, 1] }

describe('finding the place on the model', () => {
	it('reads the inside of a band as a bend round its axis, the words’ up along it', () => {
		const fit = fitSurface(collectTriangles(band()), inside, new Vector3(0, 1, 0))!
		expect(fit.kind).toBe('curved')
		expect(fit.radius).toBeGreaterThan(0.0085 * 0.95)
		expect(fit.radius).toBeLessThan(0.0085 * 1.05)
		expect(fit.up.y).toBeCloseTo(1, 3)
		expect(fit.right.x).toBeCloseTo(1, 3)
		expect(fit.span.v1).toBeCloseTo(0.0025, 4)
		expect(fit.span.v0).toBeCloseTo(-0.0025, 4)
		// Round the bend, never the far wall.
		expect(fit.span.u1).toBeLessThan(0.0085 * Math.PI * 0.6)
	})

	it('reads a comfort-fit band the same way: its rounded edges do not turn the words on end', () => {
		const anchor: ViewAnchor = { name: 'band-inner', position: [0, 0, -(COMFORT.inner - COMFORT.dome)], normal: [0, 0, 1] }
		const fit = fitSurface(collectTriangles(comfortBand()), anchor, new Vector3(0, 1, 0))!
		expect(fit.kind).toBe('curved')
		expect(fit.radius).toBeGreaterThan(0.0085 * 0.95)
		expect(fit.radius).toBeLessThan(0.0085 * 1.05)
		expect(fit.up.y).toBeGreaterThan(0.999)
		expect(Math.abs(fit.right.x)).toBeGreaterThan(0.999)
		// Across the band's width, inside its edges.
		expect(fit.span.v1).toBeLessThanOrEqual(COMFORT.width / 2)
		expect(fit.span.v1).toBeGreaterThan(COMFORT.width / 2 - 2 * COMFORT.fillet)
		expect(fit.span.v0).toBeGreaterThanOrEqual(-COMFORT.width / 2)
	})

	it('takes only the anchor’s own piece, not another lying in the same plane beside it', () => {
		const root = tag()
		const other = new Mesh(new PlaneGeometry(0.03, 0.017, 12, 8), new MeshStandardMaterial())
		other.position.x = -0.04
		root.add(other)
		root.updateMatrixWorld(true)
		const fit = fitSurface(collectTriangles(root), face)!
		expect(fit.span.u0).toBeGreaterThanOrEqual(-0.015 - 0.002 - 1e-9)
		expect(fit.span.u1).toBeLessThanOrEqual(0.015 - 0.002 + 1e-9)
	})

	it('maps a letter round the bend by arc length, so it keeps its width', () => {
		const fit = fitSurface(collectTriangles(band()), inside)!
		const at = (deg: number) => new Vector3(Math.sin((deg * Math.PI) / 180) * 0.0085, 0.001, -Math.cos((deg * Math.PI) / 180) * 0.0085)
		const [u30, v30, h30] = unroll(fit, at(30))
		// Within half a percent of the true arc, 30° of a 17 mm ring.
		expect(Math.abs(u30 / ((0.0085 * Math.PI) / 6) - 1)).toBeLessThan(0.005)
		expect(v30).toBeCloseTo(0.001, 4)
		expect(Math.abs(h30)).toBeLessThan(0.0085 * 0.01)
		// A planar decal would have put it at the chord's sin(30°)·r, 4.5% short.
		expect(u30 / (0.0085 * Math.sin(Math.PI / 6))).toBeGreaterThan(1.04)
	})

	it('reads a tag as flat, the words’ up the anchor’s own up', () => {
		const fit = fitSurface(collectTriangles(tag()), face, new Vector3(0, 1, 0))!
		expect(fit.kind).toBe('flat')
		expect(fit.radius).toBe(Infinity)
		expect(unroll(fit, new Vector3(0.012, 0.004, 0))).toEqual([expect.closeTo(0.01, 6), expect.closeTo(0.004, 6), expect.closeTo(0, 6)])
		expect(fit.span).toMatchObject({ u0: expect.closeTo(-0.017, 6), u1: expect.closeTo(0.013, 6), v0: expect.closeTo(-0.0085, 6), v1: expect.closeTo(0.0085, 6) })
	})

	it('finds no place at an anchor floating off the piece, or facing into it', () => {
		const soup = collectTriangles(tag())
		expect(fitSurface(soup, { ...face, position: [0, 0, 0.02] })).toBeNull()
		expect(fitSurface(soup, { ...face, normal: [0, 0, -1] })).toBeNull()
	})

	it('sizes the words to the box’s shape, as large as the surface holds, centred on the anchor', () => {
		const fit = fitSurface(collectTriangles(tag()), face)!
		// Half-widths 13 mm (the near edge) and 8.5 mm, with the edge margins: 23.9 × 13.6 mm.
		const wide = patchSize(fit, 840 / 160)!
		expect(wide.width).toBeCloseTo(0.013 * 2 * 0.92, 5)
		expect(wide.width / wide.height).toBeCloseTo(840 / 160, 5)
		const square = patchSize(fit, 1)!
		expect(square.height).toBeCloseTo(0.0085 * 2 * 0.8, 5)
		expect(square.width).toBeCloseTo(square.height, 6)
	})

	it('keeps the words within 100° of a band, so they read from one side', () => {
		const fit = fitSurface(collectTriangles(band()), inside)!
		const size = patchSize(fit, 20)!
		expect(size.width).toBeLessThanOrEqual(fit.radius * ((100 * Math.PI) / 180) + 1e-9)
	})

	it('copies only the faces under the box, their UVs putting the box on [0, 1]', () => {
		const soup = collectTriangles(tag())
		const fit = fitSurface(soup, face)!
		const g = patchGeometry(soup, fit, { width: 0.01, height: 0.004 })
		const uv = g.attributes.uv as BufferAttribute
		const pos = g.attributes.position as BufferAttribute
		expect(pos.count).toBeGreaterThan(0)
		expect(pos.count).toBeLessThan(soup.count * 3)
		for (let i = 0; i < uv.count; i++) {
			expect(uv.getX(i)).toBeCloseTo((pos.getX(i) - 0.002 + 0.005) / 0.01, 5)
			expect(uv.getY(i)).toBeCloseTo((pos.getY(i) + 0.002) / 0.004, 5)
		}
	})
})

const view = { fov: 30, aspect: 360 / 420 }
const tagFocus = (): Focus => ({
	kind: 'flat',
	center: new Vector3(0.002, 0, 0),
	normal: new Vector3(0, 0, 1),
	up: new Vector3(0, 1, 0),
	right: new Vector3(1, 0, 0),
	radius: Infinity,
	width: 0.024,
	height: 0.0077,
	clearance: 0.0085
})
const bandFocus = (): Focus => ({
	kind: 'curved',
	center: new Vector3(0, 0, -0.0085),
	normal: new Vector3(0, 0, 1),
	up: new Vector3(0, 1, 0),
	right: new Vector3(1, 0, 0),
	radius: 0.0085,
	width: 0.0134,
	height: 0.0026,
	clearance: 0.0025
})

describe('turning the view to the words', () => {
	it('reads a tag square on, a little from below its words, right way up', () => {
		const f = tagFocus()
		const pose = focusPose(f, view)
		expect(pose.target.toArray()).toEqual(f.center.toArray())
		const c = pose.position.clone().sub(pose.target).normalize()
		expect(c.z).toBeGreaterThan(Math.cos(pose.tilt) - 1e-9)
		expect(upright(f.up, c)).toBeGreaterThan(0.9)
		// The box fills 85% of the stage's width, which binds on a phone.
		const tanH = Math.tan((15 * Math.PI) / 180) * view.aspect
		expect(f.width / (2 * pose.distance * tanH)).toBeCloseTo(0.85, 5)
	})

	it('stands farther off on a narrower stage, and nearer on a wide one', () => {
		const phone = focusPose(tagFocus(), view).distance
		expect(focusPose(tagFocus(), { fov: 30, aspect: 0.6 }).distance).toBeGreaterThan(phone)
		expect(focusPose(tagFocus(), { fov: 30, aspect: 1.6 }).distance).toBeLessThan(phone)
	})

	it('looks into a band through its opening, over the far wall', () => {
		const f = bandFocus()
		const pose = focusPose(f, view)
		expect(pose.tilt).toBeGreaterThanOrEqual((22 * Math.PI) / 180)
		expect(pose.tilt).toBeLessThanOrEqual((60 * Math.PI) / 180)
		// From the camera to the bottom of the words, the line of sight crosses the far side of
		// the ring (2r away) above its wall's top.
		const bottom = f.center.clone().addScaledVector(f.up, -f.height / 2)
		const sight = pose.position.clone().sub(bottom)
		const s = (2 * f.radius) / sight.z
		expect(Math.abs(bottom.y + sight.y * s)).toBeGreaterThan(f.clearance)
		expect(upright(f.up, pose.position.clone().sub(pose.target).normalize())).toBeGreaterThan(0.5)
		// Aimed at the middle of the chord, where the words' ends come forward to.
		expect(pose.target.z).toBeGreaterThan(f.center.z)
	})

	it('tilts more for a band whose far wall stands higher', () => {
		expect(tiltFor({ ...bandFocus(), clearance: 0.006 })).toBeGreaterThan(tiltFor(bandFocus()))
		expect(tiltFor(tagFocus())).toBeCloseTo((14 * Math.PI) / 180)
	})

	it('turns the shorter way round when both are as upright', () => {
		const f = { ...tagFocus(), up: new Vector3(1, 0, 0), right: new Vector3(0, -1, 0) }
		const fromBelow = focusPose(f, view, new Vector3(-0.1, 0, 0.05))
		const fromAbove = focusPose(f, view, new Vector3(0.1, 0, 0.05))
		expect(fromBelow.position.x).toBeLessThan(0)
		expect(fromAbove.position.x).toBeGreaterThan(0)
	})

	it('eases from the start pose to the end one, round the target', () => {
		const a = { position: new Vector3(0, 0, 0.1), target: new Vector3() }
		const b = { position: new Vector3(0.05, 0, 0.002), target: new Vector3(0.002, 0, 0) }
		expect(poseAt(a, b, 0).position.distanceTo(a.position)).toBeLessThan(1e-12)
		expect(poseAt(a, b, 1).position.distanceTo(b.position)).toBeLessThan(1e-12)
		const mid = poseAt(a, b, 0.5)
		const r = mid.position.distanceTo(mid.target)
		expect(r).toBeCloseTo(Math.sqrt(0.1 * b.position.distanceTo(b.target)), 6)
		expect(easeInOutCubic(0)).toBe(0)
		expect(easeInOutCubic(1)).toBe(1)
		expect(easeInOutCubic(0.5)).toBeCloseTo(0.5)
	})

	it('takes 300–600 ms to turn, and no time at all under reduced motion', () => {
		const a = { position: new Vector3(0, 0, 0.1), target: new Vector3() }
		const b = { position: new Vector3(0, 0, -0.1), target: new Vector3(0, 0, 0) }
		expect(turnDuration(a, b, false)).toBe(600)
		expect(turnDuration(a, { position: new Vector3(0.001, 0, 0.1), target: new Vector3() }, false)).toBeGreaterThanOrEqual(300)
		expect(turnDuration(a, b, true)).toBe(0)
		expect(samePose(a, { position: new Vector3(0.001, 0, 0.1), target: new Vector3() })).toBe(true)
		expect(samePose(a, b)).toBe(false)
	})
})

describe('the cut’s maps', () => {
	// A 40 × 20 px mask with a filled 16 × 8 block in the middle: one thick letter.
	function block() {
		const w = 40
		const h = 20
		const data = new Uint8ClampedArray(w * h * 4)
		for (let y = 6; y < 14; y++) for (let x = 12; x < 28; x++) data[4 * (y * w + x) + 3] = 255
		return { data, width: w, height: h }
	}
	const look = { base: [1, 0.766, 0.336] as [number, number, number], recess: recessColour([1, 0.766, 0.336], null), baseRoughness: 0.15, recessRoughness: 0.6, metalness: 1 }

	it('darkens and dulls the floor, and leaves the metal round it clear', () => {
		const maps = engraveMaps(block(), 2, look)
		const at = (x: number, yFromTop: number) => 4 * ((20 - 1 - yFromTop) * 40 + x)
		const middle = at(20, 10)
		expect(maps.color[middle]).toBeLessThan(toSRGB8(1))
		expect(maps.color[middle + 3]).toBe(255)
		expect(maps.orm[middle + 1]).toBe(Math.round(255 * 0.6))
		expect(maps.color[at(2, 2) + 3]).toBe(0)
		expect(maps.orm[at(2, 2) + 1]).toBe(Math.round(255 * 0.15))
	})

	it('gives each wall a normal facing into the cut, v up', () => {
		const maps = engraveMaps(block(), 2, look)
		const n = (x: number, yFromTop: number) => Array.from(maps.normal.subarray(4 * ((19 - yFromTop) * 40 + x), 4 * ((19 - yFromTop) * 40 + x) + 3))
		expect(n(12, 10)[0]).toBeGreaterThan(140) // the left wall faces right
		expect(n(27, 10)[0]).toBeLessThan(116) // the right wall faces left
		expect(n(20, 6)[1]).toBeLessThan(116) // the top wall faces down
		expect(n(20, 13)[1]).toBeGreaterThan(140) // the bottom wall faces up
		expect(n(20, 10)).toEqual([128, 128, 255]) // the floor is flat
		expect(n(0, 0)).toEqual([128, 128, 255])
	})

	it('tints the floor toward the merchant’s ink', () => {
		const gold: [number, number, number] = [1, 0.766, 0.336]
		const dark = recessColour(gold, [0.01, 0.01, 0.01])
		const bright = recessColour(gold, [1, 0.8, 0.3])
		expect(dark[0]).toBeLessThan(bright[0])
		expect(bright[0]).toBeLessThan(gold[0])
	})
})

describe('the engravings on the model, as the shopper types', () => {
	const raster: Raster = async (spec) => {
		const data = new Uint8ClampedArray(spec.width * spec.height * 4)
		// One block of "ink" whose width grows with the words, so a change is a change.
		const len = Math.min(spec.width - 8, 4 + spec.lines.join('').length * 4)
		for (let y = 8; y < spec.height - 8; y++) for (let x = 4; x < 4 + len; x++) data[4 * (y * spec.width + x) + 3] = 255
		return { data, width: spec.width, height: spec.height, size: spec.height / 2, fontReady: true }
	}
	const gift = (lines: string[], box = { width: 500, height: 160 }): Engraving => ({ anchor: 'gift-tag', lines, font: { family: 'Cinzel' }, ink: '#1a1a1a', box })

	function setup() {
		const root = tag()
		const layer = new EngravingLayer(root, { raster: vi.fn(raster), textureSize: 256 })
		return { root, layer }
	}
	const disposals = (o: { addEventListener: (t: 'dispose', f: () => void) => void }) => {
		let n = 0
		o.addEventListener('dispose', () => n++)
		return () => n
	}

	it('cuts the words into an overlay of the place’s own faces, in a copy of its metal', async () => {
		const { root, layer } = setup()
		await layer.update([gift(['For Asha'])], [face])
		const place = layer.places.get('gift-tag')!
		expect(place.mesh?.parent).toBe(root)
		expect(place.mesh?.visible).toBe(true)
		const m = place.material!
		expect(m.map).toBe(place.textures!.color)
		expect(m.normalMap).toBe(place.textures!.normal)
		expect(m.transparent).toBe(true)
		expect(m.metalness).toBe(1)
		expect(place.textures!.color.image).toMatchObject({ width: 256, height: textureSize(place.size, 256).height })
	})

	it('redraws into the same textures as the words change, disposing nothing and making nothing new', async () => {
		const { layer } = setup()
		await layer.update([gift(['For'])], [face])
		const place = layer.places.get('gift-tag')!
		const { color, orm, normal } = place.textures!
		const geometry = place.geometry!
		const gone = [color, orm, normal, geometry, place.material!].map(disposals)
		const versions = [color.version, orm.version, normal.version]
		await layer.update([gift(['For A'])], [face])
		await layer.update([gift(['For As'])], [face])
		expect(place.textures!.color).toBe(color)
		expect(place.geometry).toBe(geometry)
		expect([color.version, orm.version, normal.version]).toEqual(versions.map((v) => v + 2))
		expect(gone.map((n) => n())).toEqual([0, 0, 0, 0, 0])
	})

	it('draws nothing again for an update that changes nothing here', async () => {
		const { layer } = setup()
		const draw = vi.fn(raster)
		const l = new EngravingLayer(tag(), { raster: draw, textureSize: 256 })
		await l.update([gift(['Asha'])], [face])
		await l.update([gift(['Asha'])], [face])
		expect(draw).toHaveBeenCalledTimes(1)
		layer.dispose()
	})

	it('disposes the old patch and textures when the box changes shape', async () => {
		const { root, layer } = setup()
		await layer.update([gift(['For Asha'])], [face])
		const old = layer.places.get('gift-tag')!
		const mesh = old.mesh!
		const gone = [old.textures!.color, old.textures!.orm, old.textures!.normal, old.geometry!, old.material!].map(disposals)
		await layer.update([gift(['For Asha'], { width: 300, height: 300 })], [face])
		expect(gone.map((n) => n())).toEqual([1, 1, 1, 1, 1])
		expect(mesh.parent).toBeNull()
		const next = layer.places.get('gift-tag')!
		expect(next.mesh?.parent).toBe(root)
		expect(root.children.filter((c) => c.userData.engraving)).toHaveLength(1)
	})

	it('hides a place whose words are cleared, and disposes everything when the view closes', async () => {
		const { root, layer } = setup()
		await layer.update([gift(['For Asha'])], [face])
		const place = layer.places.get('gift-tag')!
		await layer.update([gift(['', ' '])], [face])
		expect(place.mesh?.visible).toBe(false)
		const gone = [place.textures!.color, place.textures!.orm, place.textures!.normal, place.geometry!, place.material!].map(disposals)
		layer.dispose()
		expect(gone.map((n) => n())).toEqual([1, 1, 1, 1, 1])
		expect(root.children.some((c) => c.userData.engraving)).toBe(false)
		expect(layer.places.size).toBe(0)
	})

	it('lets a newer update overtake one still waiting for its font', async () => {
		const root = tag()
		let first = true
		let release!: () => void
		const slow: Raster = async (spec) => {
			if (first) {
				first = false
				await new Promise<void>((r) => (release = r))
			}
			return raster(spec)
		}
		const layer = new EngravingLayer(root, { raster: slow, textureSize: 256 })
		const a = layer.update([gift(['Old'])], [face])
		await Promise.resolve()
		await layer.update([gift(['New words'])], [face])
		const drawn = layer.places.get('gift-tag')!.drawn
		release()
		await a
		expect(layer.places.get('gift-tag')!.drawn).toBe(drawn)
		expect(drawn).toContain('New words')
	})

	it('refuses a place that is not on the model, so the photo shows instead', async () => {
		const { layer } = setup()
		await expect(layer.update([gift(['Asha'])], [{ ...face, position: [0, 0, 0.05] }])).rejects.toBeInstanceOf(NoSurfaceError)
	})

	it('frames as much of the box’s width as the words take, never under half of it', async () => {
		const centred = (share: number): Raster => async (spec) => {
			const data = new Uint8ClampedArray(spec.width * spec.height * 4)
			const w = Math.round(spec.width * share)
			const x0 = Math.round((spec.width - w) / 2)
			for (let y = 8; y < spec.height - 8; y++) for (let x = x0; x < x0 + w; x++) data[4 * (y * spec.width + x) + 3] = 255
			return { data, width: spec.width, height: spec.height, size: spec.height / 2, fontReady: true }
		}
		const widthFor = async (share: number) => {
			const layer = new EngravingLayer(tag(), { raster: centred(share), textureSize: 256 })
			await layer.update([gift(['Asha'])], [face])
			const place = layer.places.get('gift-tag')!
			return focusOf(place).width / place.size.width
		}
		expect(await widthFor(0.9)).toBeCloseTo(0.9, 1)
		expect(await widthFor(0.6)).toBeCloseTo(0.6, 1)
		expect(await widthFor(0.1)).toBeCloseTo(0.5, 5)
	})

	it('hands the camera the place’s frame and size', async () => {
		const { layer } = setup()
		const place = layer.place(face, aspectOf({ width: 500, height: 160 }))!
		const f = focusOf(place)
		expect(f.kind).toBe('flat')
		expect(f.width / f.height).toBeCloseTo(500 / 160, 6)
		expect(aspectOf(null)).toBe(4)
	})
})
