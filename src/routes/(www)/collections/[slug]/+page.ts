import { browser } from '$app/environment'
import { error } from '@sveltejs/kit'
import { CollectionService } from '$lib/core/services/index.js'
import { services } from 'kitcommerce.config'
import { allowEditorFrame, fetchTemplate, previewParams } from '$lib/composer/page-layout.js'
import { LAYOUT_DEPENDENCY } from '$lib/composer/editor-bridge.js'

// The collection, and the shop's collection page template (GoCommerce D128) to draw it in: null —
// none published, the editor off, an older connector — draws the page exactly as before.
export const load = async (event: any) => {
	// The theme editor re-reads the draft after each save: the template's product grids are resolved
	// here.
	event.depends(LAYOUT_DEPENDENCY)
	// A preview tab keeps its key from one collection to the next (previewParams).
	const { preview, editor } = previewParams('collection', event.url, browser)
	// ?page=N is the Nth window of the collection's products (48 each, the connector's default):
	// the shared core loader never passed it, so a collection past 48 hid the rest from shoppers
	// and crawlers alike. The page's "Load more" links here too.
	const pageNo = Math.max(1, Math.floor(Number(event.url.searchParams.get('page'))) || 1)
	const [collection, layout] = await Promise.all([
		new CollectionService(event.fetch).getOne(event.params.slug, { page: pageNo }).catch(() => error(404, 'Collection not found')),
		fetchTemplate(services as object, 'collection', preview)
	])
	const editorOrigin = allowEditorFrame(event, layout, editor)
	return { collection, layout, editorOrigin, previewKey: layout?.preview ? preview : null }
}
