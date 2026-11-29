<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { Check, Copy, Loader, X } from '@lucide/svelte'
	import { z } from 'zod'
	import { services } from 'kitcommerce.config'
	import { Button } from '$lib/components/ui/button'
	import Input from '$lib/components/ui/input/input.svelte'
	import { dialog } from '$lib/actions/dialog.js'
	import { fade, scale } from '$lib/motion'

	/**
	 * The newsletter's signup popup (ext/newsletter, D381): the same list as the footer box, asked in
	 * a small window after a wait or, on a computer, when the pointer heads for the tabs. Off unless
	 * the store switched `popup` on. A close or a signup is remembered in this browser for
	 * `popup_days`, so the window is asked once, not on every page.
	 *
	 * It posts through the connector's newsletterService with source "popup" — storeService.post
	 * stamps every signup "storefront" — and the engine answers that source with the welcome code,
	 * which no public setting carries.
	 */
	type Settings = Record<string, unknown>
	type Subscribe = (input: { email: string; source?: string }) => Promise<{ code?: string } | undefined>

	// Pages where a window over the page gets in the way of finishing something.
	const HIDDEN = ['/checkout', '/cart', '/profile', '/auth', '/my', '/sign-in', '/order', '/newsletter', '/subscription-success']
	const STORE_KEY = 'signup-popup-until'

	let settings = $state<Settings | null>(null)
	let open = $state(false)
	let email = $state('')
	let website = $state('')
	let status = $state<'idle' | 'sending' | 'done' | 'error'>('idle')
	let message = $state('')
	let code = $state('')
	let copied = $state(false)
	let shownThisView = false

	const id = $props.id()
	const path = $derived(page.url.pathname)
	const hiddenHere = $derived(HIDDEN.some((h) => path === h || path.startsWith(h + '/')))

	const newsletter = () => Reflect.get(services as object, 'newsletterService') as { subscribe?: Subscribe } | undefined

	function readUntil(): number {
		try {
			return Number(localStorage.getItem(STORE_KEY)) || 0
		} catch {
			return 0
		}
	}

	// Closed or signed up: leave this browser alone for the store's number of days.
	function remember() {
		const days = Math.max(0, Number(settings?.popup_days ?? 14))
		try {
			localStorage.setItem(STORE_KEY, String(Date.now() + days * 86_400_000))
		} catch {
			// Private mode or blocked storage: the popup may ask again next visit, nothing worse.
		}
	}

	function show() {
		if (shownThisView || open || hiddenHere || readUntil() > Date.now()) return
		shownThisView = true
		open = true
	}

	function close() {
		open = false
		remember()
	}

	onMount(async () => {
		if (readUntil() > Date.now() || !newsletter()?.subscribe) return
		const plugins = Reflect.get(services as object, 'pluginsService') as
			| { list?: () => Promise<{ data?: Array<{ key?: string; settings?: Settings }> } | null | undefined> }
			| undefined
		try {
			const found = (await plugins?.list?.())?.data?.find((p) => p?.key === 'newsletter')
			if (found?.settings?.popup === true) settings = found.settings
		} catch {
			// No plugin list, no popup.
		}
	})

	// A wait per page view, and the exit-intent listener on a computer while it lasts.
	$effect(() => {
		if (!settings || hiddenHere) return
		void path
		shownThisView = false
		const delay = Math.max(0, Number(settings.popup_delay ?? 8)) * 1000
		const timer = setTimeout(show, delay)
		const desktop = settings.popup_exit === true && matchMedia('(hover: hover) and (pointer: fine)').matches
		const onLeave = (e: MouseEvent) => {
			if (!e.relatedTarget && e.clientY <= 0) show()
		}
		if (desktop) document.documentElement.addEventListener('mouseleave', onLeave)
		return () => {
			clearTimeout(timer)
			document.documentElement.removeEventListener('mouseleave', onLeave)
		}
	})

	// Off the page as it changes: a popup never follows a shopper into checkout.
	$effect(() => {
		if (hiddenHere && open) open = false
	})

	async function onsubmit(e: SubmitEvent) {
		e.preventDefault()
		if (status === 'sending') return
		if (!z.string().email().safeParse(email.trim()).success) {
			status = 'error'
			message = 'Enter a valid email address.'
			return
		}
		status = 'sending'
		message = ''
		try {
			// A filled honeypot is a bot: thank it and send nothing.
			const res = website.trim() ? undefined : await newsletter()?.subscribe?.({ email: email.trim(), source: 'popup' })
			code = typeof res?.code === 'string' ? res.code : ''
			status = 'done'
			remember()
		} catch (err: any) {
			status = 'error'
			message = err?.message || 'That did not go through. Please try again.'
		}
	}

	async function copyCode() {
		try {
			await navigator.clipboard.writeText(code)
			copied = true
			setTimeout(() => (copied = false), 2000)
		} catch {
			// The code stays on screen to copy by hand.
		}
	}
</script>

{#if open && settings}
	<div class="fixed inset-0 z-[1000002] flex items-center justify-center p-4">
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions (Esc and the Close button are the keyboard way out) -->
		<div class="absolute inset-0 bg-black/50" transition:fade aria-hidden="true" onclick={close}></div>
		<div
			role="dialog"
			aria-modal="true"
			aria-labelledby="{id}-title"
			aria-describedby={settings.popup_text ? `${id}-text` : undefined}
			tabindex="-1"
			use:dialog={close}
			transition:scale={{ duration: 200 }}
			class="relative w-full max-w-sm rounded-xl border bg-card p-5 text-card-foreground shadow-lg outline-none sm:p-6"
		>
			<h2 id="{id}-title" class="pr-10 text-lg font-semibold leading-snug">{settings.popup_heading || 'Join the list'}</h2>
			{#if settings.popup_text}
				<p id="{id}-text" class="mt-1.5 text-sm text-muted-foreground">{settings.popup_text}</p>
			{/if}

			{#if status === 'done'}
				<div class="mt-4 space-y-3" role="status" in:fade>
					<p class="flex items-center gap-2 text-sm font-medium text-success">
						<Check class="size-4 shrink-0" aria-hidden="true" />
						{settings.thanks || "Thanks — you're on the list."}
					</p>
					{#if code}
						<div class="flex items-center gap-2 rounded-lg border border-dashed p-2 pl-3">
							<span class="text-xs text-muted-foreground">Your code</span>
							<code class="min-w-0 flex-1 truncate font-mono text-base font-semibold tracking-wide">{code}</code>
							<Button
								variant="outline"
								class="h-11 shrink-0 transition-[transform,background-color] duration-fast ease-standard motion-safe:active:scale-95"
								onclick={copyCode}
								aria-label={copied ? 'Code copied' : `Copy the code ${code}`}
							>
								{#if copied}
									<Check aria-hidden="true" /> Copied
								{:else}
									<Copy aria-hidden="true" /> Copy
								{/if}
							</Button>
						</div>
					{/if}
					<Button class="h-11 w-full" variant="secondary" onclick={close}>Continue shopping</Button>
				</div>
			{:else}
				<form class="mt-4 space-y-2" {onsubmit} novalidate>
					<label for="{id}-email" class="text-xs text-muted-foreground">Email address</label>
					<Input
						id="{id}-email"
						type="email"
						name="email"
						autocomplete="email"
						inputmode="email"
						bind:value={email}
						aria-invalid={status === 'error' ? 'true' : undefined}
						aria-describedby={status === 'error' ? `${id}-error` : undefined}
						class="h-11 w-full bg-background {status === 'error' ? 'border-destructive focus-visible:ring-destructive' : ''}"
						required
					/>
					<!-- Honeypot: no person sees or reaches it, so only a form-filling bot fills it. -->
					<div class="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
						<label for="{id}-website">Website</label>
						<input id="{id}-website" type="text" name="website" tabindex="-1" autocomplete="off" bind:value={website} />
					</div>
					{#if status === 'error'}
						<p id="{id}-error" class="text-sm text-destructive" role="alert" in:fade>{message}</p>
					{/if}
					<Button
						type="submit"
						class="h-11 w-full transition-[transform,opacity] duration-fast ease-standard motion-safe:active:scale-[0.98]"
						disabled={status === 'sending'}
						aria-busy={status === 'sending'}
					>
						{#if status === 'sending'}
							<Loader class="motion-safe:animate-spin" aria-hidden="true" /> Signing up…
						{:else}
							Sign up
						{/if}
					</Button>
				</form>
			{/if}

			<!-- Last in the DOM so focus lands on the email field; drawn in the corner. -->
			<button
				type="button"
				class="absolute right-1 top-1 grid size-11 place-items-center rounded-md text-muted-foreground transition-[transform,color] duration-fast ease-standard hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring motion-safe:active:scale-90"
				aria-label="Close"
				onclick={close}
			>
				<X class="size-5" aria-hidden="true" />
			</button>
		</div>
	</div>
{/if}
