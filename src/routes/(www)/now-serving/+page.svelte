<script lang="ts">
	import { activeBackendProxy } from '$lib/core/connectors/init'
	import { fade, fly } from '$lib/motion'

	// Today's numbers being served (GoCommerce D583), for a waiting-room screen or a patient's phone:
	// one card per doctor, or one for the store. Numbers and staff names only, nothing about patients.
	// Read in the browser through the connector's pass-through, again every 20 seconds.
	type Queue = { staff?: string; token: number }
	let queues = $state<Queue[] | null>(null)
	let off = $state(false)

	$effect(() => {
		const base = activeBackendProxy()?.path
		if (!base) return void (off = true)
		const load = () =>
			fetch(`${base}/x/bookings/serving`, { headers: { accept: 'application/json' }, cache: 'no-store' })
				.then(async (r) => (r.ok ? (queues = (await r.json()).data?.queues ?? []) : (off = true)))
				.catch(() => {})
		load()
		const t = setInterval(load, 20000)
		return () => clearInterval(t)
	})
</script>

<svelte:head>
	<title>Now serving</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page-width py-6 md:py-10">
	<div class="mx-auto max-w-3xl">
		<h1 class="page-heading">Now serving</h1>

		{#if off}
			<p in:fade class="mt-4 text-sm text-muted-foreground">This shop does not show a queue online.</p>
		{:else if !queues}
			<div class="mt-6 grid gap-4 sm:grid-cols-2" aria-busy="true" aria-label="Loading">
				<div class="h-32 animate-pulse rounded-lg bg-muted/30"></div>
			</div>
		{:else if !queues.length}
			<p in:fade class="mt-4 text-sm text-muted-foreground">No one is booked in today.</p>
		{:else}
			<ul class="mt-6 grid gap-4 sm:grid-cols-2">
				{#each queues as q (q.staff ?? '')}
					<li class="rounded-lg border border-muted/30 bg-background p-5 text-center">
						<p class="text-sm text-muted-foreground">{q.staff || 'Token number'}</p>
						{#key q.token}
							<p in:fly={{ y: 8 }} class="mt-1 text-5xl font-bold tabular-nums text-foreground" aria-live="polite">
								{q.token || '–'}
							</p>
						{/key}
						{#if !q.token}<p class="mt-1 text-xs text-muted-foreground">Not started yet</p>{/if}
					</li>
				{/each}
			</ul>
			<p class="mt-4 text-xs text-muted-foreground">Updates on its own. Your number is on your booking confirmation.</p>
		{/if}
	</div>
</div>
