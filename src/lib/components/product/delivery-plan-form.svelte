<script lang="ts">
	import { tick } from 'svelte'
	import { page } from '$app/state'
	import { Check, Repeat } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label'
	import { Textarea } from '$lib/components/ui/textarea'
	import { activeBackendProxy } from '$lib/core/connectors/init'
	import { useProductState } from '$lib/core/composables/index.js'
	import { fade, scale, slide } from '$lib/motion'
	import { WEEKDAYS, isoDay, planErrors, type PlanField, type PlanForm } from '$lib/delivery-plan'

	// A standing order for a product the store delivers on a plan (GoCommerce D579): how many, which
	// weekdays and from when. It goes from the browser through the connector's pass-through, as the
	// old-gold form does, and asks the engine first, so a store with plans off shows nothing.
	// Nothing is paid here.
	const productState = useProductState()
	const productId = $derived(String(page.data?.product?.id ?? ''))
	const variantId = $derived(Number(productState.selectedVariant?.id || page.data?.product?.variants?.[0]?.id || 0))

	let offered = $state(false)
	let open = $state(false)
	let f = $state<PlanForm>({ quantity: 1, days: [1, 2, 3, 4, 5, 6, 7], start_on: isoDay(1), name: '', email: '', phone: '', address: '' })
	let submitted = $state(false)
	let loading = $state(false)
	let serverError = $state('')
	let token = $state('')
	let doneHeading = $state<HTMLHeadingElement | null>(null)

	const errors = $derived(planErrors(f))
	const shown = (k: PlanField) => (submitted ? errors[k] : '')

	$effect(() => {
		const id = productId
		const base = activeBackendProxy()?.path
		if (!id || !base) return
		fetch(`${base}/x/delivery-plans/products/${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } })
			.then((r) => (r.ok ? r.json() : null))
			.then((j) => (offered = j?.data?.available === true))
			.catch(() => (offered = false))
	})

	function toggleDay(d: number) {
		f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d].sort()
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault()
		submitted = true
		serverError = ''
		if (Object.values(errors).some(Boolean)) return
		const base = activeBackendProxy()?.path
		if (!base || !variantId) return (serverError = 'Plans cannot be started online right now. Please contact the shop.')
		loading = true
		try {
			const res = await fetch(`${base}/x/delivery-plans/plans`, {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({
					...f,
					variant_id: variantId,
					name: f.name.trim(),
					email: f.email.trim(),
					phone: f.phone.trim(),
					address: f.address.trim()
				})
			})
			const j = await res.json().catch(() => null)
			if (res.ok && j?.data?.token) {
				token = j.data.token
				await tick()
				doneHeading?.focus()
				return
			}
			const msg = String(j?.error?.message ?? '')
			serverError =
				res.status === 429
					? 'Too many tries from here just now. Wait a minute, then press Start again.'
					: msg
						? msg.charAt(0).toUpperCase() + msg.slice(1) + '.'
						: 'Your plan did not start. Check your connection and press Start again.'
		} catch {
			serverError = 'Your plan did not start. Check your connection and press Start again.'
		} finally {
			loading = false
		}
	}
</script>

{#if offered}
	<section class="dp mt-4 rounded-lg border bg-card p-4" aria-labelledby="dp-heading">
		{#if token}
			<div in:fade role="status">
				<div in:scale={{ start: 0.8 }} class="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-success/10">
					<Check class="h-5 w-5 text-success" aria-hidden="true" />
				</div>
				<h2 id="dp-heading" bind:this={doneHeading} tabindex="-1" class="text-base font-semibold outline-none">Your plan is set</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					We have emailed the link to {f.email.trim()}. Use it to pause the days you are away or stop the plan.
				</p>
				<div class="mt-3"><Button href="/plan/{token}" variant="outline">Open my plan</Button></div>
			</div>
		{:else}
			<div class="flex items-start gap-3">
				<Repeat class="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
				<div class="min-w-0 flex-1">
					<h2 id="dp-heading" class="text-sm font-semibold">Deliver on chosen days</h2>
					<p class="mt-0.5 text-sm text-muted-foreground">Set the days once and pause them when you are away.</p>
				</div>
				{#if !open}
					<Button variant="outline" size="sm" class="dp-press shrink-0" onclick={() => (open = true)} aria-expanded="false" aria-controls="dp-form"
						>Set up</Button
					>
				{/if}
			</div>

			{#if open}
				<form id="dp-form" transition:slide class="mt-4 space-y-4" novalidate onsubmit={submit}>
					<div class="space-y-1.5">
						<Label for="dp-qty">How many each day</Label>
						<Input
							id="dp-qty"
							type="number"
							inputmode="numeric"
							min={1}
							max={100}
							class="w-24"
							bind:value={f.quantity}
							aria-invalid={shown('quantity') ? 'true' : undefined}
						/>
						{#if shown('quantity')}<p in:fade class="text-sm text-destructive">{shown('quantity')}</p>{/if}
					</div>

					<fieldset>
						<legend class="text-sm font-medium">Days</legend>
						<div class="mt-2 grid grid-cols-7 gap-1">
							{#each WEEKDAYS as [d, label] (d)}
								<label class="dp-chip">
									<input type="checkbox" class="sr-only" checked={f.days.includes(d)} onchange={() => toggleDay(d)} />
									<span>{label}</span>
								</label>
							{/each}
						</div>
						{#if shown('days')}<p in:fade class="mt-1.5 text-sm text-destructive">{shown('days')}</p>{/if}
					</fieldset>

					<div class="space-y-1.5">
						<Label for="dp-start">First delivery</Label>
						<Input
							id="dp-start"
							type="date"
							min={isoDay(1)}
							class="w-auto"
							bind:value={f.start_on}
							aria-invalid={shown('start_on') ? 'true' : undefined}
						/>
						{#if shown('start_on')}<p in:fade class="text-sm text-destructive">{shown('start_on')}</p>{/if}
					</div>

					{#each [['name', 'Your name', 'name', 'text'], ['phone', 'Phone', 'tel', 'tel'], ['email', 'Email', 'email', 'email']] as [k, label, auto, type] (k)}
						<div class="space-y-1.5">
							<Label for="dp-{k}">{label}</Label>
							<Input
								id="dp-{k}"
								{type}
								autocomplete={auto as 'name' | 'tel' | 'email'}
								bind:value={f[k as 'name' | 'phone' | 'email']}
								aria-invalid={shown(k as PlanField) ? 'true' : undefined}
							/>
							{#if shown(k as PlanField)}<p in:fade class="text-sm text-destructive">{shown(k as PlanField)}</p>{/if}
						</div>
					{/each}

					<div class="space-y-1.5">
						<Label for="dp-address">Delivery address</Label>
						<Textarea
							id="dp-address"
							rows={3}
							autocomplete="street-address"
							maxlength={1000}
							bind:value={f.address}
							aria-invalid={shown('address') ? 'true' : undefined}
						/>
						{#if shown('address')}<p in:fade class="text-sm text-destructive">{shown('address')}</p>{/if}
					</div>

					{#if serverError}<p in:fade class="text-sm text-destructive" role="alert">{serverError}</p>{/if}

					<p class="text-xs text-muted-foreground">Nothing is paid here. The shop tells you how to pay for what is delivered.</p>
					<Button type="submit" class="dp-press w-full" disabled={loading}>
						{#if loading}
							<span class="border-current/30 h-4 w-4 animate-spin rounded-full border-2 border-t-current" aria-hidden="true"></span>
							Starting…
						{:else}
							Start my plan
						{/if}
					</Button>
				</form>
			{/if}
		{/if}
	</section>
{/if}

<style>
	.dp-chip span {
		display: flex;
		min-height: 2.75rem;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		border: 1px solid hsl(var(--input));
		border-radius: var(--radius, 0.375rem);
		font-size: 0.8125rem;
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			background-color var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			color var(--motion-fast, 150ms) var(--motion-ease, ease-out);
	}
	.dp-chip input:checked + span {
		border-color: hsl(var(--foreground));
		background: hsl(var(--foreground));
		color: hsl(var(--background));
	}
	.dp-chip input:focus-visible + span {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.dp-chip:hover span {
			border-color: hsl(var(--foreground) / 0.4);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.dp-chip:active span,
		:global(.dp-press:active) {
			transform: scale(0.97);
		}
	}
</style>
