import { initActiveConnector } from '$lib/core/connectors/init'
import { connectorName } from '$lib/core/connectors/active'
import { skipMissingShelves } from '$lib/core/connectors/missing-shelves'
import { page } from '$app/state'
import { cartService, collectionService, menuService, productService } from '$lib/core/services'
import { guardPlainAdds } from '$lib/product/designable'

guardPlainAdds(cartService)
// GoCommerce's shelves are collections; other backends mean something else by "featured".
if (connectorName === 'gocommerce') skipMissingShelves(productService, collectionService)
// The header and footer menus are in the layout's store already, read by the server from the same
// call. The nav fetched them again on every page load (five requests); in the browser they are
// answered from the page, and fetched only when the page has none.
const listMenus = menuService?.list?.bind(menuService)
if (connectorName === 'gocommerce' && listMenus) {
	menuService.list = (args?: unknown) => {
		const menus = page.data?.store?.menu
		return Array.isArray(menus) && menus.length ? Promise.resolve({ data: menus }) : listMenus(args)
	}
}

export const init = initActiveConnector
