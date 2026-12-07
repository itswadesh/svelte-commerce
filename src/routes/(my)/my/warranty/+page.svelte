<script lang="ts">
	import { Button } from '$lib/components/ui/button'

	let { data } = $props()
	const day = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
	const STATUS = { pending: 'Being checked', approved: 'Registered', declined: 'Not registered' }
	const TONE = { pending: 'bg-muted text-foreground', approved: 'bg-success/10 text-success', declined: 'bg-destructive/10 text-destructive' }
</script>

<svelte:head>
	<title>My warranties</title>
</svelte:head>

<div class="mx-auto max-w-3xl px-0 md:py-8">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h1 class="page-heading">Warranties</h1>
		<Button href="/warranty" variant="outline">Register a product</Button>
	</div>

	{#if data.failed}
		<p class="mt-6 text-sm text-muted-foreground" role="status">Your warranties could not be loaded just now. Try again in a moment.</p>
	{:else if !data.registrations.length}
		<p class="mt-6 text-sm text-muted-foreground">You have not registered a warranty with this email or phone yet.</p>
	{:else}
		<ul class="mt-6 space-y-3">
			{#each data.registrations as r (r.id)}
				<li class="item rounded-lg border bg-card p-4">
					<div class="flex flex-wrap items-start justify-between gap-2">
						<div class="min-w-0">
							<p class="break-words font-medium">{r.product}</p>
							<p class="text-sm text-muted-foreground">
								{r.order_number ? `Order ${r.order_number}` : `Serial ${r.serial_number}`} · bought {day(r.purchased_on)}
							</p>
						</div>
						<span class="rounded-full px-2.5 py-0.5 text-xs font-medium {TONE[r.status]}">{STATUS[r.status]}</span>
					</div>
					{#if r.expires_on}<p class="mt-2 text-sm">Covered until <strong>{day(r.expires_on)}</strong></p>{/if}
					{#if r.note}<p class="mt-2 text-sm text-muted-foreground">{r.note}</p>{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.item {
		animation: appear 220ms ease-out both;
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.item {
			animation: none;
		}
	}
</style>
