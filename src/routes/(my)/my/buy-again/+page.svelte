<script lang="ts">
	import { productHref } from '$lib/product/href'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import Button from '$lib/components/ui/button/button.svelte'
	import { getCartState } from '$lib/core/stores/index.js'
	import { formatPrice } from '$lib/utils/price'
	const cartState = getCartState()

	let data = $state<any[]>([])

	import { onMount } from 'svelte'
	import { Plus } from '@lucide/svelte'
	import { page } from '$app/state'
	import { cartService, orderService, productService } from '$lib/core/services/index.js'
	import { madeToDesign } from '$lib/product/designable'
	import { withBuyAgainPacks } from '$lib/product/packs.svelte'
	import { toast } from 'svelte-sonner'

	onMount(async () => {
		const [items, orders] = await Promise.all([
			orderService.buyAgain(),
			orderService.list({ limit: 20 }).catch(() => ({ data: [] }))
		])
		data = await withBuyAgainPacks(items, orders?.data ?? [], (slug) => productService.getOne(slug))
	})

	// A box goes back in as the box (GoCommerce D485). Core's cart store keys a line by product and
	// variant alone and would count it onto single units, so the pack is added through the connector,
	// as the product page does.
	async function addPack(item: any) {
		if (!cartState) return
		cartState.isUpdatingCart = true
		try {
			cartState.cart = await (cartService as unknown as { addToCart: (q: Record<string, unknown>) => Promise<any> }).addToCart({
				cartId: cartState.cart?.id || cartState.retrieveCartId?.() || null,
				productId: item.productId,
				variantId: item.variantId,
				qty: item.qty,
				packId: item.pack.id
			})
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Could not add this to your bag. Please try again.')
		} finally {
			cartState.isUpdatingCart = false
		}
	}
</script>

{#snippet price(item: any)}
	<div class="flex flex-wrap items-center gap-1">
		{#if item.packName}
			<span data-testid="again-pack">
				{item.packName} ·
				{#if item.pack}
					<span class="text-primary whitespace-nowrap font-bold">{formatPrice(item.pack.price, page?.data?.store?.currency?.code)}</span>
				{:else}
					no longer sold
				{/if}
			</span>
		{:else}
			Total :

			<span class="text-primary whitespace-nowrap font-bold">
				{formatPrice(item.price, page?.data?.store?.currency?.code)}
			</span>
		{/if}
	</div>
{/snippet}

{#snippet again(item: any)}
	{#if item.designId || madeToDesign({ id: item.productId, designable: item.designable })}
		<Button variant="outline" class="w-full" href={productHref(item.slug, `?variant_id=${item.variantId || ''}`)} aria-label="Design again: {item.title}">
			Design again
		</Button>
	{:else if item.packGone}
		<Button variant="outline" class="w-full" href={productHref(item.slug, `?variant_id=${item.variantId || ''}`)} aria-label="Choose again: {item.title}">
			Choose on its page
		</Button>
	{:else if cartState?.cart?.lineItems?.some((item1) => item1.productId === item.productId)}
		<div>Item already in cart</div>
	{:else if item.pack}
		<Button disabled={!!cartState?.isUpdatingCart} variant="outline" class="w-full" onclick={() => addPack(item)}>
			<Plus class="mr-2 max-h-4 max-w-4" />
			Add {item.packName} to cart
		</Button>
	{:else}
		<Button
			disabled={!!cartState?.isUpdatingCart}
			variant="outline"
			class="w-full"
			onclick={() => {
				cartState?.add({
					qty: item.qty,
					productId: item.productId,
					variantId: item.variantId
				})
			}}
		>
			<Plus class="mr-2 max-h-4 max-w-4" />
			Add to cart
		</Button>
	{/if}
{/snippet}

<svelte:head>
	<title>Buy again</title>
</svelte:head>
<section class="flex flex-col gap-10">
	<h3 class="capitalize">Orders</h3>
	<div class="grid grid-cols-1 divide-y lg:grid-cols-2 lg:divide-x lg:divide-y-0">
		<div class="col-span-2 flex flex-col divide-y">
			{#if data.length > 0}
				{#each data as item}
					<!-- Desktop View -->
					<div class="hidden gap-2 p-5 md:flex lg:gap-5">
						<a href={productHref(item.slug, `?variant_id=${item.variantId || ''}`)} aria-label="Click to view the product details" class="shrink-0">
							<LazyImg src={item.img} alt={item.title} width="56" class="h-auto w-14 object-contain object-top" data-vt-product-media={item.slug} />
						</a>

						<div class="ml-4 flex w-full flex-1 flex-col gap-0.5 pl-4 pr-4">
							<div class="flex justify-between gap-2 sm:gap-4">
								<a
									href={productHref(item.slug, `?variant_id=${item.variantId || ''}`)}
									aria-label="Click to view the product details"
									class="flex-1 hover:underline"
								>
									<p>
										{item.title}
									</p>
								</a>
							</div>

							{#if item.qty}
								<span>
									Qty :

									<span class="font-semibold">
										{item.qty}
									</span>
								</span>
							{/if}

							{@render price(item)}

							<div
								class="flex w-full items-center justify-center"
							>
								{@render again(item)}
							</div>
						</div>
					</div>

						<!-- Mobile View -->
						<div class="block gap-2 p-5 md:hidden lg:gap-5">
							<div class="flex items-center justify-between">
								<div>
									<a
										href={productHref(item.slug, `?variant_id=${item.variantId || ''}`)}
										aria-label="Click to view the product details"
										class="shrink-0"
									>
										<LazyImg src={item.img} alt={item.title} width="56" class="h-auto w-14 object-contain object-top" data-vt-product-media={item.slug} />
									</a>
								</div>
								<div class="mt-2 flex w-full flex-1 flex-col items-center justify-between gap-0.5 pt-1 xl:pl-4 xl:pr-4">
									<div class="flex justify-between gap-2 sm:gap-4">
										<a
											href={productHref(item.slug, `?variant_id=${item.variantId || ''}`)}
											aria-label="Click to view the product details"
											class="flex-1 hover:underline"
										>
											<p>
												{item.title}
											</p>
										</a>
									</div>

									{#if item.qty}
										<span>
											Qty :

											<span class="font-semibold">
												{item.qty}
											</span>
										</span>
									{/if}

									{@render price(item)}

									<div
										class="flex w-full items-center justify-center"
									>
										{@render again(item)}
									</div>
								</div>
							</div>
						</div>
				{/each}
			{:else}
				<p>No orders found</p>
			{/if}
		</div>
	</div>
</section>

<style>
	.track {
		border-radius: 25px;
		font-size: 11px;
	}
</style>
