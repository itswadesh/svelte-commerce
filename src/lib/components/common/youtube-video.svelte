<script module lang="ts">
	/**
	 * The player's address once the shopper asks for it: YouTube's privacy-enhanced domain, which
	 * sets no cookie until the video plays. The ID comes from a product's media list, so its shape
	 * is checked before it goes into an address.
	 */
	export const youtubeEmbedSrc = (id: string) =>
		/^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&modestbranding=1&playsinline=1` : ''
</script>

<script lang="ts">
	// A product video from YouTube, loaded only when the shopper presses play. Until then nothing
	// from YouTube or Google is fetched, not even the poster image, so a page with a video costs the
	// shopper no third-party request and no cookie they did not ask for. Pressing play is that ask.
	import { Play } from '@lucide/svelte'
	import { cn } from '$lib/core/utils/index.js'

	let { id, class: className = '', rounded = false }: { id: string; class?: string; rounded?: boolean } = $props()

	let playing = $state(false)
	const src = $derived(youtubeEmbedSrc(id))

	// The video sits inside the gallery's own clickable slide; play is its own action, not the
	// slide's "open full screen".
	const stop = (e: Event) => e.stopPropagation()
</script>

<div class={cn('relative aspect-square w-full overflow-hidden bg-muted', rounded && 'rounded-radius', className)}>
	{#if playing && src}
		<iframe
			class="absolute inset-0 h-full w-full"
			{src}
			title="Product video"
			frameborder="0"
			allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
			allowfullscreen
		></iframe>
	{:else if src}
		<button
			type="button"
			class="group absolute inset-0 flex flex-col items-center justify-center gap-2 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
			onclick={(e) => {
				stop(e)
				playing = true
			}}
			onkeydown={stop}
		>
			<span
				class="flex size-14 items-center justify-center rounded-full bg-background/90 shadow transition-transform duration-fast ease-standard group-hover:scale-105 group-active:scale-95 motion-reduce:transition-none motion-reduce:group-hover:scale-100 motion-reduce:group-active:scale-100"
			>
				<Play class="size-6 translate-x-0.5" aria-hidden="true" />
			</span>
			<span class="text-sm font-medium">Play video</span>
			<span class="px-4 text-center text-xs text-muted-foreground">Plays from YouTube</span>
		</button>
	{/if}
</div>
