/**
 * Where on the model the words go: the faces of the place the merchant named, found from the
 * anchor, and unrolled so the words can be laid on them without stretching.
 *
 * A projected decal (three's DecalGeometry) casts the words along one direction, which is right
 * for a flat tag and wrong for the inside of a band: round the curve, letters stretch by 1 / cos
 * of the angle, and the projector's box takes in the far wall. Here the bend is measured from the
 * faces round the anchor instead (their normals turn as you move across them, by the curvature),
 * and the words are mapped round that bend by arc length, so a letter is as wide at the end of the
 * line as in its middle. A flat place is mapped flat.
 */
import { BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Triangle, Vector3 } from 'three'
import type { BufferAttribute, InterleavedBufferAttribute, Material, Mesh, Object3D } from 'three'

/** Every triangle of a model in the model's own space (the space its anchors are given in). */
export type Soup = {
	count: number
	/** Nine per triangle. */
	pos: Float32Array
	/** Nine per triangle: the mesh's own normals, so an overlay shades as the metal under it. */
	nor: Float32Array
	/** Three per triangle, unit, facing out. */
	face: Float32Array
	area: Float32Array
	part: Uint16Array
	mat: Uint16Array
	materials: Material[]
	/** Each mesh's bounding sphere: the size of the piece the anchor is on. */
	parts: { center: Vector3; radius: number }[]
}

type Attr = BufferAttribute | InterleavedBufferAttribute

export function collectTriangles(root: Object3D, skip: (o: Object3D) => boolean = () => false): Soup {
	root.updateMatrixWorld(true)
	const toRoot = new Matrix4().copy(root.matrixWorld).invert()
	const meshes: Mesh[] = []
	root.traverse((o) => {
		const m = o as Mesh
		if (m.isMesh && m.geometry?.attributes?.position && !skip(o)) meshes.push(m)
	})
	let total = 0
	for (const m of meshes) total += Math.floor((m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3)
	const soup: Soup = {
		count: 0,
		pos: new Float32Array(total * 9),
		nor: new Float32Array(total * 9),
		face: new Float32Array(total * 3),
		area: new Float32Array(total),
		part: new Uint16Array(total),
		mat: new Uint16Array(total),
		materials: [],
		parts: []
	}
	const index = new Map<Material, number>()
	const v = [new Vector3(), new Vector3(), new Vector3()]
	const n = [new Vector3(), new Vector3(), new Vector3()]
	const e1 = new Vector3()
	const e2 = new Vector3()
	const f = new Vector3()
	let t = 0
	meshes.forEach((mesh, p) => {
		const g = mesh.geometry
		const position = g.attributes.position as Attr
		const normal = g.attributes.normal as Attr | undefined
		const idx = g.index
		const matrix = new Matrix4().multiplyMatrices(toRoot, mesh.matrixWorld)
		const normalMatrix = new Matrix3().getNormalMatrix(matrix)
		const mats = ([] as Material[]).concat(mesh.material ?? [])
		const count = idx ? idx.count : position.count
		const groups = Array.isArray(mesh.material) && g.groups.length ? g.groups : [{ start: 0, count, materialIndex: 0 }]
		const min = new Vector3(Infinity, Infinity, Infinity)
		const max = new Vector3(-Infinity, -Infinity, -Infinity)
		for (const group of groups) {
			const material = mats[group.materialIndex ?? 0] ?? mats[0]
			if (!material) continue
			let mi = index.get(material)
			if (mi === undefined) {
				mi = soup.materials.push(material) - 1
				index.set(material, mi)
			}
			const end = Math.min(count, group.start + group.count)
			for (let i = group.start; i + 2 < end; i += 3) {
				for (let k = 0; k < 3; k++) {
					const vi = idx ? idx.getX(i + k) : i + k
					v[k].fromBufferAttribute(position, vi).applyMatrix4(matrix)
					min.min(v[k])
					max.max(v[k])
					if (normal) n[k].fromBufferAttribute(normal, vi).applyMatrix3(normalMatrix).normalize()
				}
				e1.subVectors(v[1], v[0])
				e2.subVectors(v[2], v[0])
				f.crossVectors(e1, e2)
				const twice = f.length()
				if (!(twice > 0)) continue
				f.divideScalar(twice)
				// The vertex normals say which way is out, whatever the winding (a mirrored node flips it).
				if (normal) {
					if (f.dot(e1.copy(n[0]).add(n[1]).add(n[2])) < 0) f.negate()
				} else n.forEach((x) => x.copy(f))
				for (let k = 0; k < 3; k++) {
					v[k].toArray(soup.pos, t * 9 + k * 3)
					n[k].toArray(soup.nor, t * 9 + k * 3)
				}
				f.toArray(soup.face, t * 3)
				soup.area[t] = twice / 2
				soup.part[t] = p
				soup.mat[t] = mi
				t++
			}
		}
		const center = min.clone().add(max).multiplyScalar(0.5)
		soup.parts.push({ center, radius: Number.isFinite(min.x) ? max.distanceTo(min) / 2 : 0 })
	})
	soup.count = t
	return soup
}

export type Fit = {
	kind: 'flat' | 'curved'
	origin: Vector3
	/** Out of the surface, toward whoever reads the words. */
	normal: Vector3
	/** The words' up: along a band's axis, or the anchor's own +Y on a flat place. */
	up: Vector3
	/** Reading direction: up × normal. */
	right: Vector3
	/** The bend's radius, signed: positive where the surface curves toward the reader (inside a band), negative away (outside one); Infinity when flat. */
	radius: number
	/** The bend's axis passes through here (curved only). */
	center: Vector3 | null
	/** The surface round the anchor, unrolled in metres: u along `right` round the bend, v along `up`. */
	span: { u0: number; u1: number; v0: number; v1: number }
	/** Half the piece's extent along `up`, measured from the anchor: how high a band's far wall stands. */
	clearance: number
	/** The surface's triangles (indices into the soup) and their unrolled (u, v), six numbers each. */
	tris: Uint32Array
	uv: Float32Array
	material: Material
}

const tmp = new Vector3()

/** Where a model-space point lands on the unrolled surface: [u, v, height above it]. */
export function unroll(fit: Pick<Fit, 'kind' | 'origin' | 'normal' | 'up' | 'right' | 'radius' | 'center'>, x: Vector3, out: number[] = [0, 0, 0]): number[] {
	if (fit.kind === 'flat' || !fit.center) {
		tmp.subVectors(x, fit.origin)
		out[0] = tmp.dot(fit.right)
		out[1] = tmp.dot(fit.up)
		out[2] = tmp.dot(fit.normal)
		return out
	}
	const r = Math.abs(fit.radius)
	const sign = Math.sign(fit.radius)
	tmp.subVectors(x, fit.center)
	const v = tmp.dot(fit.up)
	tmp.addScaledVector(fit.up, -v)
	const rho = tmp.length()
	// The anchor sits at angle 0, `right` turning positive.
	const along = tmp.dot(fit.right)
	const across = -sign * tmp.dot(fit.normal)
	out[0] = r * Math.atan2(along, across)
	out[1] = v
	out[2] = sign * (r - rho)
	return out
}

/** How the normal turns across the faces round the anchor, as the principal curvatures and their directions. */
function bend(soup: Soup, ids: number[], p0: Vector3, n0: Vector3) {
	const e1 = Math.abs(n0.x) < 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)
	e1.addScaledVector(n0, -e1.dot(n0)).normalize()
	const e2 = new Vector3().crossVectors(n0, e1)
	let sxx = 0,
		sxy = 0,
		syy = 0,
		sax = 0,
		say = 0,
		sbx = 0,
		sby = 0
	const c = new Vector3()
	const dn = new Vector3()
	for (const t of ids) {
		centroid(soup, t, c).sub(p0)
		dn.fromArray(soup.face, t * 3).sub(n0)
		// By area: a big flat face outweighs the sliver of a rounded edge beside it.
		const w = soup.area[t]
		const x = c.dot(e1)
		const y = c.dot(e2)
		const a = dn.dot(e1)
		const b = dn.dot(e2)
		sxx += w * x * x
		sxy += w * x * y
		syy += w * y * y
		sax += w * a * x
		say += w * a * y
		sbx += w * b * x
		sby += w * b * y
	}
	const det = sxx * syy - sxy * sxy
	if (!(det > 1e-30 * (sxx + syy) ** 2)) return [{ k: 0, dir: e1 }, { k: 0, dir: e2 }]
	// dn ≈ -S·dp, S the shape operator, solved by least squares and made symmetric.
	const s11 = -(sax * syy - say * sxy) / det
	const s12 = -(say * sxx - sax * sxy) / det
	const s21 = -(sbx * syy - sby * sxy) / det
	const s22 = -(sby * sxx - sbx * sxy) / det
	const p = s11
	const q = (s12 + s21) / 2
	const r = s22
	const mean = (p + r) / 2
	const dif = Math.hypot((p - r) / 2, q)
	const la = mean + dif
	const lb = mean - dif
	const k1 = Math.abs(la) >= Math.abs(lb) ? la : lb
	const k2 = k1 === la ? lb : la
	let dx: number, dy: number
	if (Math.abs(q) > 1e-12) {
		dx = k1 - r
		dy = q
	} else if (Math.abs(k1 - p) <= Math.abs(k1 - r)) {
		dx = 1
		dy = 0
	} else {
		dx = 0
		dy = 1
	}
	const d1 = e1.clone().multiplyScalar(dx).addScaledVector(e2, dy).normalize()
	const d2 = new Vector3().crossVectors(n0, d1).normalize()
	// The larger bend first; each direction is the one the surface turns along.
	return [
		{ k: k1, dir: d1 },
		{ k: k2, dir: d2 }
	]
}

function centroid(soup: Soup, t: number, out: Vector3) {
	const o = t * 9
	return out.set((soup.pos[o] + soup.pos[o + 3] + soup.pos[o + 6]) / 3, (soup.pos[o + 1] + soup.pos[o + 4] + soup.pos[o + 7]) / 3, (soup.pos[o + 2] + soup.pos[o + 5] + soup.pos[o + 8]) / 3)
}

const DEG = Math.PI / 180

/**
 * The surface at an anchor, or null when the anchor is not on one of the model's faces (a merchant
 * who left it floating gets the photo preview, not words in mid-air). `upHint` is the anchor
 * node's own +Y where the model has it.
 */
export function fitSurface(soup: Soup, anchor: { position: ArrayLike<number>; normal: ArrayLike<number> }, upHint?: Vector3 | null): Fit | null {
	const p0 = new Vector3(anchor.position[0], anchor.position[1], anchor.position[2])
	const n0 = new Vector3(anchor.normal[0], anchor.normal[1], anchor.normal[2])
	if (!Number.isFinite(p0.lengthSq()) || !(n0.lengthSq() > 0) || !soup.count) return null
	n0.normalize()

	// The face under the anchor: the nearest that faces the same way.
	const tri = new Triangle()
	const near = new Vector3()
	let best = -1
	let bestD = Infinity
	for (let t = 0; t < soup.count; t++) {
		if (n0.dot(near.fromArray(soup.face, t * 3)) < 0.3) continue
		const o = t * 9
		tri.a.fromArray(soup.pos, o)
		tri.b.fromArray(soup.pos, o + 3)
		tri.c.fromArray(soup.pos, o + 6)
		const d = tri.closestPointToPoint(p0, near).distanceToSquared(p0)
		if (d < bestD) {
			bestD = d
			best = t
		}
	}
	if (best < 0) return null
	const piece = soup.parts[soup.part[best]]
	const pr = Math.max(piece.radius, 1e-6)
	if (Math.sqrt(bestD) > 0.25 * pr) return null

	// The faces round it, to measure the bend: from a small patch, wider only until there are
	// enough to measure, and none turned far from the anchor's way. A band's rounded edges bend far
	// more sharply than its inside does, and must not be what is measured.
	const c = new Vector3()
	const f = new Vector3()
	let ids: number[] = []
	for (let r0 = pr * 0.05, i = 0; i < 9; i++, r0 *= 1.5) {
		ids = []
		for (let t = 0; t < soup.count; t++) {
			if (f.fromArray(soup.face, t * 3).dot(n0) < 0.9) continue
			if (centroid(soup, t, c).distanceToSquared(p0) < r0 * r0) ids.push(t)
		}
		if (ids.length >= 24) break
	}
	const bends = bend(soup, ids, p0, n0)
	const hints = [upHint, new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(1, 0, 0)].filter((h): h is Vector3 => !!h && h.lengthSq() > 0)
	const material = soup.materials[soup.mat[best]]
	const part = soup.part[best]

	// A bend is worth following when its radius is within a few times the piece's own size: a
	// band's inside is, a pendant's gently domed back is not. A comfort-fit band bends both ways,
	// round its axis and across its domed width, and on a slim one the dome is the sharper; the
	// words follow the bend that most of the surface round the anchor lies on, which is the band's.
	let chosen: { fit: Fit; area: number } | null = null
	for (const { k, dir } of bends) {
		if (!(Math.abs(k) * pr > 0.25)) continue
		const found = curvedFit(soup, p0, n0, k, new Vector3().crossVectors(n0, dir).normalize(), hints, part, pr, material)
		if (found && (!chosen || found.area > chosen.area)) chosen = found
	}
	if (chosen) return chosen.fit

	// Flat: the words' up is the hint's, laid on the face.
	const up = new Vector3()
	for (const h of hints) {
		tmp.copy(h).normalize()
		tmp.addScaledVector(n0, -tmp.dot(n0))
		if (tmp.length() > 0.2) {
			up.copy(tmp).normalize()
			break
		}
	}
	if (!(up.lengthSq() > 0)) up.copy(bends[1].dir)
	const right = new Vector3().crossVectors(up, n0).normalize()
	up.crossVectors(n0, right).normalize()
	const frame = { kind: 'flat' as const, origin: p0, normal: n0, up, right, radius: Infinity, center: null }
	const found = collect(soup, frame, part, pr)
	if (!found.tris.length) return null
	return { ...frame, ...found, material }
}

/**
 * The fit round a bend of curvature `k` whose axis runs along `axis`: round a band the words follow
 * the bend, so their up is its axis, and the hints pick which way. Null when no face lies on it.
 */
function curvedFit(soup: Soup, p0: Vector3, n0: Vector3, k: number, axis: Vector3, hints: Vector3[], part: number, pr: number, material: Material) {
	const up = axis.clone()
	for (const h of hints) {
		const s = axis.dot(tmp.copy(h).normalize())
		if (Math.abs(s) > 0.2) {
			up.copy(axis).multiplyScalar(Math.sign(s))
			break
		}
	}
	const right = new Vector3().crossVectors(up, n0).normalize()
	up.crossVectors(n0, right).normalize()
	const radius = 1 / k
	const center = p0.clone().addScaledVector(n0, radius)
	const frame = { kind: 'curved' as const, origin: p0, normal: n0, up, right, radius, center }

	let found = collect(soup, frame, part, pr)
	if (found.tris.length >= 8) {
		// Measured from a small patch, the axis can lean a little; every face round the bend is
		// square to the true one, which is the direction their normals have least of.
		const better = leastNormal(soup, found.tris, up)
		if (better && Math.abs(better.dot(n0)) < 0.2) {
			better.addScaledVector(n0, -better.dot(n0)).normalize()
			up.copy(better.dot(up) < 0 ? better.negate() : better)
			right.crossVectors(up, n0).normalize()
			found = collect(soup, frame, part, pr)
		}
	}
	if (!found.tris.length) return null
	let area = 0
	for (const t of found.tris) area += soup.area[t]
	return { fit: { ...frame, ...found, material } as Fit, area }
}

/**
 * The faces of one piece that lie on the frame's bend (or plane) and face the reader, near enough
 * round the bend not to be the far wall, with their unrolled UVs and the span they cover. Another
 * piece beside it that happens to cross the plane is not part of the place.
 */
function collect(soup: Soup, frame: Pick<Fit, 'kind' | 'origin' | 'normal' | 'up' | 'right' | 'radius' | 'center'>, part: number, pr: number) {
	const curved = frame.kind === 'curved'
	const { origin: p0, normal: n0, up, radius, center } = frame
	const tol = curved ? 0.04 * Math.abs(radius) : 0.025 * pr
	const cosMax = Math.cos(40 * DEG)
	const maxTurn = Math.abs(radius) * 100 * DEG
	const kept: number[] = []
	const uvs: number[] = []
	const span = { u0: 0, u1: 0, v0: 0, v1: 0 }
	const q = [0, 0, 0]
	const x = new Vector3()
	const c = new Vector3()
	const f = new Vector3()
	const expect = new Vector3()
	let clearance = 0
	for (let t = 0; t < soup.count; t++) {
		if (soup.part[t] !== part) continue
		const o = t * 9
		let ok = true
		const local: number[] = []
		for (let k = 0; k < 3; k++) {
			x.fromArray(soup.pos, o + k * 3)
			clearance = Math.max(clearance, Math.abs(tmp.subVectors(x, p0).dot(up)))
			if (!ok) continue
			unroll(frame, x, q)
			if (Math.abs(q[2]) > tol || (curved ? Math.abs(q[0]) > maxTurn : Math.hypot(q[0], q[1]) > 2.5 * pr)) ok = false
			local.push(q[0], q[1])
		}
		if (!ok) continue
		f.fromArray(soup.face, t * 3)
		if (curved) {
			centroid(soup, t, c).sub(center!)
			c.addScaledVector(up, -c.dot(up))
			expect.copy(c).normalize().multiplyScalar(-Math.sign(radius))
		} else expect.copy(n0)
		if (f.dot(expect) < cosMax) continue
		kept.push(t)
		uvs.push(...local)
		for (let k = 0; k < 3; k++) {
			span.u0 = Math.min(span.u0, local[2 * k])
			span.u1 = Math.max(span.u1, local[2 * k])
			span.v0 = Math.min(span.v0, local[2 * k + 1])
			span.v1 = Math.max(span.v1, local[2 * k + 1])
		}
	}
	return { span, clearance, tris: Uint32Array.from(kept), uv: Float32Array.from(uvs) }
}

/** The direction the faces' normals have least of, by area: the axis a bend turns round. */
function leastNormal(soup: Soup, tris: ArrayLike<number>, start: Vector3): Vector3 | null {
	const m = [0, 0, 0, 0, 0, 0, 0, 0, 0]
	for (let i = 0; i < tris.length; i++) {
		const t = tris[i]
		const w = soup.area[t]
		const n = [soup.face[t * 3], soup.face[t * 3 + 1], soup.face[t * 3 + 2]]
		for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) m[r * 3 + c] += w * n[r] * n[c]
	}
	// The largest eigenvector of trace·I − M is M's smallest: power iteration finds it.
	const tr = m[0] + m[4] + m[8]
	if (!(tr > 0)) return null
	const a = m.map((v, i) => (i % 4 === 0 ? tr - v : -v))
	let v = start.clone()
	const next = new Vector3()
	for (let i = 0; i < 60; i++) {
		next.set(a[0] * v.x + a[1] * v.y + a[2] * v.z, a[3] * v.x + a[4] * v.y + a[5] * v.z, a[6] * v.x + a[7] * v.y + a[8] * v.z)
		const len = next.length()
		if (!(len > 0)) return null
		v = next.clone().divideScalar(len)
	}
	return v
}

/**
 * The words' patch on the surface, in metres: the place's box (its width over its height, as the
 * merchant drew it on the close-up photo) as large as the surface round the anchor holds, within
 * 100° of a band so it can all be read from one side. Null when nothing fits.
 */
export function patchSize(fit: Pick<Fit, 'kind' | 'radius' | 'span'>, aspect: number, maxArc = 100 * DEG): { width: number; height: number } | null {
	const { span } = fit
	const halfU = Math.min(-span.u0, span.u1, fit.kind === 'curved' ? (Math.abs(fit.radius) * maxArc) / 2 : Infinity)
	const halfV = Math.min(-span.v0, span.v1)
	if (!(halfU > 0) || !(halfV > 0)) return null
	// Clear of the edges, where a band rounds over and a tag's rim begins.
	const availW = 2 * halfU * 0.92
	const availH = 2 * halfV * 0.8
	const a = Math.min(20, Math.max(0.2, Number.isFinite(aspect) && aspect > 0 ? aspect : 4))
	return availW / availH > a ? { width: availH * a, height: availH } : { width: availW, height: availW / a }
}

/**
 * The patch's own faces, copied from the model's, with UVs that put the box on [0, 1]². A face that
 * runs past the box keeps its part outside it: the texture's border is clear there.
 */
export function patchGeometry(soup: Soup, fit: Pick<Fit, 'tris' | 'uv'>, size: { width: number; height: number }, bleed = 0.05): BufferGeometry {
	const { width: W, height: H } = size
	const u0 = -W / 2 - W * bleed
	const u1 = W / 2 + W * bleed
	const v0 = -H / 2 - H * bleed
	const v1 = H / 2 + H * bleed
	const pos: number[] = []
	const nor: number[] = []
	const uv: number[] = []
	fit.tris.forEach((t, i) => {
		const u = [fit.uv[6 * i], fit.uv[6 * i + 2], fit.uv[6 * i + 4]]
		const v = [fit.uv[6 * i + 1], fit.uv[6 * i + 3], fit.uv[6 * i + 5]]
		if (Math.max(...u) < u0 || Math.min(...u) > u1 || Math.max(...v) < v0 || Math.min(...v) > v1) return
		for (let k = 0; k < 3; k++) {
			for (let d = 0; d < 3; d++) {
				pos.push(soup.pos[t * 9 + k * 3 + d])
				nor.push(soup.nor[t * 9 + k * 3 + d])
			}
			uv.push((u[k] + W / 2) / W, (v[k] + H / 2) / H)
		}
	})
	const g = new BufferGeometry()
	g.setAttribute('position', new Float32BufferAttribute(pos, 3))
	g.setAttribute('normal', new Float32BufferAttribute(nor, 3))
	g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
	g.computeBoundingSphere()
	return g
}

/** The anchor node's own +Y in model space, where the model has the node the engine read the anchor from. */
export function anchorUp(root: Object3D, anchor: { position: ArrayLike<number> }): Vector3 | null {
	const at = new Vector3(anchor.position[0], anchor.position[1], anchor.position[2])
	const toRoot = new Matrix4().copy(root.matrixWorld).invert()
	let found: Vector3 | null = null
	let bestD = Infinity
	const m = new Matrix4()
	const p = new Vector3()
	root.updateMatrixWorld(true)
	root.traverse((o) => {
		const name = String(o.userData?.name ?? o.name ?? '').trim().toLowerCase()
		if (!/^anchor[_\-. ]/.test(name)) return
		m.multiplyMatrices(toRoot, o.matrixWorld)
		p.setFromMatrixPosition(m)
		const d = p.distanceToSquared(at)
		if (d < bestD) {
			bestD = d
			found = new Vector3().setFromMatrixColumn(m, 1)
		}
	})
	// The engine rounds an anchor to a micrometre; a node further off than that is another one.
	return found && bestD < 1e-8 ? (found as Vector3).normalize() : null
}
