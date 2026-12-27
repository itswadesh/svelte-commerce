<script module lang="ts">
	import { enabledTags } from '$lib/ad-tags'
	import { resolveKlaviyoConfig } from '$lib/klaviyo'
	import { splitHeaderCode } from '$lib/store-scripts'

	// The store's own pasted code that can run (store-header-code.svelte), or thank-you page code.
	const runsStoreCode = (p: Record<string, any> | null | undefined, origin?: string) =>
		!!p?.headerScripts?.active && (!!splitHeaderCode(p.headerScripts.html, origin).code || !!String(p.headerScripts.thankYouHtml ?? '').trim())

	/**
	 * A store that runs anything that tracks has something to ask about: a tag or pixel
	 * (ad-tags.svelte), Klaviyo (klaviyo-consent.svelte), or code the store pasted in itself. Every
	 * one of them waits for the answer.
	 */
	export const asksConsent = (plugins: Record<string, any> | null | undefined, origin?: string) =>
		Object.keys(enabledTags(plugins)).length > 0 || resolveKlaviyoConfig(plugins ?? undefined).active || runsStoreCode(plugins, origin)

	/** Shows the banner again, so a choice is as easy to change or take back as it was to make. */
	export const openConsentBanner = () => window.dispatchEvent(new Event('consentopen'))
</script>

<script lang="ts">
	import { page } from '$app/state'
	import { onMount, tick } from 'svelte'
	import { Button } from '$lib/components/ui/button'
	import { Switch } from '$lib/components/ui/switch'
	import PolicyLink from '$lib/components/common/policy-link.svelte'
	import { fade, fly } from '$lib/motion'
	import { onFirstInteraction } from '$lib/utils/on-first-interaction'
	import { parseConsent, saveConsent, savedConsent, type Consent } from '$lib/consent'

	const tracking = $derived(asksConsent(page.data?.store?.plugins, page.url.origin))

	let showBanner = $state(false)
	// The per-kind choice, shown when the shopper asks to choose rather than take all or nothing.
	let choosing = $state(false)
	let analytics = $state(false)
	let marketing = $state(false)
	let banner: HTMLDivElement | undefined = $state()

	// The switches start from what was saved, so reopening shows the standing choice; a first visit
	// starts with both off.
	function fromSaved() {
		const saved = parseConsent(savedConsent())
		analytics = saved?.analytics_storage === 'granted'
		marketing = saved?.ad_storage === 'granted'
	}

	// A saved choice is re-applied by the inline consent script in app.html, before tags load, so a
	// returning visitor is never asked again. A first-time visitor is asked on their first
	// interaction, which keeps the banner out of the first paint. It is fixed over the page, so it
	// moves nothing when it appears (CLS 0).
	onMount(() => {
		// Opened again from the footer's Cookie settings: focus moves to it, since it appears away
		// from the link.
		const reopen = async () => {
			fromSaved()
			choosing = false
			showBanner = true
			await tick()
			banner?.focus()
		}
		window.addEventListener('consentopen', reopen)
		// A saved choice that cannot be read is no choice: the shopper is asked again.
		const stop = parseConsent(savedConsent()) ? () => {} : onFirstInteraction(() => (showBanner = true))
		return () => {
			window.removeEventListener('consentopen', reopen)
			stop()
		}
	})

	function choose(settings: Consent) {
		// Every tag and Klaviyo waits on the choice itself (consent.ts); one taken back reloads the
		// page without it.
		saveConsent(settings)
		showBanner = false
	}

	const on = (yes: boolean) => (yes ? 'granted' : 'denied')
</script>

{#if showBanner && tracking}
	<div
		bind:this={banner}
		in:fly={{ y: 12 }}
		out:fade
		role="region"
		aria-label="Cookie consent"
		tabindex="-1"
		class="fixed left-4 right-4 z-toast rounded-lg border bg-card p-4 shadow-z-10 outline-none max-sm:bottom-[calc(5rem+var(--bottom-bar-space,0px))] sm:bottom-[calc(1.5rem+var(--bottom-bar-space,0px))] sm:right-auto sm:max-w-sm"
	>
		<p class="text-sm text-foreground">
			The store uses the cookies it needs to work. Analytics and marketing cookies wait until you allow them.
			<PolicyLink href="/privacy-policy" class="text-primary underline-offset-4 hover:underline">Privacy Policy</PolicyLink>
		</p>

		{#if choosing}
			<fieldset class="mt-3 space-y-3 border-t pt-3" in:fade>
				<legend class="sr-only">Choose which cookies to allow</legend>
				<div class="flex items-start justify-between gap-3">
					<div class="text-sm">
						<p class="font-medium text-foreground" id="consent-necessary">Necessary</p>
						<p class="text-xs text-muted-foreground">Your bag, sign-in and this choice. Always on.</p>
					</div>
					<Switch checked disabled aria-labelledby="consent-necessary" />
				</div>
				<div class="flex items-start justify-between gap-3">
					<label class="text-sm" for="consent-analytics">
						<span class="block font-medium text-foreground">Analytics</span>
						<span class="block text-xs text-muted-foreground">How visitors use the store, so it can be improved.</span>
					</label>
					<Switch id="consent-analytics" bind:checked={analytics} />
				</div>
				<div class="flex items-start justify-between gap-3">
					<label class="text-sm" for="consent-marketing">
						<span class="block font-medium text-foreground">Marketing</span>
						<span class="block text-xs text-muted-foreground">Ad pixels, and the store's emails about what you viewed.</span>
					</label>
					<Switch id="consent-marketing" bind:checked={marketing} />
				</div>
				<Button variant="outline" size="sm" class="w-full" onclick={() => choose({ ad_storage: on(marketing), analytics_storage: on(analytics) })}
					>Save my choice</Button
				>
			</fieldset>
		{:else}
			<button
				type="button"
				class="mt-2 rounded-sm text-sm text-primary underline-offset-4 transition-opacity duration-fast hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-70 max-md:min-h-11"
				onclick={async () => {
					fromSaved()
					choosing = true
					// The button goes as the choices appear; focus moves to the first of them.
					await tick()
					document.getElementById('consent-analytics')?.focus()
				}}>Choose what to allow</button
			>
		{/if}

		<!-- The two answers carry the same weight: saying no is as easy as saying yes. -->
		<div class="mt-3 grid grid-cols-2 gap-2">
			<Button size="sm" onclick={() => choose({ ad_storage: 'denied', analytics_storage: 'denied' })}>Required only</Button>
			<Button size="sm" onclick={() => choose({ ad_storage: 'granted', analytics_storage: 'granted' })}>Accept all</Button>
		</div>
	</div>
{/if}
