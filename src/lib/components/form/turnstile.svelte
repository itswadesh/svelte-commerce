<script lang="ts" module>
	type TurnstileApi = {
		render: (el: HTMLElement, opts: Record<string, unknown>) => string
		reset: (id: string) => void
		remove: (id: string) => void
	}

	let pending: Promise<TurnstileApi> | undefined

	/** Cloudflare's script, added once per page and only when a form with the check is drawn. */
	function load(): Promise<TurnstileApi> {
		const w = window as unknown as { turnstile?: TurnstileApi }
		if (w.turnstile) return Promise.resolve(w.turnstile)
		pending ??= new Promise((resolve, reject) => {
			const s = document.createElement('script')
			s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
			s.async = true
			s.onload = () => (w.turnstile ? resolve(w.turnstile) : reject(new Error('turnstile')))
			s.onerror = () => {
				pending = undefined
				s.remove()
				reject(new Error('turnstile'))
			}
			document.head.appendChild(s)
		})
		return pending
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte'
	import { fly } from '$lib/motion'

	/**
	 * The store's robot check on a public form: Cloudflare Turnstile (GoCommerce D441). A form draws it
	 * only while the store has the check on, so the script loads on those pages alone. This only gets a
	 * token; the engine asks Cloudflare whether it is good before it takes the form. A token works once,
	 * so a form calls reset() after the engine has refused what it sent.
	 */
	let { siteKey, token = $bindable('') }: { siteKey: string; token?: string } = $props()

	let box = $state<HTMLDivElement | null>(null)
	let failed = $state(false)
	let widget: string | undefined
	// Normal is 300 px wide; a phone's card can be narrower, and the page must not scroll sideways.
	let compact = $state(false)

	export function reset() {
		token = ''
		if (widget) (window as unknown as { turnstile?: TurnstileApi }).turnstile?.reset(widget)
	}

	onMount(() => {
		let gone = false
		compact = (box?.clientWidth ?? 300) < 300
		load()
			.then((ts) => {
				if (gone || !box) return
				widget = ts.render(box, {
					sitekey: siteKey,
					size: compact ? 'compact' : 'flexible',
					theme: 'auto',
					callback: (t: string) => (token = t),
					'expired-callback': () => (token = ''),
					'error-callback': () => {
						token = ''
					}
				})
			})
			.catch(() => (failed = true))
		return () => {
			gone = true
			if (widget) (window as unknown as { turnstile?: TurnstileApi }).turnstile?.remove(widget)
		}
	})
</script>

<div class="space-y-1.5">
	<!-- Space held for the widget, so the button under it does not jump when it arrives. -->
	<div bind:this={box} class="w-full {compact ? 'min-h-[140px]' : 'min-h-[65px]'}"></div>
	{#if failed}
		<p in:fly={{ y: -2 }} class="text-sm text-destructive" role="alert">
			The check that you are not a robot did not load. Check your connection, then reload the page.
		</p>
	{/if}
</div>
