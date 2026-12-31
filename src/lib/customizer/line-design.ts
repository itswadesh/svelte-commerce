/**
 * What a line was made to (D630), as checkout, the order page and My orders show it: each printed
 * side's preview, or the words at each engraved position with their font.
 *
 * An order line carries it (the connector's `lineDesignOf`). A basket line names only its design
 * and its first preview, so the editor keeps what it saved in this browser, and checkout reads that
 * back by the line's design id. On another device checkout shows the first preview, as before, and
 * the order page shows everything once the order is placed.
 */

export type DesignPicture = { key: string; label: string; previewUrl: string }
export type EngravingView = DesignPicture & { lines: string[]; font: string }
export type LineDesignView = { kind: 'print' | 'engrave'; sides: DesignPicture[]; engravings: EngravingView[] }

type OrderLine = {
	designKind?: 'print' | 'engrave' | null
	designSides?: { key?: string; label?: string; previewUrl?: string | null }[] | null
	engravings?: { position?: string; label?: string; lines?: string[]; fontFamily?: string; previewUrl?: string | null }[] | null
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')

/** The design an order line carries, or null on a line with none (or a basket line). */
export function orderLineDesign(line: object | null | undefined): LineDesignView | null {
	const l = (line ?? {}) as OrderLine
	if (l.designKind !== 'print' && l.designKind !== 'engrave') return null
	return {
		kind: l.designKind,
		sides: (l.designSides ?? []).map((s) => ({ key: text(s.key), label: text(s.label), previewUrl: text(s.previewUrl) })),
		engravings: (l.engravings ?? []).map((e) => ({
			key: text(e.position),
			label: text(e.label),
			previewUrl: text(e.previewUrl),
			lines: (e.lines ?? []).filter((x): x is string => typeof x === 'string' && x !== ''),
			font: text(e.fontFamily)
		}))
	}
}

/** The pictures worth a row of their own: one is already the line's picture. */
export function designPictures(view: LineDesignView | null): DesignPicture[] {
	if (!view) return []
	const all = view.kind === 'engrave' ? view.engravings : view.sides
	const shown = all.filter((p) => p.previewUrl)
	return shown.length > 1 ? shown : []
}

const KEY = 'customizer-designs'
// A design nobody ordered is deleted by the engine after 30 days, and a basket rarely holds more.
const KEEP_DAYS = 30
const KEEP = 30

type Kept = Record<string, LineDesignView & { at: number }>

function read(): Kept {
	try {
		const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
		const kept = raw ? (JSON.parse(raw) as unknown) : null
		return kept && typeof kept === 'object' && !Array.isArray(kept) ? (kept as Kept) : {}
	} catch {
		return {}
	}
}

/** Keeps what the editor saved, by its design id, so checkout can show every side of it. */
export function rememberDesign(id: string, view: LineDesignView, now = Date.now()): void {
	if (!id || typeof localStorage === 'undefined') return
	const fresh = Object.entries({ ...read(), [id]: { ...view, at: now } })
		.filter(([, v]) => typeof v?.at === 'number' && now - v.at < KEEP_DAYS * 86_400_000)
		.sort(([, a], [, b]) => b.at - a.at)
		.slice(0, KEEP)
	try {
		localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(fresh)))
	} catch {
		// Storage full or refused: checkout shows the first preview, as it did before.
	}
}

/** What this browser saved as the design, or null. */
export function rememberedDesign(id: string): LineDesignView | null {
	const v = id ? read()[id] : undefined
	if (!v || (v.kind !== 'print' && v.kind !== 'engrave')) return null
	return { kind: v.kind, sides: Array.isArray(v.sides) ? v.sides : [], engravings: Array.isArray(v.engravings) ? v.engravings : [] }
}
