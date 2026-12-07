<script lang="ts">
	import { page } from '$app/state'
	import { formatPrice } from '$lib/utils/price'
	import { fromMinor } from '$lib/affiliate'

	let { data } = $props()
	const d = $derived(data.dashboard)
	const money = (m: { amount_minor: number; currency: string }) => formatPrice(fromMinor(m.amount_minor, m.currency), m.currency)
	const link = $derived(`${page.url.origin}/?ref=${d.slug}`)
	const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
	const status = { pending: 'Awaiting delivery', earned: 'Earned', void: 'Cancelled or returned' }

	let copied = $state(false)
	async function copy() {
		try {
			await navigator.clipboard.writeText(link)
			copied = true
			setTimeout(() => (copied = false), 1800)
		} catch {
			/* the link stays on screen to select by hand */
		}
	}
</script>

<svelte:head>
	<title>Your commission</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<div class="page-width mx-auto max-w-3xl py-8">
	<p class="text-sm text-muted-foreground">Creator dashboard</p>
	<h1 class="mt-1 text-2xl font-semibold tracking-tight">{d.name}</h1>
	<p class="mt-2 text-sm text-muted-foreground">
		You earn {d.commission_bp / 100}% of each order placed within {d.window_days} days of a shopper following your link, once the order is delivered.
	</p>

	<div class="mt-4 flex items-center gap-2 rounded-lg border border-border p-2">
		<code class="min-w-0 flex-1 truncate px-1 text-sm">{link}</code>
		<button type="button" class="copy rounded-md border border-border px-3 py-1.5 text-sm font-medium" onclick={copy}>
			{copied ? 'Copied' : 'Copy link'}
		</button>
	</div>

	<dl class="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
		<div class="tile rounded-lg border border-border p-3">
			<dt>Clicks</dt>
			<dd>{d.clicks}</dd>
		</div>
		<div class="tile rounded-lg border border-border p-3">
			<dt>Awaiting delivery</dt>
			<dd>{money(d.pending)}</dd>
		</div>
		<div class="tile rounded-lg border border-border p-3">
			<dt>Earned, to be paid</dt>
			<dd>{money(d.earned)}</dd>
		</div>
		<div class="tile rounded-lg border border-border p-3">
			<dt>Paid</dt>
			<dd>{money(d.paid)}</dd>
		</div>
	</dl>

	<h2 class="mt-8 text-lg font-semibold">Orders</h2>
	{#if d.orders.length}
		<ul class="mt-2 divide-y divide-border rounded-lg border border-border">
			{#each d.orders as o (o.number)}
				<li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 p-3 text-sm">
					<div>
						<p class="font-medium">#{o.number}</p>
						<p class="text-muted-foreground">{day(o.placed_at)} · order {money(o.total)}</p>
					</div>
					<div class="text-right">
						<p class="font-medium" class:line-through={o.status === 'void'}>{money(o.commission)}</p>
						<p class="text-muted-foreground">{o.paid ? 'Paid' : status[o.status]}</p>
					</div>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mt-2 text-sm text-muted-foreground">No orders yet. Orders placed through your link show here.</p>
	{/if}
	<p class="mt-6 text-xs text-muted-foreground">
		Who placed each order is never shown here. Keep this page's address private: anyone with it sees these figures.
	</p>
</div>

<style>
	.tile dt {
		font-size: 0.75rem;
		opacity: 0.7;
	}
	.tile dd {
		margin-top: 0.25rem;
		font-size: 1.125rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.copy {
		transition:
			transform 150ms ease,
			opacity 150ms ease;
	}
	.copy:hover {
		opacity: 0.85;
	}
	.copy:active {
		transform: scale(0.97);
	}
	@media (prefers-reduced-motion: reduce) {
		.copy {
			transition: none;
		}
		.copy:active {
			transform: none;
		}
	}
</style>
