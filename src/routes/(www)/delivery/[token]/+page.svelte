<script lang="ts">
	import { enhance } from '$app/forms'
	import { slide, fade } from 'svelte/transition'
	import { prefersReducedMotion } from 'svelte/motion'

	let { data, form } = $props()
	const d = $derived(data.issue)
	const dur = $derived(prefersReducedMotion.current ? 0 : 200)

	let choice = $state('')
	let sending = $state(false)

	const day = (offset: number) => {
		const t = new Date()
		t.setDate(t.getDate() + offset)
		return t.toLocaleDateString('en-CA')
	}
	const address = $derived([d.address.line1, d.address.line2, d.address.city, d.address.state, d.address.postal_code].filter(Boolean).join(', '))
	const answered = $derived(form?.done ?? d.answer?.choice ?? '')
	const said = {
		reattempt: 'We will ask the courier to try again.',
		address: 'We will ask the courier to deliver to your new address.',
		cancel: 'We will ask the courier to bring the parcel back to us and cancel the delivery.'
	} as Record<string, string>
</script>

<svelte:head>
	<title>Delivery of order {d.order_number}</title>
	<meta name="robots" content="noindex, nofollow" />
	<meta name="referrer" content="no-referrer" />
</svelte:head>

<div class="page-width mx-auto max-w-xl px-4 py-8">
	<p class="text-sm text-muted-foreground">Order #{d.order_number}</p>
	<h1 class="mt-1 text-2xl font-semibold tracking-tight">We could not deliver your order</h1>
	{#if d.reason}
		<p class="mt-2 text-sm text-muted-foreground">The courier said: {d.reason}</p>
	{/if}
	{#if address}
		<p class="mt-1 text-sm text-muted-foreground">It was going to {address}.</p>
	{/if}

	{#if answered}
		<div class="mt-6 rounded-lg border border-border p-4" in:fade={{ duration: dur }} role="status">
			<p class="font-medium">Thank you, we have your answer.</p>
			<p class="mt-1 text-sm text-muted-foreground">
				{said[answered] ?? ''}
				{#if form && !form.passed}The shop will pass it on to the courier.{/if}
			</p>
		</div>
	{:else}
		<form
			method="POST"
			class="mt-6 space-y-3"
			use:enhance={() => {
				sending = true
				return async ({ update }) => {
					await update({ reset: false })
					sending = false
				}
			}}
		>
			<fieldset class="space-y-2">
				<legend class="mb-2 font-medium">What should we do?</legend>
				{#each [['reattempt', 'Try again', 'On a day you choose, and a number the courier can call'], ['address', 'Change the address', 'Deliver to a corrected address'], ['cancel', 'Cancel', 'The parcel comes back to the shop']] as [value, label, hint] (value)}
					<label class="choice flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3" class:picked={choice === value}>
						<input type="radio" name="choice" {value} bind:group={choice} class="mt-1" required />
						<span>
							<span class="block font-medium">{label}</span>
							<span class="block text-sm text-muted-foreground">{hint}</span>
						</span>
					</label>
				{/each}
			</fieldset>

			{#if choice === 'address'}
				<div class="space-y-2" transition:slide={{ duration: dur }}>
					<label class="block text-sm">
						<span class="font-medium">House, street and area</span>
						<input name="address1" required maxlength="200" autocomplete="address-line1" class="field mt-1 w-full rounded-md border border-border px-3 py-2" />
					</label>
					<label class="block text-sm">
						<span class="font-medium">Landmark (optional)</span>
						<input name="address2" maxlength="200" autocomplete="address-line2" class="field mt-1 w-full rounded-md border border-border px-3 py-2" />
					</label>
				</div>
			{/if}
			{#if choice === 'reattempt' || choice === 'address'}
				<div class="grid gap-2 sm:grid-cols-2" transition:slide={{ duration: dur }}>
					<label class="block text-sm">
						<span class="font-medium">Deliver on (optional)</span>
						<input type="date" name="date" min={day(1)} max={day(7)} class="field mt-1 w-full rounded-md border border-border px-3 py-2" />
					</label>
					<label class="block text-sm">
						<span class="font-medium">Phone for the courier (optional)</span>
						<input type="tel" name="phone" inputmode="tel" autocomplete="tel" placeholder="98765 43210" class="field mt-1 w-full rounded-md border border-border px-3 py-2" />
					</label>
				</div>
			{/if}

			{#if form?.message}
				<p class="text-sm text-destructive" role="alert" in:fade={{ duration: dur }}>{form.message}</p>
			{/if}

			<button type="submit" class="send w-full rounded-md bg-primary px-4 py-2.5 font-medium text-primary-foreground disabled:opacity-60" disabled={!choice || sending}>
				{sending ? 'Sending…' : 'Send my answer'}
			</button>
		</form>
	{/if}
</div>

<style>
	.choice,
	.send,
	.field {
		transition:
			border-color 150ms ease,
			transform 150ms ease,
			opacity 150ms ease;
	}
	.choice:hover {
		border-color: currentColor;
	}
	.choice.picked {
		border-color: currentColor;
	}
	.choice:focus-within,
	.field:focus {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.send:not(:disabled):hover {
		opacity: 0.9;
	}
	.send:not(:disabled):active,
	.choice:active {
		transform: scale(0.98);
	}
	@media (prefers-reduced-motion: reduce) {
		.choice,
		.send,
		.field {
			transition: none;
		}
		.send:not(:disabled):active,
		.choice:active {
			transform: none;
		}
	}
</style>
