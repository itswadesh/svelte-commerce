export type Choice = {
	id: string
	price: number
	title?: string
	active?: boolean
	manageInventory?: boolean
	stock?: number
	allowBackorder?: boolean
	options?: { value: string }[]
}

export function available(v: Choice) {
	return !!v.id && v.active !== false && Number.isFinite(v.price) && (!v.manageInventory || !!v.allowBackorder || (v.stock ?? 0) > 0)
}

export function choiceLabel(v: Choice) {
	return (
		v.options
			?.map((o) => o.value)
			.filter(Boolean)
			.join(' / ') ||
		v.title ||
		v.id
	)
}

export function shortTitle(name: string, brand: string) {
	const title = brand && name.toLowerCase().startsWith(brand.toLowerCase() + ' ') ? name.slice(brand.length + 1) : name
	return title.split(/, | \| /)[0].trim() || name
}
