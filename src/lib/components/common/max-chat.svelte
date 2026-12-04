<script lang="ts">
	import { browser } from '$app/environment'
	import { page } from '$app/state'
	import { getCartState } from '$lib/core/stores/index.js'
	import { chatAllowedOn } from './botpenguin'
	import { loadMax, maxChatSettings } from './max-chat'

	/**
	 * Max, the store's chat helper (GoCommerce D419), when the store switched it on in the panel.
	 *
	 * Loaded once the page has finished and the browser is idle, never on checkout, payment or order
	 * pages; moving into checkout hides it, the same as BotPenguin. Its Add to bag goes through the
	 * storefront's own bag, so the bag count and drawer stay right.
	 */
	const cartState = getCartState()
	const settings = $derived(
		maxChatSettings(page.data?.store?.plugins?.maxChat, async (variantId, product) => {
			if (!cartState) throw new Error('no bag here') // the widget then opens the product instead
			if (!cartState) throw new Error('no bag here') // the widget then opens the product instead
			await cartState.add({ productId: String(product?.id ?? ''), variantId: String(variantId), qty: 1 })
		})
	)
	const allowed = $derived(chatAllowedOn(page.url.pathname))
	let started = false

	$effect(() => {
		if (!browser || started || !allowed || !settings) return
		const s = settings
		const start = () => {
			if (started) return
			started = true
			loadMax(s)
		}
		const idle = () => {
			if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(start, { timeout: 4000 })
			else setTimeout(start, 2000)
		}
		if (document.readyState === 'complete') idle()
		else window.addEventListener('load', idle, { once: true })
	})
</script>
