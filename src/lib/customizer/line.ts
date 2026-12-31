type Line = {
	designPreview?: string | null
	designCharge?: number | null
	isCustomized?: boolean
	customizedImg?: string | null
	thumbnail?: string | null
	img?: string | null
	title?: string | null
	name?: string | null
}

export function linePicture(item: object | null | undefined): { src: string; alt: string; designed: boolean } {
	const line = (item ?? {}) as Line
	const title = line.title || line.name || 'Product'
	const design = line.designPreview || (line.isCustomized && line.customizedImg)
	if (design) return { src: design, alt: `Your design on ${title}`, designed: true }
	return { src: line.thumbnail || line.img || '', alt: title, designed: false }
}

/** What the design adds to one unit of the line (D630), already in its price; null when nothing. */
export function lineDesignCharge(item: object | null | undefined): number | null {
	const charge = Number((item as Line | null | undefined)?.designCharge)
	return Number.isFinite(charge) && charge > 0 ? charge : null
}
