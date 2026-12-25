<script lang="ts">
	import { onMount, tick } from 'svelte'
	import { CircleCheck, LoaderCircle, LockKeyhole, X } from '@lucide/svelte'
	import { fade, fly } from '$lib/motion'
	import { chargeCard, loadDropin, openCardSession, type CardSession, type DropinInstance } from '$lib/checkout/braintree.svelte'

	// The card form for a Braintree order (GoCommerce ext/payments-braintree). The order is already
	// placed and waiting for its payment; Braintree's Drop-in takes the card on this page, and its
	// nonce is charged through the engine, which records the payment from Braintree's own answer.
	const {
		session,
		onpaid,
		onclose
	}: {
		session: CardSession
		/** The engine took the payment, or is still settling it: the success page says which. */
		onpaid: (orderNo: string) => void
		/** Closed without paying. The order stays unpaid; placing it again opens this once more. */
		onclose: () => void
	} = $props()

	type Phase = 'loading' | 'ready' | 'paying' | 'failed' | 'paid'
	let phase = $state<Phase>('loading')
	let message = $state('')
	// A declined card spends the engine's attempt, so the next try asks for a new one.
	let spent = false
	// The session it opened on; a retry after a decline replaces it. A new order mounts a new dialog.
	// svelte-ignore state_referenced_locally
	let current: CardSession = $state.raw(session)
	let container = $state<HTMLDivElement>()
	let heading = $state<HTMLHeadingElement>()
	let instance: DropinInstance | null = null

	const busy = $derived(phase === 'loading' || phase === 'paying' || phase === 'paid')

	async function mount(token: string) {
		phase = 'loading'
		try {
			const dropin = await loadDropin()
			await instance?.teardown().catch(() => undefined)
			instance = null
			if (!container) return
			container.replaceChildren()
			instance = await dropin.create({ authorization: token, container, card: { cardholderName: { required: false } } })
			phase = 'ready'
		} catch (err) {
			phase = 'failed'
			message = (err as Error)?.message || 'The card form did not load.'
			message += ' Check your connection and try again.'
		}
	}

	async function pay() {
		if (!instance || phase !== 'ready') return
		message = ''
		let nonce: string
		try {
			nonce = (await instance.requestPaymentMethod()).nonce
		} catch {
			// The Drop-in marks the fields it could not take; nothing was sent anywhere.
			message = 'Check the card details above.'
			return
		}
		phase = 'paying'
		try {
			const charged = await chargeCard(current, nonce)
			phase = 'paid'
			onpaid(charged.orderNo || current.orderNo)
		} catch (err) {
			spent = true
			phase = 'failed'
			message = (err as Error)?.message || 'The payment did not go through.'
		}
	}

	async function retry() {
		message = ''
		if (!spent) return mount(current.clientToken)
		phase = 'loading'
		try {
			current = await openCardSession(current.cartId)
			spent = false
			await mount(current.clientToken)
		} catch (err) {
			phase = 'failed'
			message = (err as Error)?.message || 'The card form did not open. Please try again.'
		}
	}

	function close() {
		if (phase === 'paying' || phase === 'paid') return
		onclose()
	}

	onMount(() => {
		tick().then(() => heading?.focus())
		mount(current.clientToken)
		return () => {
			instance?.teardown().catch(() => undefined)
		}
	})
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && close()} />

<div class="fixed inset-0 z-50 flex items-end justify-center bg-foreground/40 sm:items-center" transition:fade data-testid="braintree-pay">
	<button type="button" class="absolute inset-0 h-full w-full cursor-default" aria-label="Close card payment" tabindex="-1" onclick={close}></button>
	<div
		role="dialog"
		aria-modal="true"
		aria-labelledby="braintree-pay-title"
		aria-busy={busy}
		class="relative flex max-h-[92dvh] w-full flex-col overflow-y-auto rounded-t-xl bg-background p-4 shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:w-[28rem] sm:max-w-[calc(100vw-2rem)] sm:rounded-xl sm:p-6"
		transition:fly={{ y: 24 }}
	>
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<h2 id="braintree-pay-title" tabindex="-1" bind:this={heading} class="text-base font-bold text-foreground outline-none focus-visible:ring-0 focus-visible:ring-offset-0">Pay by card</h2>
				<p class="mt-0.5 text-xs text-muted-foreground">Order #{current.orderNo}</p>
			</div>
			<button
				type="button"
				onclick={close}
				disabled={phase === 'paying' || phase === 'paid'}
				aria-label="Close"
				class="press -m-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-[color,background-color,transform] duration-150 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40"
			>
				<X class="h-5 w-5" aria-hidden="true" />
			</button>
		</div>

		<div class="relative mt-4 min-h-[11rem]">
			{#if phase === 'loading'}
				<div class="absolute inset-0 flex flex-col gap-3" aria-hidden="true" out:fade>
					<div class="h-12 animate-pulse rounded-md bg-muted motion-reduce:animate-none"></div>
					<div class="flex gap-3">
						<div class="h-12 flex-1 animate-pulse rounded-md bg-muted motion-reduce:animate-none"></div>
						<div class="h-12 flex-1 animate-pulse rounded-md bg-muted motion-reduce:animate-none"></div>
					</div>
				</div>
			{/if}
			<div bind:this={container} class="transition-opacity duration-200 {phase === 'loading' ? 'opacity-0' : 'opacity-100'}"></div>
		</div>

		<div class="min-h-[1.25rem]" aria-live="polite">
			{#if phase === 'loading'}
				<p class="sr-only">Loading the card form</p>
			{:else if phase === 'paid'}
				<p class="inline-flex items-center gap-1.5 text-sm font-medium text-success" in:fade>
					<CircleCheck class="h-4 w-4" aria-hidden="true" /> Payment received. Taking you to your order.
				</p>
			{:else if message}
				<p class="text-sm font-medium {phase === 'failed' ? 'text-destructive' : 'text-foreground'}" role={phase === 'failed' ? 'alert' : undefined} in:fly={{ y: -4 }}>
					{message}
				</p>
			{/if}
		</div>

		{#if phase === 'failed'}
			<button
				type="button"
				onclick={retry}
				class="press mt-3 inline-flex h-12 w-full items-center justify-center rounded-radius border border-border bg-background px-4 text-sm font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
				in:fade
			>
				Try again
			</button>
		{:else}
			<button
				type="button"
				onclick={pay}
				disabled={phase !== 'ready'}
				class="press mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-radius bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[opacity,transform,background-color] duration-150 hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
			>
				{#if phase === 'paying' || phase === 'paid'}
					<LoaderCircle class="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
					{phase === 'paid' ? 'Paid' : 'Paying…'}
				{:else}
					<LockKeyhole class="h-4 w-4" aria-hidden="true" />
					Pay now
				{/if}
			</button>
		{/if}
		<p class="mt-3 text-center text-[11px] text-muted-foreground">Your card details go straight to Braintree, never to this shop.</p>
	</div>
</div>

<style>
	/* A press answers at once; under reduced motion it keeps its colour change and does not move. */
	.press:active:not(:disabled) {
		transform: scale(0.98);
	}
	@media (prefers-reduced-motion: reduce) {
		.press:active:not(:disabled) {
			transform: none;
		}
	}
</style>
