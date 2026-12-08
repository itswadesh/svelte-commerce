<script lang="ts">
	import { browser } from '$app/environment'
	import { page } from '$app/state'
	import { chatAllowedOn, loadBotPenguin } from './botpenguin'
	import { loadChat, loadFreshchat, loadJivo, pickChatWidget } from './chat-widgets'

	/**
	 * The store's third-party chat: BotPenguin (GoCommerce D411), Freshchat or JivoChat (D458), or
	 * Intercom, Zoho SalesIQ or Zendesk (D461), Tidio or tawk.to, from the IDs it pasted in the panel.
	 * Only one chat shows at a time, in the fixed order in chat-widgets.ts, so a store with two
	 * switched on never shows two bubbles.
	 *
	 * Loaded only once the page has finished and the browser is idle, so it never costs a shopper
	 * the first screen, and never on checkout, payment or order pages. A shopper who opened a
	 * product page and then goes to checkout keeps the page they are on, so the widget is hidden
	 * there rather than left over the payment form.
	 */
	const widget = $derived(pickChatWidget(page.data?.store?.plugins))
	const allowed = $derived(chatAllowedOn(page.url.pathname))
	let started = false

	$effect(() => {
		if (!browser) return
		document.documentElement.classList.toggle('no-shop-chat', !allowed)
	})

	$effect(() => {
		if (!browser || started || !allowed || !widget) return
		const w = widget
		const start = () => {
			if (started) return
			started = true
			if (w.kind === 'botpenguin') loadBotPenguin(w.botId)
			else if (w.kind === 'freshchat') loadFreshchat(w.token, w.host)
			else if (w.kind === 'jivochat') loadJivo(w.widgetId)
			else {
				try {
					loadChat(w.kind, w.id)
				} catch {
					/* a vendor's code must never break the page */
				}
			}
		}
		const idle = () => {
			if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(start, { timeout: 4000 })
			else setTimeout(start, 2000)
		}
		if (document.readyState === 'complete') idle()
		else window.addEventListener('load', idle, { once: true })
	})
</script>
