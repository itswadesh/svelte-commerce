<script lang="ts">
	// Gift wrapping by item (GoCommerce D433), under a bag line while the store wraps single items.
	// The bag keeps how many of the line to wrap, so the choice survives a reload and the step to
	// checkout; the engine charges its own price for each, and the price here is only the label.
	import { page } from '$app/state'
	import { getCartState } from '$lib/core/stores/index.js'
	import { cartService } from '$lib/core/services/index.js'
	import { toast } from '@misiki/kitcommerce-core'
	import { Gift } from '@lucide/svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { formatPrice } from '$lib/utils/price'

	let { line }: { line: { id: string; qty: number; giftWrapQty?: number; title?: string } } = $props()

	const cartState = getCartState()
	const offer = $derived(page.data?.store?.plugins?.giftWrap)
	const wrapped = $derived(Math.min(Number(line?.giftWrapQty) || 0, Number(line?.qty) || 0))
	const price = $derived(Number(offer?.price) || 0)
	let saving = $state(false)

	async function save(qty: number) {
		if (saving || !cartState?.cart?.id) return
		saving = true
		try {
			cartState.cart = await (cartService as any).setLineGiftWrap({ cartId: cartState.cart.id, lineId: line.id, qty })
		} catch (err) {
			toast.error(err instanceof Error ? err.message : 'Could not save your choice. Please try again.')
		} finally {
			saving = false
		}
	}
</script>

{#if offer?.active && offer?.byItem}
	<div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs" data-testid="line-gift-wrap">
		<label class="motion-press flex min-h-11 cursor-pointer items-center gap-2 sm:min-h-0">
			<!-- Every state change saves at once and re-asks the quote; a failed save leaves the bag's
			     own answer showing, since the box reads it rather than holding its own. -->
			<input
				type="checkbox"
				class="size-4 shrink-0 accent-[hsl(var(--primary))]"
				checked={wrapped > 0}
				disabled={saving}
				onchange={(e) => {
					const on = e.currentTarget.checked
					e.currentTarget.checked = wrapped > 0
					save(on ? line.qty : 0)
				}}
				aria-label={`Gift wrap ${line.title ?? 'this item'}`}
			/>
			<Gift class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			<span class="font-medium text-foreground">Gift wrap this item</span>
			<span class="text-muted-foreground">
				{price > 0 ? `${formatPrice(price, page.data?.store?.currency?.code)} each` : 'Free'}
			</span>
		</label>
		{#if wrapped > 0 && line.qty > 1}
			<label class="flex items-center gap-1.5 text-muted-foreground">
				Wrap
				<select
					class="h-8 rounded-md border border-border bg-background px-2 text-foreground transition-colors duration-fast focus:outline-none focus:ring-2 focus:ring-ring"
					value={String(wrapped)}
					disabled={saving}
					onchange={(e) => save(Number(e.currentTarget.value))}
					aria-label={`How many of ${line.title ?? 'this item'} to gift wrap`}
				>
					{#each Array.from({ length: line.qty }, (_, i) => i + 1) as n (n)}
						<option value={String(n)}>{n === line.qty ? `all ${n}` : n}</option>
					{/each}
				</select>
				of {line.qty}
			</label>
		{/if}
		{#if saving}<Spinner label="Saving your choice" />{/if}
	</div>
{/if}
