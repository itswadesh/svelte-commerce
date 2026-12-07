<script lang="ts">
	// Gift wrapping (GoCommerce D429), shown only while the store offers it. The tick is kept with
	// the bag, which re-asks the quote, so the price summary shows the charge the engine will add:
	// the price here is only the label, never what is charged.
	import { page } from '$app/state'
	import { getCartState } from '$lib/core/stores/index.js'
	import { cartService } from '$lib/core/services/index.js'
	import { toast } from '@misiki/kitcommerce-core'
	import { Gift } from '@lucide/svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { formatPrice } from '$lib/utils/price'

	const cartState = getCartState()
	const offer = $derived(page.data?.store?.plugins?.giftWrap)
	const checked = $derived(!!(cartState?.cart as any)?.giftWrap)
	const price = $derived(Number(offer?.price) || 0)
	let saving = $state(false)

	async function toggle(e: Event & { currentTarget: HTMLInputElement }) {
		const box = e.currentTarget
		const next = box.checked
		if (saving || !cartState?.cart?.id) return
		saving = true
		try {
			cartState.cart = await (cartService as any).updateCart2({ cartId: cartState.cart.id, giftWrap: next })
		} catch (err) {
			// Back to the bag's answer, so a failed save does not leave a false tick.
			box.checked = !next
			toast.error(err instanceof Error ? err.message : 'Could not save your choice. Please try again.')
		} finally {
			saving = false
		}
	}
</script>

<!-- Only where the store wraps whole orders (D433): a store that wraps by item asks under each bag
     line instead. A connector from before D433 sends no byOrder, which is a whole-order store. -->
{#if offer?.active && offer?.byOrder !== false}
	<label
		class="motion-press flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border bg-background p-3 transition-colors duration-fast ease-standard focus-within:ring-2 focus-within:ring-ring hover:border-primary sm:p-4 {checked
			? 'border-primary bg-primary/5'
			: 'border-border'}"
	>
		<input
			type="checkbox"
			class="mt-0.5 size-4 shrink-0 accent-[hsl(var(--primary))]"
			{checked}
			disabled={saving}
			onchange={toggle}
			data-testid="gift-wrap"
		/>
		<Gift class="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
		<span class="min-w-0 flex-1 text-sm">
			<span class="block font-semibold text-foreground">Would you like this order to be gift-wrapped?</span>
			<span class="block text-xs text-muted-foreground">
				{price > 0 ? `${formatPrice(price, page.data?.store?.currency?.code)} added to your total` : 'Free'}
			</span>
		</span>
		{#if saving}<Spinner label="Saving your choice" />{/if}
	</label>
{/if}
