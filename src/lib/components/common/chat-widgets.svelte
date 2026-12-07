<script lang="ts">
	import { browser } from '$app/environment'
	import { page } from '$app/state'
	import { chatAllowedOn } from './botpenguin'
	import { enabledChats, loadChat, type ChatVendor } from './chat-widgets'

	/**
	 * Intercom, Zoho SalesIQ and Zendesk (GoCommerce D461), started as BotPenguin's chat is: once the
	 * page has finished and the browser is idle, and never on checkout, payment or order pages, where
	 * botpenguin-chat.svelte's no-shop-chat class hides one already open (app.css).
	 */
	const ids = $derived(JSON.stringify(enabledChats(page.data?.store?.plugins)))
	const allowed = $derived(chatAllowedOn(page.url.pathname))
	const started = new Set<ChatVendor>()

	$effect(() => {
		const chats = JSON.parse(ids) as Record<ChatVendor, string>
		if (!browser || !allowed || !Object.keys(chats).length) return
		const start = () => {
			for (const [vendor, id] of Object.entries(chats) as [ChatVendor, string][]) {
				if (started.has(vendor)) continue
				started.add(vendor)
				try {
					loadChat(vendor, id)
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
