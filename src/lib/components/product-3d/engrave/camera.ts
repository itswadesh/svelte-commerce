/**
 * Where the camera goes to read an engraving: square on to the words, near enough that they fill
 * most of the stage, and the right way up. The inside of a band is read through the ring's
 * opening, from far enough along its axis that the near wall does not hide the words.
 */
import { Quaternion, Vector3 } from 'three'

export type Focus = {
	kind: 'flat' | 'curved'
	/** The middle of the words, on the surface. */
	center: Vector3
	normal: Vector3
	up: Vector3
	right: Vector3
	/** Signed bend radius: positive inside a band, Infinity flat. */
	radius: number
	/** The words' patch, in metres. */
	width: number
	height: number
	/** Half the piece's extent along `up`: how high a band's far wall stands (curved only). */
	clearance: number
}

export type Pose = { position: Vector3; target: Vector3 }

const DEG = Math.PI / 180
const WORLD_UP = new Vector3(0, 1, 0)

/** How upright `up` reads on screen from direction `c` (camera minus target) with the world's up held as the camera's. */
export function upright(up: Vector3, c: Vector3, worldUp = WORLD_UP): number {
	return up.dot(worldUp) - worldUp.dot(c) * up.dot(c)
}

/**
 * The tilt off square-on, in radians. A band's far wall stands `clearance` above the words' middle,
 * at most a chord of 2r·cos(arc/2) away: the line of sight to the bottom of the words has to rise
 * over it. Flat or convex places tilt a little, which shows the cut's depth.
 */
export function tiltFor(f: Pick<Focus, 'kind' | 'radius' | 'width' | 'height' | 'clearance'>): number {
	if (f.kind !== 'curved' || !(f.radius > 0)) return 14 * DEG
	const half = Math.min(f.width / (2 * f.radius), 80 * DEG)
	const chord = 2 * f.radius * Math.cos(half)
	const needed = Math.atan((f.clearance + f.height / 2) / Math.max(chord, 1e-9))
	return Math.min(60 * DEG, Math.max(22 * DEG, needed * 1.15 + 4 * DEG))
}

/**
 * The pose that reads `f` on a stage of vertical field of view `fov` (degrees) and `aspect`, the
 * box filling `fill` of its height or `fillX` of its width, whichever binds first (a phone's
 * stage keeps its sides for the zoom buttons). `from` is where the camera is now: between two
 * equally upright views, the nearer one wins, so the turn is short.
 */
export function focusPose(
	f: Focus,
	view: { fov: number; aspect: number },
	from?: Vector3 | null,
	fill = 0.85,
	fillX = fill,
	worldUp = WORLD_UP
): Pose & { distance: number; tilt: number } {
	const curved = f.kind === 'curved' && Number.isFinite(f.radius)
	const r = Math.abs(f.radius)
	const half = curved ? Math.min(f.width / (2 * r), 80 * DEG) : 0
	// Round a bend the words' ends come toward the reader (inside) or fall away (outside): the
	// camera aims at the middle of the chord, not the deepest point.
	const sag = curved ? r * (1 - Math.cos(half)) : 0
	const target = f.center.clone().addScaledVector(f.normal, curved ? Math.sign(f.radius) * sag * 0.5 : 0)
	const tilt = tiltFor(f)

	const candidates = [1, -1].map((s) => {
		const c = f.normal.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(f.up, s * Math.sin(tilt)).normalize()
		return { c, score: upright(f.up, c, worldUp) }
	})
	candidates.sort((a, b) => {
		if (Math.abs(a.score - b.score) > 0.05) return b.score - a.score
		if (!from) return 0
		const toward = from.clone().sub(target).normalize()
		return b.c.dot(toward) - a.c.dot(toward)
	})
	const c = candidates[0].c

	const tanV = Math.tan((view.fov * DEG) / 2)
	const tanH = tanV * Math.max(view.aspect, 1e-3)
	const wide = curved ? 2 * r * Math.sin(half) : f.width
	const tall = f.height * Math.cos(tilt) + sag * Math.sin(tilt)
	let distance = Math.max(wide / 2 / (tanH * fillX), tall / 2 / (tanV * fill))
	// Never inside a band's wall: far enough along the axis to stand clear of it.
	if (curved && f.radius > 0) distance = Math.max(distance, (f.clearance * 1.6) / Math.sin(tilt))
	return { position: target.clone().addScaledVector(c, distance), target, distance, tilt }
}

/** Ease in and out, so a turn starts and stops gently. */
export const easeInOutCubic = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

const qa = new Quaternion()
const qb = new Quaternion()
const da = new Vector3()
const db = new Vector3()

/**
 * The pose `t` (0–1) of the way from `a` to `b`: the target slides across, and the camera swings
 * round it (its direction turning, its distance changing evenly) rather than cutting through the
 * piece on a straight line.
 */
export function poseAt(a: Pose, b: Pose, t: number, out: Pose = { position: new Vector3(), target: new Vector3() }): Pose {
	out.target.lerpVectors(a.target, b.target, t)
	da.subVectors(a.position, a.target)
	db.subVectors(b.position, b.target)
	const la = da.length()
	const lb = db.length()
	if (!(la > 0) || !(lb > 0)) {
		out.position.lerpVectors(a.position, b.position, t)
		return out
	}
	da.divideScalar(la)
	db.divideScalar(lb)
	qa.identity()
	qb.setFromUnitVectors(da, db)
	qa.slerp(qb, t)
	out.position.copy(da).applyQuaternion(qa).multiplyScalar(la * Math.pow(lb / la, t)).add(out.target)
	return out
}

/** How long the turn takes: 300 ms for a nudge up to 600 ms for a half turn; none under reduced motion. */
export function turnDuration(a: Pose, b: Pose, reducedMotion: boolean): number {
	if (reducedMotion) return 0
	da.subVectors(a.position, a.target).normalize()
	db.subVectors(b.position, b.target).normalize()
	const angle = Math.acos(Math.min(1, Math.max(-1, da.dot(db))))
	const zoom = Math.abs(Math.log(a.position.distanceTo(a.target) / Math.max(b.position.distanceTo(b.target), 1e-9)))
	const move = a.target.distanceTo(b.target) / Math.max(b.position.distanceTo(b.target), 1e-9)
	return Math.round(300 + 300 * Math.min(1, Math.max(angle / Math.PI, zoom / 2, move / 2)))
}

/**
 * True when the camera already reads the words well enough from there: within `zoom` of the
 * distance, 4° of the direction and a few percent of the aim. Each key changes the words' width a
 * little; the view follows in steps, not on every key.
 */
export function samePose(a: Pose, b: Pose, zoom = 0.12): boolean {
	const da = a.position.distanceTo(a.target)
	const db = b.position.distanceTo(b.target)
	if (!(da > 0) || !(db > 0)) return false
	const dirA = new Vector3().subVectors(a.position, a.target).divideScalar(da)
	const dirB = new Vector3().subVectors(b.position, b.target).divideScalar(db)
	return Math.abs(Math.log(da / db)) <= zoom && dirA.dot(dirB) >= Math.cos(4 * DEG) && a.target.distanceTo(b.target) <= db * 0.04
}
