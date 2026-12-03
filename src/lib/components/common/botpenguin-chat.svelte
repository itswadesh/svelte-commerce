<script lang="ts">
	import { browser } from '$app/environment'
	import { page } from '$app/state'
	import { chatAllowedOn, loadBotPenguin, validBotId } from './botpenguin'

	/**
	 * The store's BotPenguin chatbot (GoCommerce D411), from the bot ID it pasted in the panel.
	 *
	 * Loaded only once the page has finished and the browser is idle, so it never costs a shopper
	 * the first screen, and never on checkout, payment or order pages. A shopper who opened a
	 * product page and then goes to checkout keeps the page they are on, so the widget is hidden
	 * there rather than left over the payment form.
	 */
	const botId = $derived(page.data?.store?.plugins?.botpenguin?.active ? validBotId(page.data.store.plugins.botpenguin.botId) : null)
	const allowed = $derived(chatAllowedOn(page.url.pathname))
	let started = false

	$effect(() => {
		if (!browser) return
		document.documentElement.classList.toggle('no-shop-chat', !allowed)
	})

	$effect(() => {
		if (!browser || started || !allowed || !botId) return
		const id = botId
		const start = () => {
			if (started) return
			started = true
			loadBotPenguin(id)
		}
		const idle = () => {
			if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(start, { timeout: 4000 })
			else setTimeout(start, 2000)
		}
		if (document.readyState === 'complete') idle()
		else window.addEventListener('load', idle, { once: true })
	})
</script>
