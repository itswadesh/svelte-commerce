import {
	addLayer,
	applyTemplate,
	canResize,
	commit,
	dropTemplate,
	emptyDocument,
	emptyDraft,
	moveLayer,
	normaliseRotation,
	normaliseSetup,
	redo,
	removeLayer,
	scaleLayer,
	setBackground,
	startHistory,
	surfaceOf,
	undo,
	updateLayer,
	type CustomizerSetup,
	type DesignDocument,
	type Draft,
	type Layer,
	type Surface
} from './document'
import type { Pictures } from './draw'

/**
 * The shopper's design while they make it: every side's document under one history, so Undo
 * steps back through edits on any side, and the side shown, whose document the stage and the
 * tools work on as `doc`.
 */
export class Designer {
	readonly setup: CustomizerSetup
	history = $state(startHistory<Draft>(emptyDraft()))
	live = $state<Draft | null>(null)
	side = $state('')
	variantId = $state('')
	selectedId = $state<string | null>(null)
	redraws = $state(0)
	lowResPhotos = $state<Record<string, { width: number; height: number }>>({})
	pictures = $state.raw<Pictures | null>(null)
	readonly photos = new Map<string, ImageBitmap>()
	fontsReady: Promise<void> = Promise.resolve()

	constructor(setup: Parameters<typeof normaliseSetup>[0] | CustomizerSetup) {
		this.setup = normaliseSetup(setup)
		this.side = this.setup.sides[0]?.key ?? ''
	}

	get draft(): Draft {
		return this.live ?? this.history.present
	}

	get doc(): DesignDocument {
		return this.draft.sides[this.side] ?? EMPTY
	}

	/** The side shown, with the chosen variant's mockup and the template when it is on this side. */
	get surface(): Surface | null {
		const side = this.setup.sides.find((s) => s.key === this.side) ?? this.setup.sides[0]
		return side ? surfaceOf(this.setup, side, this.variantId, this.draft.template) : null
	}

	get template() {
		return this.setup.templates.find((t) => t.id === this.draft.template) ?? null
	}

	get selected(): Layer | undefined {
		return this.doc.layers.find((l) => l.id === this.selectedId)
	}

	get canUndo() {
		return this.history.past.length > 0
	}

	get canRedo() {
		return this.history.future.length > 0
	}

	private withSide(doc: DesignDocument): Draft {
		return { ...this.draft, sides: { ...this.draft.sides, [this.side]: doc } }
	}

	private commitDraft(next: Draft) {
		this.live = null
		this.history = commit(this.history, next)
		if (this.selectedId && !this.doc.layers.some((l) => l.id === this.selectedId)) this.selectedId = null
	}

	apply(next: DesignDocument) {
		this.commitDraft(this.withSide(next))
	}

	preview(next: DesignDocument) {
		this.live = this.withSide(next)
	}

	endGesture() {
		if (this.live) this.commitDraft(this.live)
	}

	/** Shows another side; an edit still in progress is kept as its own step first. */
	showSide(key: string) {
		if (key === this.side || !this.setup.sides.some((s) => s.key === key)) return
		this.endGesture()
		this.side = key
		this.selectedId = null
	}

	add(layer: Layer) {
		this.apply(addLayer(this.doc, layer))
		this.selectedId = layer.id
	}

	update(id: string, patch: Partial<Layer>) {
		this.apply(updateLayer(this.doc, id, patch))
	}

	updateLive(id: string, patch: Partial<Layer>) {
		this.preview(updateLayer(this.doc, id, patch))
	}

	remove(id: string) {
		this.apply(removeLayer(this.doc, id))
	}

	move(id: string, direction: 'up' | 'down') {
		this.apply(moveLayer(this.doc, id, direction))
	}

	background(colour: string | null) {
		this.apply(setBackground(this.doc, colour))
	}

	useTemplate(id: string | null) {
		this.endGesture()
		const t = this.setup.templates.find((x) => x.id === id)
		if (!t) {
			if (this.draft.template) this.commitDraft(dropTemplate(this.draft))
			return
		}
		this.commitDraft(applyTemplate(this.draft, t))
		this.side = t.side
		this.selectedId = null
	}

	/** Undo and Redo land on the side they changed, so the shopper sees what came back or went. */
	private follow(before: Draft) {
		const after = this.history.present
		const changed = this.setup.sides.find((s) => before.sides[s.key] !== after.sides[s.key])
		if (changed && changed.key !== this.side) this.side = changed.key
		if (this.selectedId && !this.doc.layers.some((l) => l.id === this.selectedId)) this.selectedId = null
	}

	undo() {
		this.endGesture()
		const before = this.history.present
		this.history = undo(this.history)
		this.follow(before)
	}

	redo() {
		this.endGesture()
		const before = this.history.present
		this.history = redo(this.history)
		this.follow(before)
	}

	resize(id: string, factor: number) {
		const layer = this.doc.layers.find((l) => l.id === id)
		if (layer && canResize(layer, factor)) this.update(id, scaleLayer(layer, factor))
	}

	turn(id: string, degrees: number) {
		const layer = this.doc.layers.find((l) => l.id === id)
		if (layer) this.update(id, { rotation: normaliseRotation(layer.rotation + degrees) })
	}

	addPhoto(uploadId: string, picture: ImageBitmap) {
		this.photos.set(uploadId, picture)
		this.redraws++
	}

	private get allLayers(): Layer[] {
		return Object.values(this.draft.sides).flatMap((d) => d.layers)
	}

	get missingPhoto(): boolean {
		return this.allLayers.some((l) => l.type === 'image' && !this.photos.has(l.upload_id))
	}

	prune() {
		const { past, present, future } = this.history
		const used = new Set(
			[...past, present, ...future, this.live]
				.flatMap((d) => Object.values(d?.sides ?? {}))
				.flatMap((d) => d.layers)
				.flatMap((l) => (l.type === 'image' ? [l.upload_id] : []))
		)
		for (const [id, picture] of this.photos) {
			if (used.has(id)) continue
			picture.close()
			this.photos.delete(id)
		}
	}

	dispose() {
		for (const picture of this.photos.values()) picture.close()
		this.photos.clear()
	}
}

const EMPTY: DesignDocument = Object.freeze(emptyDocument()) as DesignDocument
