/**
 * Arrow keys through a group of `role="radio"` buttons, as a radiogroup moves: the choice follows
 * the focus and wraps at the ends; Home and End go to the first and the last. Only the chosen one
 * is in the tab order (`tabindex` from `radioTab`), so Tab leaves the group in one step.
 */
export function roveRadios(e: KeyboardEvent) {
	const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
	if (!step && e.key !== 'Home' && e.key !== 'End') return
	const group = e.currentTarget as HTMLElement
	const radios = [...group.querySelectorAll<HTMLElement>('[role="radio"]:not([disabled])')]
	if (!radios.length) return
	const at = radios.indexOf(document.activeElement as HTMLElement)
	const next = e.key === 'Home' ? 0 : e.key === 'End' ? radios.length - 1 : (Math.max(at, 0) + (step ?? 0) + radios.length) % radios.length
	e.preventDefault()
	radios[next].focus()
	radios[next].click()
}

export const radioTab = (checked: boolean, index: number, anyChecked: boolean) => (checked || (!anyChecked && index === 0) ? 0 : -1)
