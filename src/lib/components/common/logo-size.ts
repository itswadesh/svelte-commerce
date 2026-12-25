/**
 * The width a logo drawn `height` px tall takes, from the shape the server read (logo-shape.ts,
 * "width / height"), capped at `max`. `fallback` when the shape is unknown: the box the <img> held
 * before, which the picture then corrects when it arrives.
 */
export function logoWidth(shape: string | null | undefined, height: number, fallback: number, max = Infinity): number {
	const m = /^(\d+(?:\.\d+)?) \/ (\d+(?:\.\d+)?)$/.exec(shape ?? '')
	if (!m) return fallback
	const ratio = Number(m[1]) / Number(m[2])
	if (!(ratio > 0) || !Number.isFinite(ratio)) return fallback
	return Math.max(1, Math.min(max, Math.round(height * ratio)))
}
