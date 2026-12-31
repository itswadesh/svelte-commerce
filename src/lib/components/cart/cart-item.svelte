<script lang="ts">
	import { productHref } from '$lib/product/href'
	import LinePack from '$lib/components/cart/line-pack.svelte'
	import type { CartLineItem, CartProduct } from '$lib/core/types/index.js'
	import { getCartState, getUserState } from '$lib/core/stores/index.js'
	import { Minus, Plus, Trash2 } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fireGTagEvent } from '$lib/core/utils/index.js'
	import { formatPrice } from '$lib/utils/price'
	import { lineDesignCharge, linePicture } from '$lib/customizer/line'
	import { shipsFromLabel } from '$lib/utils/ships-from'
	import LineOrderFile from '$lib/components/order-files/line-order-file.svelte'
	import { page } from '$app/state'
	import LineSize from './line-size.svelte'
	import LineGiftWrap from './line-gift-wrap.svelte'
	import { toast } from 'svelte-sonner'
	import { MAX_QTY, lineFloor, lineMinLabel, parseQty } from '$lib/utils/qty'

	const cartState = getCartState()
	const userState = getUserState()

	let loading = $state(false)

	// The bag drawer hands over the cart's own line items, which carry only the ids, price and
	// quantity; the product fields arrive with the hydrated line, and the engine may add a vendor
	// and a variant title. Those are all optional here.
	type Line = CartLineItem &
		Partial<Omit<CartProduct, keyof CartLineItem>> & {
			vendor?: { businessName?: string }
			variantTitle?: string
		}
	type Props = {
		cartProduct: Line
		// Not read here: the line is removed through the store.
		removeItem?: (id: string) => void
	}

	let { cartProduct = $bindable(), removeItem }: Props = $props()

	let totalPrice = $derived((cartProduct?.price || 0) * (cartProduct?.qty || 0))
	const picture = $derived(linePicture(cartProduct))
	const designCharge = $derived(lineDesignCharge(cartProduct))
	const currencyCode = $derived(page?.data?.store?.currency?.code)
	// A product sold in a minimum (D436) steps down only as far as the rest of the bag allows, and a
	// variant with its own minimum (D592) no further than that.
	const minLabel = $derived(lineMinLabel(cartProduct))
	const floor = $derived(lineFloor(cartProduct, cartState?.cart?.lineItems ?? []))

	// The store flips `updatingItem[lineId]` around every mutation, so a change started from the
	// cart page while the drawer is open is reflected here too, not only the one this row started.
	const isBusy = $derived(loading || !!cartState?.updatingItem?.[cartProduct?.id as string])

	function analyticsProduct() {
		const categoryNames = cartProduct?.product?.categories?.flatMap?.((c: { category?: { name?: string } }) => c.category?.name) || []
		return { ...(cartProduct || {}), categoryNames }
	}

	function closeDrawer() {
		if (cartState) cartState.isOpen = false
	}

	async function setQty(next: number) {
		loading = true
		try {
			await cartState?.update({
				qty: next,
				lineId: cartProduct.id,
				productId: cartProduct.productId,
				variantId: cartProduct.variantId
			})
		} finally {
			loading = false
		}
	}

	async function decrease(e: Event) {
		e.stopPropagation()
		fireGTagEvent('remove_from_cart', { items: [analyticsProduct()], price: cartProduct.price })
		await setQty(cartProduct.qty - 1)
	}

	async function increase(e: Event) {
		e.stopPropagation()
		const me = userState?.user
		const lineId = cartProduct.id
		const next = cartProduct.qty + 1
		// What was added is one more unit, not the line: GA4 and the ad tags (ad-tags.ts) add these up.
		const payload = {
			items: [{ ...analyticsProduct(), qty: 1 }],
			total: cartProduct?.price,
			qty: 1,
			vendorBusinessName: cartProduct?.vendor?.businessName,
			// Only the pseudonymous id: name and email are PII and must not reach GA4.
			user: { id: me?._id || me?.id }
		}
		await setQty(next)
		// The store catches a failed update itself and resolves anyway, so the event waits until the
		// returned cart carries the new quantity for this line.
		const line = cartState?.cart?.lineItems?.find((item: any) => item?.id === lineId)
		if (line?.qty === next) fireGTagEvent('add_to_cart', payload)
	}

	// A typed quantity, set when the box loses focus or Enter is pressed. The box goes back to the
	// bag's figure first, so a refused change (stock, an offer's limit) never shows a number the bag
	// does not have; the bag moving redraws it.
	async function typed(el: HTMLInputElement) {
		const next = parseQty(el.value)
		const before = cartProduct.qty
		el.value = String(before)
		if (next === null) {
			toast.error(`Enter a whole number from 1 to ${MAX_QTY}`)
			return
		}
		if (next === before) return
		if (next < floor) {
			toast.error(minLabel || `Minimum order: ${floor}`)
			return
		}
		const lineId = cartProduct.id
		const item = { ...analyticsProduct(), qty: Math.abs(next - before) }
		if (next < before) fireGTagEvent('remove_from_cart', { items: [item], price: cartProduct.price })
		await setQty(next)
		const line = cartState?.cart?.lineItems?.find((l: any) => l?.id === lineId)
		if (next > before && line?.qty === next)
			fireGTagEvent('add_to_cart', {
				items: [item],
				total: (cartProduct?.price || 0) * item.qty,
				qty: item.qty,
				vendorBusinessName: cartProduct?.vendor?.businessName,
				user: { id: userState?.user?._id || userState?.user?.id }
			})
	}

	async function remove(e: Event) {
		e?.preventDefault()
		e?.stopPropagation()
		fireGTagEvent('remove_from_cart', { items: [analyticsProduct()], price: cartProduct.price })
		await setQty(0)
	}
</script>

<div class="flex gap-3 py-4">
	<!-- Reserved box: a missing image is demo data, but a row that collapses to nothing because of
	     one is a layout defect, so the thumbnail keeps its dimensions either way. -->
	<!-- The store's picture shape, as on the cards, and the photo fills it (.cart-thumb in app.css). -->
	<a
		href={productHref(cartProduct?.slug)}
		data-vt-product-media={cartProduct?.slug}
		class="cart-thumb block w-[4.5rem] shrink-0 overflow-hidden rounded-md bg-muted"
		style="aspect-ratio: var(--product-image-ratio, 3 / 4)"
		onclick={closeDrawer}
	>
		<LazyImg src={picture.src} alt={picture.alt} class="h-full w-full object-cover object-top" />
	</a>

	<div class="flex min-w-0 flex-1 flex-col gap-2">
		<div class="flex items-start justify-between gap-2">
			<div class="min-w-0 flex-1">
				<a href={productHref(cartProduct?.slug)} onclick={closeDrawer} class="block">
					<h4 class="line-clamp-2 text-sm font-medium text-foreground">{cartProduct?.title}</h4>
				</a>
				{#if cartProduct?.variantTitle}
					<p class="mt-0.5 truncate text-xs text-muted-foreground">{cartProduct.variantTitle}</p>
				{/if}
				<LinePack line={cartProduct} class="mt-0.5" />
				{#if picture.designed}
					<p class="mt-0.5 text-xs font-medium text-foreground" data-testid="line-design">
						Your design{#if designCharge}<span class="ml-1 font-normal text-muted-foreground">· includes {formatPrice(designCharge, currencyCode)} personalisation</span>{/if}
					</p>
				{/if}
				{#if shipsFromLabel(cartProduct)}
					<p class="mt-0.5 text-xs font-medium text-foreground">{shipsFromLabel(cartProduct)}</p>
				{/if}
				{#if minLabel}
					<p class="mt-0.5 text-xs text-muted-foreground" data-testid="line-min-qty">{minLabel}</p>
				{/if}
			</div>

			<p class="shrink-0 text-sm font-semibold text-foreground">
				{formatPrice(totalPrice, currencyCode)}
			</p>
		</div>

		{#if cartProduct.qty > 1}
			<!-- `text-muted` painted this in the surface colour at 2.27:1 on the panel; the unit price
			     is the one figure a shopper holding two of something needs to be able to read. -->
			<p class="text-xs text-muted-foreground">
				{formatPrice(cartProduct.price, currencyCode)} each
			</p>
		{/if}

		<!-- The stepper is the size chip's twin (owner, 21 Dec 2026: "Size drop down and cart buttons
		     doesn't match"): one 28px box, small corners, the same border and 12px figures. Each
		     button's hit-44 area keeps the tap target 44px tall, as the chip's invisible select does.
		     The remove button is pushed to the far end of the row, clear of both. -->
		<div class="mt-auto flex items-center justify-between gap-3 pt-1">
			<div class="flex flex-wrap items-center gap-2">
				<div class="flex h-7 items-center rounded-sm border border-border bg-background" data-testid="line-stepper">
					<Button
						variant="ghost"
						size="icon"
						data-testid="decrease-quantity"
						onclick={decrease}
						class="hit-44 h-full w-9 rounded-r-none border-0 max-md:h-full max-md:w-9"
						aria-label="Decrease quantity of {cartProduct?.title}"
						disabled={isBusy || cartProduct.qty <= floor}
					>
						<Minus class="size-3.5" />
					</Button>

					<!-- Typed as well as stepped: a shopper buying 15 or 50 should not tap + that often.
					     inputmode opens the phone's number pad; text, not type=number, so a wheel or an arrow
					     key cannot change the bag by accident. -->
					<span class="relative flex h-full items-center justify-center">
						<input
							data-testid="item-quantity"
							type="text"
							inputmode="numeric"
							pattern="[0-9]*"
							maxlength="3"
							autocomplete="off"
							enterkeyhint="done"
							value={cartProduct.qty}
							disabled={isBusy}
							aria-label="Quantity of {cartProduct?.title}"
							onclick={(e) => e.stopPropagation()}
							onfocus={(e) => e.currentTarget.select()}
							onkeydown={(e) => {
								if (e.key === 'Enter') e.currentTarget.blur()
							}}
							onchange={(e) => typed(e.currentTarget)}
							class="h-full w-9 rounded-none bg-transparent text-center text-xs font-semibold tabular-nums text-foreground transition-[background-color,opacity] duration-150 focus:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-0 md:w-11"
						/>
						{#if isBusy}
							<span class="absolute inset-0 flex items-center justify-center" aria-live="polite">
								<Spinner size={4} label="Updating quantity" />
							</span>
						{/if}
					</span>

					<Button
						variant="ghost"
						size="icon"
						data-testid="increase-quantity"
						class="hit-44 h-full w-9 rounded-l-none border-0 max-md:h-full max-md:w-9"
						aria-label="Increase quantity of {cartProduct?.title}"
						disabled={isBusy}
						onclick={increase}
					>
						<Plus class="size-3.5" />
					</Button>
				</div>
				<LineSize line={cartProduct} />
			</div>

			<!-- 44px square at every width: a full row squeezed this box to 19px wide on a phone, so it
			     no longer shrinks. Its hit area keeps 8px clear of the size select, since touching
			     targets turn a mis-tap into a removed line: the left margin gives back only 4px of the
			     gap, the right one overhangs the panel's padding, and the quantity box is narrower on a
			     phone. A line that still does not fit (a long size name) wraps the select under the
			     stepper. From md the 36px box's old footprint is kept. -->
			<Button
				variant="ghost"
				size="icon"
				data-testid="remove-item"
				class="-ml-1 -mr-2 shrink-0 text-muted-foreground hover:border-transparent hover:bg-destructive/10 hover:text-destructive md:-my-1 md:-mr-1 md:min-h-11 md:min-w-11"
				aria-label="Remove {cartProduct?.title} from bag"
				disabled={isBusy}
				onclick={remove}
			>
				<Trash2 class="size-4" />
			</Button>
		</div>
		<LineGiftWrap line={cartProduct} />
		<LineOrderFile line={cartProduct} />
	</div>
</div>
