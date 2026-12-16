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

