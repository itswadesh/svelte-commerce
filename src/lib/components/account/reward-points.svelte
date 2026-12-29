<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { userService } from '$lib/core/services/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { fade, fly } from '$lib/motion'
	import { ArrowRight, Coins, Hourglass, LoaderCircle } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import {
		entryLabel,
		pointsCount,
		pointsDay,
		pointsReader,
		pointsShown,
		signedPoints,
		type PointsAccount,
		type PointsEntry
	} from '$lib/utils/reward-points'

	/**
	 * The shopper's reward points (GoCommerce D454): what they can spend, what it is worth, what is
	 * still on its way and when the balance lapses. On the dashboard (`full` false) the last few
	 * changes and a link to the rest; on /my/points the whole history, a page at a time. Nothing
	 * shows while the store has points off, or before the shopper has any.
	 */
	let { full = false }: { full?: boolean } = $props()

	// The dashboard shows the last few changes; the points page a page of twenty at a time.
	const pageSize = () => (full ? 20 : 3)
	let acct = $state<PointsAccount | null>(null)
	let entries = $state<PointsEntry[]>([])
	let loaded = $state(false)
	let failed = $state('')
	let more = $state(false)

	const read = pointsReader(userService)

	onMount(async () => {
		try {
			acct = (await read?.({ limit: pageSize(), offset: 0 })) ?? null
			entries = acct?.entries ?? []
		} catch (err) {
			// On the dashboard no points to show is the same as none: the rest of the account still works.
			acct = null
			if (full) failed = err instanceof Error && err.message ? err.message : 'Your points could not be loaded. Please try again.'
		} finally {
			loaded = true
		}
	})

	async function showMore() {
		if (!read || more) return
		more = true
		try {
			const next = await read({ limit: pageSize(), offset: entries.length })
			const seen = new Set(entries.map((e) => e.id))
			entries = [...entries, ...next.entries.filter((e) => !seen.has(e.id))]
			if (acct) acct = { ...acct, total: next.total }
		} catch (err) {
			failed = err instanceof Error && err.message ? err.message : 'More history could not be loaded. Please try again.'
		} finally {
			more = false
		}
	}

	const currency = $derived(acct?.currency || page?.data?.store?.currency?.code || '')
	const shown = $derived(pointsShown(acct))
	const expires = $derived(pointsDay(acct?.expiresAt))
	const hasMore = $derived(full && !!acct && entries.length < acct.total)
</script>

{#if full && !loaded}
	<p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
		<LoaderCircle class="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading your points…
	</p>
{:else if full && failed && !acct}
	<p class="text-sm text-destructive" role="alert" in:fade>{failed}</p>
{:else if full && !shown}
	<p class="text-sm text-muted-foreground" in:fade data-testid="points-empty">
		{acct?.on ? 'You have no points yet. You earn them on what you pay for, once your order arrives.' : 'This shop does not give reward points.'}
	</p>
{/if}

{#if shown && acct}
	<section
		class="points-card {full ? '' : 'mb-12'} rounded-md border border-border bg-card p-4 sm:p-6 md:p-8"
		aria-labelledby="points-heading"
		data-testid="reward-points"
		in:fade
	>
		<div class="flex flex-wrap items-start justify-between gap-3">
			<h2 id="points-heading" class="flex items-center gap-2 text-lg font-bold text-foreground">
				<Coins class="size-5 text-primary" aria-hidden="true" /> Reward points
			</h2>
			<div class="sm:text-right">
				<p class="points-balance text-2xl font-bold tabular-nums text-foreground" data-testid="points-balance">
					{pointsCount(acct.balance)}
				</p>
				{#if acct.value !== null && acct.balance > 0}
					<p class="text-sm text-muted-foreground" data-testid="points-value">Worth {formatPrice(acct.value, currency)}</p>
				{/if}
			</div>
		</div>

		<div class="mt-3 space-y-1 text-sm text-muted-foreground">
			{#if acct.balance > 0 && acct.value !== null}
				<p>Use them at checkout.</p>
			{/if}
			{#if acct.pending > 0}
				<p class="flex items-center gap-1.5" data-testid="points-pending">
					<Hourglass class="size-4 shrink-0" aria-hidden="true" />
					{pointsCount(acct.pending)} on the way. You can spend them once your order has arrived and its return window has closed.
				</p>
			{/if}
			{#if expires}
				<p data-testid="points-expiry">Your points expire on {expires} unless you earn or spend some before then.</p>
			{/if}
		</div>

		{#if entries.length}
			{#if full}<h3 class="mt-6 text-base font-semibold text-foreground">History</h3>{/if}
			<ul class="mt-4 divide-y divide-border border-t border-border" data-testid="points-history">
				{#each entries as e, i (e.id)}
					<li class="flex items-start justify-between gap-4 py-3 text-sm" in:fly={{ y: 6, delay: Math.min(i, 8) * 30 }}>
						<div class="min-w-0">
							<p class="break-words font-medium text-foreground">{entryLabel(e)}</p>
							<p class="text-xs text-muted-foreground">
								{pointsDay(e.createdAt)}{#if e.orderNo}{' · '}<a
										href="/my/orders/{encodeURIComponent(e.orderNo)}"
										class="underline-offset-2 transition-colors duration-fast ease-standard hover:text-foreground hover:underline focus-visible:text-foreground"
										>Order #{e.orderNo}</a
									>{/if}
							</p>
						</div>
						<p class="shrink-0 font-semibold tabular-nums {e.pending ? 'text-muted-foreground' : e.points < 0 ? 'text-foreground' : 'text-success'}">
							{signedPoints(e.points)}
						</p>
					</li>
				{/each}
			</ul>
		{/if}

		{#if full}
			{#if failed}<p class="mt-3 text-sm text-destructive" role="alert" in:fade>{failed}</p>{/if}
			{#if hasMore}
				<Button
					variant="outline"
					class="mt-4 h-11 w-full transition-transform duration-fast ease-standard motion-safe:active:scale-[0.98] sm:w-auto"
					onclick={showMore}
					disabled={more}
					data-testid="points-more"
				>
					{#if more}<LoaderCircle class="motion-safe:animate-spin" aria-hidden="true" /> Loading…{:else}Show more{/if}
				</Button>
			{/if}
		{:else}
			<a
				href="/my/points"
				class="group mt-4 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:underline"
				data-testid="points-link"
			>
				See all your points <ArrowRight
					class="size-4 transition-transform duration-fast ease-standard motion-safe:group-hover:translate-x-1"
					aria-hidden="true"
				/>
			</a>
		{/if}
	</section>
{/if}
