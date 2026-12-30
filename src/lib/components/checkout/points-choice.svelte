<script lang="ts">
	// Reward points at checkout (GoCommerce D454), for a signed-in shopper who has some to spend.
	// The tick asks to spend the whole balance and is kept with the bag, which re-asks the quote.
	// The engine decides how many it takes (no more than the balance or the store's share of the
	// order) and what they pay, so the price summary shows its figures, never a sum made here. A
	// store's minimum it cannot meet is refused up front, with the engine's own sentence.
	import { onMount, tick } from 'svelte'
	import { page } from '$app/state'
	import { getCartState, getUserState } from '$lib/core/stores/index.js'
	import { cartService, checkoutService, userService } from '$lib/core/services/index.js'
	import { Coins } from '@lucide/svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { formatPrice, type QuotedPoints } from '$lib/utils/price'
	import { pointsCount, pointsReader, pointsSpendable, type PointsAccount } from '$lib/utils/reward-points'
	import { fade, slide } from '$lib/motion'

	let { quoted = null }: { quoted?: QuotedPoints | null } = $props()

	const cartState = getCartState()
	const userState = getUserState()
	let acct = $state<PointsAccount | null>(null)
	let saving = $state(false)
	let refused = $state('')
	// The shopper's chosen points came off because the balance could not be read.
	let lost = $state(false)
	let retrying = $state(false)
	let tries = $state(0)
	let box = $state<HTMLInputElement>()
	const checked = $derived(Number((cartState?.cart as any)?.points) > 0)
	const currency = $derived(acct?.currency || page.data?.store?.currency?.code)

	// False when the balance could not be read, which is no offer; checkout goes on without it.
	async function read() {
		try {
			acct = (await pointsReader(userService)?.({ limit: 1 })) ?? null
			return true
		} catch {
			return false
		}
	}

	onMount(async () => {
		const unread = !!userState?.user && !!page.data?.store?.plugins?.rewardPoints?.active && !(await read())
		if (!pointsSpendable(acct)) lost = (await dropUnspendable()) && unread
	})

	// Only reads: what comes back is offered unticked, for the shopper to choose again.
	async function retry() {
		if (retrying) return
		retrying = true
		if (await read()) {
			lost = false
			await tick()
			box?.focus()
		}
		tries++
		retrying = false
	}

	// Points ticked on an earlier visit that cannot be spent now (the balance went elsewhere or ran
	// out, the store switched them off, the shopper signed out) make the engine refuse every quote,
	// and with no tick drawn the shopper could not take them off. On a fresh page the bag loads
	// after this mounts, so wait for it before looking.
	async function dropUnspendable() {
		try {
			await cartState?.hasLoaded
			const cartId = cartState?.cart?.id
			if (cartState && cartId && Number((cartState.cart as any)?.points) > 0) {
				cartState.cart = await save(cartId, 0)
				return true
			}
		} catch {
			// The quote's refusal stays on screen with its reason, as before.
		}
		return false
	}

	// The engine's refusal reads as a sentence: "At least 100 points must be spent at once; …".
	const sentence = (err: unknown, fallback: string) => {
		const m = err instanceof Error ? err.message.trim() : ''
		return m ? m.charAt(0).toUpperCase() + m.slice(1) + (/[.!?]$/.test(m) ? '' : '.') : fallback
	}

	const save = (cartId: string, points: number) => (cartService as any).updateCart2({ cartId, points })

	async function toggle(e: Event & { currentTarget: HTMLInputElement }) {
		const box = e.currentTarget
		const next = box.checked
		const cartId = cartState?.cart?.id
		if (saving || !cartState || !cartId || !acct) return
		saving = true
		refused = ''
		try {
			let cart = await save(cartId, next ? acct.balance : 0)
			if (next) {
				// The quote is checkout's own judgement: below the store's minimum it refuses the
				// whole order, so ask once here and take the points back off rather than leave the
				// shopper looking at an error where their total was.
				try {
					await (checkoutService as any).getQuote?.({ cartId })
				} catch (err) {
					cart = await save(cartId, 0)
					box.checked = false
					refused = sentence(err, 'Your points cannot be used on this order.')
				}
			}
			cartState.cart = cart
		} catch (err) {
			// Back to the bag's answer, so a failed save does not leave a false tick.
			box.checked = !next
			refused = sentence(err, 'Could not save your choice. Please try again.')
		} finally {
			saving = false
		}
	}
</script>

{#if pointsSpendable(acct)}
	<div class="space-y-2" in:fade data-testid="points-choice">
		<label
			class="motion-press flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors duration-fast ease-standard focus-within:ring-2 focus-within:ring-ring hover:border-primary sm:p-4 {checked
				? 'border-primary bg-primary/5'
				: 'border-border'}"
		>
			<input
				type="checkbox"
				bind:this={box}
				class="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]"
				{checked}
				disabled={saving}
				onchange={toggle}
				data-testid="use-points"
			/>
			<Coins class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
			<span class="min-w-0 flex-1 text-sm">
				<span class="block font-semibold text-foreground">
					Use my reward points ({pointsCount(acct.balance)}{#if acct.value}, worth {formatPrice(acct.value, currency)}{/if})
				</span>
				{#if checked && quoted?.used}
					<span class="block text-xs font-medium text-success" transition:slide data-testid="points-quoted">
						{pointsCount(quoted.used)} take {formatPrice(quoted.amount, currency)} off this order.
					</span>
				{:else}
					<span class="block text-xs text-muted-foreground">The store sets how much of an order points can pay.</span>
				{/if}
			</span>
			{#if saving}<Spinner label="Saving your choice" />{/if}
		</label>
		{#if refused}
			<p class="text-sm text-destructive" role="alert" transition:slide data-testid="points-refused">{refused}</p>
		{/if}
	</div>
{:else if lost && !quoted?.used}
	<!-- Held back while the quote on screen still has the points in it, so "without them" is true. -->
	<div class="rounded-lg border border-border bg-background p-3 text-sm sm:p-4" transition:slide data-testid="points-lost">
		{#key tries}
			<p class="text-foreground" role="alert" in:fade>
				Your reward points could not be used this time. They are still yours, and the total shown is without them.
			</p>
		{/key}
		<button
			type="button"
			class="motion-press mt-1 flex min-h-11 items-center gap-2 rounded-md font-semibold text-primary underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
			disabled={retrying}
			onclick={retry}
		>
			Try again
			{#if retrying}<Spinner label="Reading your points" />{/if}
		</button>
	</div>
{/if}
