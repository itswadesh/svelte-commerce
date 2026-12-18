/**
 * Whether a key pressed while focus sits outside the bag drawer should pull focus back into it.
 * Not while the shopper is typing somewhere else on the page, such as the chat helper's message box
 * (Max): the drawer opens on its Add to bag, and every key typed there was taken back to the drawer.
 * A removed line's button leaves focus on the body, which is not an editable control.
 */
export function shouldRefocusDrawer(active: Element | null, panel: HTMLElement | undefined): boolean {
	if (!panel || panel.contains(active)) return false
	if (active instanceof HTMLElement) {
		if (active.isContentEditable) return false
		if (active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return false
		if (active instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'submit', 'reset', 'range'].includes(active.type)) return false
	}
	return true
}
