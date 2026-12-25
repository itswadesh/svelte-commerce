<script lang="ts">
	import { page } from '$app/state'
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'
	import { logoWidth } from './logo-size'

	/**
	 * Store brand mark: the uploaded store logo when present, otherwise the store name as a
	 * text wordmark — the same fallback the header uses. `variant="light"` is for dark
	 * backgrounds: the store's logo for dark backgrounds when it has one, else white text
	 * (the editorial footer recolors .text-white to ink itself).
	 */
	let {
		href = '/',
		variant = 'default',
		class: className = '',
		loading = 'eager'
	}: { href?: string; variant?: 'default' | 'light'; class?: string; loading?: 'eager' | 'lazy' } = $props()

	const store = $derived(page?.data?.store)
	const name = $derived(store?.name || 'Svelte Commerce')
	const src = $derived((variant === 'light' && store?.logoDark) || store?.logo)
</script>

<a {href} class="inline-flex min-h-11 min-w-11 items-center leading-none md:min-h-9 md:min-w-0 {className}" aria-label="{name} — home">
	{#if src}
		<!-- width/height hold the logo's own shape (read by the server, logo-shape.ts), else a 4:1 box
		     until the image arrives; `w-auto` then takes its real shape. The dark logo is another
		     file, so it keeps the 4:1 box. -->
		<img src={getImageCDNUrl(src, 400, 0)} alt={name} width={src === store?.logo ? logoWidth(page?.data?.logoShape, 36, 144, 200) : 144} height="36" {loading} decoding="async" class="h-9 w-auto max-w-[200px] object-contain" />
	{:else}
		<span class="font-serif text-[1.5rem] font-bold tracking-[0.02em] {variant === 'light' ? 'text-white' : 'text-foreground'}">
			{name}
		</span>
	{/if}
</a>
