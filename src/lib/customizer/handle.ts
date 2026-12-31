// What the product page needs from the customizer before anyone opens it. Kept apart from
// editor.svelte so that the editor itself (canvas, tools, fonts) loads only on a product that can be
// designed, rather than in every product page's code (P1-11).
import { pushState, replaceState } from '$app/navigation'
import { page } from '$app/state'

// A frame, such as the theme editor's preview, shares its history with the page around it, and a
// step back there can undo that page's own step: in a frame the editor neither adds nor leaves an entry.
export const framed = () => window.parent !== window

export function openEditor() {
	if (framed() || page.state.customizerOpen) replaceState('', { customizerOpen: true })
	else pushState('', { customizerOpen: true })
}

/**
 * What the buy box asks of the product's editor: whether there is one, and whether the product is
 * sold only designed (`required`) or plain too, with "Personalise" beside Add to bag (D630).
 */
export type EditorHandle = { readonly hasSetup: boolean; readonly required: boolean; readonly engraves: boolean; reloadSetup: () => Promise<void> }
export const EDITOR = Symbol('editor')
