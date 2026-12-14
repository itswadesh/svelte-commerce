<script lang="ts">
	import { page } from '$app/state'
	import { X } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label'
	import { activeBackendProxy } from '$lib/core/connectors/init'
	import { fade, slide } from '$lib/motion'
	import { formatPrice } from '$lib/utils/price'
	import { dayName, isoDay, type Plan } from '$lib/delivery-plan'

	// A shopper's delivery plan (GoCommerce D579), opened from the link in their email: pause the days
	// they are away, resume one, or stop the plan. Read and changed in the browser through the
	// connector's pass-through. What this month's delivered days come to is shown; nothing is charged.
	const token = $derived(page.params.token ?? '')
	const url = (tail = '') => `${activeBackendProxy()?.path ?? ''}/x/delivery-plans/plans/${encodeURIComponent(token)}${tail}`

	let plan = $state<Plan | null>(null)
	let missing = $state(false)
	let busy = $state('')
	let problem = $state('')
	let from = $state(isoDay(1))
	let to = $state(isoDay(1))
	let confirmStop = $state(false)

	$effect(() => {
		if (!token) return
		// Without the pass-through the call would land on this storefront and read as a bad link.
		if (!activeBackendProxy()) return void (problem = 'Plans cannot be opened online right now. Please contact the shop.')
		fetch(url(), { headers: { accept: 'application/json' } })
			.then(async (r) => (r.ok ? ((plan = (await r.json()).data), (missing = false)) : (missing = true)))
			.catch(() => (problem = 'Your plan did not load. Check your connection and reload the page.'))
	})

	async function act(what: string, tail: string, body?: object) {
		busy = what
		problem = ''
		try {
			const r = await fetch(url(tail), {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: body ? JSON.stringify(body) : undefined
			})
			const j = await r.json().catch(() => null)
			if (r.ok) plan = j.data
			else {
				const msg = String(j?.error?.message ?? '')
				problem = msg ? msg.charAt(0).toUpperCase() + msg.slice(1) + '.' : 'That did not go through. Try again.'
			}
		} catch {
			problem = 'That did not go through. Check your connection and try again.'
		} finally {
			busy = ''
			confirmStop = false
		}
	}

	// The engine counts the amount in minor units; Intl knows how many decimals the currency has.
	const money = (m: { amount_minor: number; currency: string }) =>
		formatPrice(
			m.amount_minor / 10 ** (new Intl.NumberFormat('en', { style: 'currency', currency: m.currency }).resolvedOptions().maximumFractionDigits ?? 2),
			m.currency
		)
	const upcoming = $derived((plan?.paused ?? []).filter((d) => d >= isoDay(1)))
</script>

<svelte:head>
	<title>Your delivery plan</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page-width py-6 md:py-10">
	<div class="mx-auto max-w-xl">
		<h1 class="page-heading">Your delivery plan</h1>

		{#if missing}
			<p in:fade class="mt-4 text-sm text-muted-foreground">
				This plan link does not work. Check that the whole link from your email was opened, or ask the shop.
			</p>
		{:else if !plan}
			{#if problem}<p class="mt-4 text-sm text-destructive" role="alert">{problem}</p>{:else}<div
					class="mt-6 h-40 animate-pulse rounded-lg bg-muted"
					aria-hidden="true"
				></div>{/if}
		{:else}
			<div in:fade class="mt-6 space-y-5">
				<section class="rounded-lg border bg-card p-4 md:p-5">
					<p class="text-base font-semibold">{plan.quantity} × {plan.product}{plan.variant ? ` · ${plan.variant}` : ''}</p>
					<p class="mt-1 text-sm text-muted-foreground">{plan.days_label}, from {dayName(plan.start_on)}</p>
					{#if plan.status === 'cancelled'}
						<p class="mt-3 text-sm font-medium text-destructive">This plan is stopped. Nothing more is delivered on it.</p>
					{/if}
					<p class="mt-3 text-sm">
						This month: {plan.month.deliveries}
						{plan.month.deliveries === 1 ? 'delivery' : 'deliveries'}{plan.month.deliveries ? `, ${money(plan.month.amount)}` : ''}
					</p>
					<p class="mt-1 text-xs text-muted-foreground">Nothing is charged here. The shop tells you how to pay for what is delivered.</p>
				</section>

				{#if plan.status === 'active'}
					<section class="rounded-lg border bg-card p-4 md:p-5" aria-labelledby="pause-heading">
						<h2 id="pause-heading" class="text-sm font-semibold">Pause days you are away</h2>
						<div class="mt-3 grid grid-cols-2 gap-3">
							<div class="space-y-1.5">
								<Label for="pause-from">First day</Label>
								<Input id="pause-from" type="date" class="min-w-0 px-2" min={isoDay(1)} bind:value={from} oninput={() => to < from && (to = from)} />
							</div>
							<div class="space-y-1.5">
								<Label for="pause-to">Last day</Label>
								<Input id="pause-to" type="date" class="min-w-0 px-2" min={from} bind:value={to} />
							</div>
						</div>
						<Button
							class="plan-press mt-3 w-full sm:w-auto"
							disabled={!!busy || !from}
							onclick={() => act('pause', '/pause', { from, to: to || from })}
						>
							{busy === 'pause' ? 'Pausing…' : 'Pause these days'}
						</Button>

						{#if upcoming.length}
							<div transition:slide class="mt-4">
								<p class="text-sm font-medium">Paused</p>
								<ul class="mt-2 flex flex-wrap gap-2">
									{#each upcoming as d (d)}
										<li transition:fade>
											<button
												type="button"
												class="plan-press plan-chip"
												disabled={!!busy}
												aria-label="Resume {dayName(d)}"
												onclick={() => act('resume', '/resume', { from: d, to: d })}
											>
												{dayName(d)}
												<X class="h-3.5 w-3.5" aria-hidden="true" />
											</button>
										</li>
									{/each}
								</ul>
								<p class="mt-1.5 text-xs text-muted-foreground">Tap a day to have it delivered again.</p>
							</div>
						{/if}
					</section>

					{#if problem}<p in:fade class="text-sm text-destructive" role="alert">{problem}</p>{/if}

					<section class="rounded-lg border bg-card p-4 md:p-5">
						{#if confirmStop}
							<div transition:slide>
								<p class="text-sm">Stop this plan? Nothing more is delivered on it. To start again, set up a new plan on the product page.</p>
								<div class="mt-3 flex flex-wrap gap-2">
									<Button variant="destructive" class="plan-press" disabled={!!busy} onclick={() => act('cancel', '/cancel')}>
										{busy === 'cancel' ? 'Stopping…' : 'Stop the plan'}
									</Button>
									<Button variant="outline" class="plan-press" onclick={() => (confirmStop = false)}>Keep it</Button>
								</div>
							</div>
						{:else}
							<Button variant="outline" class="plan-press" onclick={() => (confirmStop = true)}>Stop this plan</Button>
						{/if}
					</section>
				{/if}
			</div>
		{/if}
	</div>
</div>

<style>
	.plan-chip {
		display: inline-flex;
		min-height: 2.75rem;
		align-items: center;
		gap: 0.375rem;
		border: 1px solid hsl(var(--input));
		border-radius: var(--radius, 0.375rem);
		padding: 0 0.75rem;
		font-size: 0.875rem;
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			border-color var(--motion-fast, 150ms) var(--motion-ease, ease-out);
	}
	.plan-chip:focus-visible {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.plan-chip:hover {
			border-color: hsl(var(--foreground) / 0.4);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		:global(.plan-press:active:not(:disabled)) {
			transform: scale(0.97);
		}
	}
</style>
