<script lang="ts">
	// Order again (GoCommerce D484): a past order's items back in the bag at today's prices. The
	// engine adds what it can; when everything went in the shopper goes straight to the bag, and
	// otherwise this lists what did not, in plain words, before they go. Drawn only while the store
	// has "Order again and quick order" on and the connector can do it (0.84.0 and later).
	import { goto } from '$app/navigation'
	import { page } from '$app/state'
	import { getCartState } from '$lib/core/stores/index.js'
	import { cartService } from '$lib/core/services/index.js'
	import { Button } from '$lib/components/ui/button'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { slide } from '$lib/motion'
	import { RotateCcw, ShoppingBag } from '@lucide/svelte'
	import { problemText, type LineProblem } from '$lib/order/quick-order'

	let { order, class: klass = '' }: { order: { orderNo?: string; orderNumber?: string; number?: string; lineItems?: unknown[] }; class?: string } =
		$props()

	const cartState = getCartState()
	const reorder = (cartService as any)?.reorder as ((a: { orderNumber: string }) => Promise<{ cart: any; rejected: LineProblem[] }>) | undefined
	const on = $derived(!!page.data?.store?.plugins?.quickOrder?.active && typeof reorder === 'function')
	const number = $derived(String(order?.orderNo ?? order?.orderNumber ?? order?.number ?? ''))

	let busy = $state(false)
	let error = $state('')
	let problems = $state<LineProblem[]>([])
	let added = $state(false)

	async function again() {
		if (busy || !number) return
		busy = true
		error = ''
		problems = []
		try {
			const res = await reorder!.call(cartService, { orderNumber: number })
			if (cartState) cartState.cart = res.cart
			// Each of the order's lines is added or reported, so fewer reports than lines means some went in.
			const lines = order?.lineItems?.length
			added = lines ? (res.rejected?.length ?? 0) < lines : (res.cart?.lineItems?.length ?? 0) > 0
			if (!res.rejected?.length) {
				await goto('/checkout/cart')
				return
			}
			problems = res.rejected
		} catch (e) {
			error = (e as { message?: string })?.message || 'We could not add this order to your bag. Please try again.'
		} finally {
			busy = false
		}
	}
</script>

{#if on && number}
	<div class={klass}>
		<Button variant="outline" class="h-11 w-full gap-2 sm:w-auto" disabled={busy} aria-busy={busy} onclick={again}>
			{#if busy}<Spinner />{:else}<RotateCcw class="h-4 w-4" />{/if}
			Order again
		</Button>
		<div aria-live="polite">
			{#if error}
				<p class="motion-rise order-again-shake mt-3 text-sm text-destructive" role="alert">{error}</p>
			{/if}
			{#if problems.length}
				<div transition:slide class="mt-3 rounded-md border border-border bg-muted/30 p-4 text-sm">
					<p class="font-medium text-foreground">
						{added ? 'The rest is in your bag. These could not be added:' : 'None of these could be added:'}
					</p>
					<ul class="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
						{#each problems as p, i (i)}
							<li>{problemText(p)}</li>
						{/each}
					</ul>
					{#if added}
						<Button href="/checkout/cart" class="mt-4 h-11 w-full gap-2 sm:w-auto">
							<ShoppingBag class="h-4 w-4" />
							Go to your bag
						</Button>
					{/if}
				</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	@media (prefers-reduced-motion: no-preference) {
		.order-again-shake {
			animation:
				order-again-shake 240ms var(--motion-ease, ease),
				motion-rise var(--motion-fast, 150ms) var(--motion-ease, ease) both;
		}
	}
	@keyframes order-again-shake {
		0%,
		100% {
			transform: translateX(0);
		}
		25% {
			transform: translateX(-4px);
		}
		75% {
			transform: translateX(4px);
		}
	}
</style>
