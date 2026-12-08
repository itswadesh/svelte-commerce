<script lang="ts">
	import { onMount } from 'svelte'
	import { fade } from '$lib/motion'
	import { reviewService } from '$lib/core/services/index.js'
	import { Star } from '@lucide/svelte'

	/**
	 * A seller's ratings from buyers of delivered orders (GoCommerce D452, connector 0.82): the
	 * average, how many, and the newest comments. A store with seller ratings off answers null, and
	 * a seller with none yet has nothing to show, so this renders nothing in either case.
	 */
	type Rating = { id: string; name: string; rating: number; comment: string; createdAt: string }
	type Summary = { average: number; count: number; ratings: Rating[] }

	let { slug = '' }: { slug?: string } = $props()

	let summary = $state<Summary | null>(null)
	const comments = $derived((summary?.ratings ?? []).filter((r) => r.comment))
	const day = (at: string) => new Date(at).toLocaleDateString([], { dateStyle: 'medium' })

	onMount(async () => {
		if (!slug || typeof (reviewService as any)?.sellerRatings !== 'function') return
		summary = await (reviewService as any).sellerRatings(slug).catch(() => null)
	})
</script>

{#snippet stars(value: number, cls: string)}
	<span class="flex" aria-hidden="true">
		{#each [1, 2, 3, 4, 5] as n}
			<Star class="{cls} {n <= Math.round(value) ? 'fill-warning text-warning' : 'fill-muted text-border-strong'}" />
		{/each}
	</span>
{/snippet}

{#if summary?.count}
	<section class="mb-8 rounded-lg border border-border bg-background p-4 sm:p-6" aria-labelledby="seller-ratings-heading" data-testid="seller-ratings" in:fade>
		<h2 id="seller-ratings-heading" class="text-lg font-semibold text-foreground">Ratings from buyers</h2>
		<p class="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
			{@render stars(summary.average, 'size-5')}
			<span><span class="text-base font-semibold text-foreground">{summary.average.toFixed(1)}</span> out of 5</span>
			<span>· {summary.count} {summary.count === 1 ? 'rating' : 'ratings'}</span>
		</p>
		{#if comments.length}
			<ul class="mt-4 divide-y divide-border">
				{#each comments as r (r.id)}
					<li class="py-3">
						<p class="flex items-center gap-2 text-sm">
							{@render stars(r.rating, 'size-4')}
							<span class="sr-only">{r.rating} out of 5</span>
							<span class="font-medium text-foreground">{r.name || 'A buyer'}</span>
							<time class="text-muted-foreground" datetime={r.createdAt}>· {day(r.createdAt)}</time>
						</p>
						<p class="mt-1 whitespace-pre-wrap break-words text-sm text-foreground">{r.comment}</p>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
