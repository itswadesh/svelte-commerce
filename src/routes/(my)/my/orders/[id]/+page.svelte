<script lang="ts">
	import { productHref } from '$lib/product/href'
	import LinePack from '$lib/components/cart/line-pack.svelte'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import { linePicture } from '$lib/customizer/line'
	import LineDesign from '$lib/customizer/line-design.svelte'
	import { shipsFromLabel } from '$lib/utils/ships-from'
	import { giftWrapLabel } from '$lib/utils/gift-wrap'
	import Button from '$lib/components/ui/button/button.svelte'
	import OrderListSkeleton from '../_OrderListSkeleton.svelte'
	import BackButton from '$lib/components/common/back-button.svelte'
	import StatusCell from '$lib/components/common/status-cell.svelte'
	import {
		FileText,
		Truck,
		Calendar,
		CreditCard,
		Home,
		Building,
		ShoppingBag,
		Tag,
		Currency,
		ChevronRight,
		Package,
		MapPin,
		CreditCardIcon,
		ReceiptText
	} from '@lucide/svelte'
	import { page } from '$app/state'
	import { date } from '$lib/core/utils'
	import { addedTax, formatPrice } from '$lib/utils/price'
	import { MyOrdersIdRenderer } from '$lib/core/composables/index.js'
	import BoughtGiftCards from '$lib/components/order/bought-gift-cards.svelte'
	import NextOrderCoupon from '$lib/components/order/next-order-coupon.svelte'
	import OrderDownloads from '$lib/components/order/order-downloads.svelte'
	import OrderFiles from '$lib/components/order-files/order-files.svelte'
	import UpiPay from '$lib/components/order/upi-pay.svelte'
	import PartialCodSplit from '$lib/components/order/partial-cod-split.svelte'
	import ReplacementRequest from '$lib/components/order/replacement-request.svelte'
	import OrderMessages from '$lib/components/order/order-messages.svelte'
	import RateSellers from '$lib/components/order/rate-sellers.svelte'
	import OrderCancel from '$lib/components/order/order-cancel.svelte'
	import OrderAgain from '$lib/components/order/order-again.svelte'
	import DeliveryProof from '$lib/components/order/delivery-proof.svelte'
	import OrderSteps from '$lib/components/order/order-steps.svelte'

	let { class: klass = '', data, ...rest } = $props()
	let fresh = $state<any>(null)

	// Every failure path in the connector resolves to a truthy empty object, so a stale bookmark, a
	// mistyped id or an API outage rendered a fully-formed order page: a heading with no number, an
	// address block containing only a comma, "Order Items (0)" and "$undefined" totals. The order
	// number is what says a real order came back; without it the empty state belongs on screen.
	const orderNumberOf = (order: any) => order?.orderNo ?? order?.orderNumber ?? order?.number ?? ''
	const isRealOrder = (order: any) => !!orderNumberOf(order)
	// Part-paid cash on delivery (GoCommerce D297): pending until the cash is in, but the advance arriving is the success.
	const advanceIn = (order: any) => !!order?.partialCod?.advancePaid

	// `formatPrice(undefined, …)` renders the string "$undefined". A money row the backend did not
	// supply is shown as an em dash instead, the way an unknown value should read.
	const currencyCode = $derived(page?.data?.store?.currency?.code ?? '')
	const money = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? formatPrice(value, currencyCode) : null)
</script>

<svelte:head>
	<title>Order Details | Svelte Commerce</title>
</svelte:head>

<MyOrdersIdRenderer>
	{#snippet content({ loading, order: loaded })}
		<!-- The renderer reads the order once, on mount; a cancel hands back a fresh copy, so the status
		     badge and line follow it without a reload. -->
		{@const order = fresh && orderNumberOf(fresh) === orderNumberOf(loaded) ? fresh : loaded}
		<div class="mx-auto max-w-6xl {klass}">
			{#if loading}
				<OrderListSkeleton />
			{:else if order && isRealOrder(order)}
				<section class="space-y-5 lg:pt-8">
					<!-- Back Navigation -->
					<div class="flex items-center gap-4">
						<BackButton to="/my/orders" title="Order history" />
					</div>

					<!-- Header Section -->
					<div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
						<div>
							<h1 class="page-heading">Order #{orderNumberOf(order)}</h1>
							<p class="mt-2 text-sm text-muted-foreground">
								Placed on <span class="font-medium text-foreground">{date(order?.createdAt)}</span>
							</p>
						</div>
						<div class="flex items-center gap-3">
							{#if order?.invoiceLink}
								<Button variant="outline" href={order?.invoiceLink} target="_blank" class="h-11 gap-2">
									<FileText class="h-4 w-4" />
									Download invoice
								</Button>
							{/if}
						</div>
					</div>

					<div class="grid grid-cols-1 gap-8 lg:grid-cols-3">
						<!-- Main Content (Items) -->
						<div class="space-y-6 lg:col-span-2">
							<!-- Order Status Banner -->
							<div class="rounded-md border border-muted/20 bg-muted/5 p-6">
								<div class="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
									<div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border bg-background ring-1 ring-muted/20">
										<Package class="h-6 w-6 text-primary" />
									</div>
									<div class="flex-1">
										<div class="flex items-center gap-4">
											<h3 class="text-base font-bold text-foreground">Order status</h3>
											<StatusCell value={order?.status || 'processing'} />
										</div>
										<p class="mt-2 text-sm text-muted-foreground">
											Your order is currently {order?.status || 'being processed'}.
										</p>
										<!-- No connector supplies a shipping rate, so the seven-day fallback that used to sit
										     here put a delivery promise the merchant never made on every order. The row shows
										     only when the backend actually estimates a date. -->
										{#if order?.shippingRate?.estimatedMaxDays}
											<div class="mt-4 flex w-fit items-center gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm text-success ring-1 ring-success/20">
												<Truck class="h-4 w-4" />
												<span class="font-medium">Estimated Arrival:</span>
												<span class="font-bold tracking-tight">
													{date(order.createdAt + order.shippingRate.estimatedMaxDays * 86400000)}
												</span>
											</div>
										{/if}
									</div>
								</div>
								<!-- Where the order is, step by step (GoCommerce D577); nothing from a backend without steps. -->
								<OrderSteps {order} class="mt-6 border-t border-border pt-6" />
								<!-- Cancel before it ships (GoCommerce D366); renders nothing where the store does not take it. -->
								<OrderCancel order={order as any} account class="mt-6 border-t border-border pt-6" onchange={(o) => (fresh = o)} />
								<!-- Order again (GoCommerce D484); nothing while the store has it off. -->
								<OrderAgain order={order as any} class="mt-6 border-t border-border pt-6" />
							</div>

							<!-- Items List -->
							<div class="overflow-hidden rounded-xl border border-muted/20 bg-background">
								<div class="px-3 py-4 sm:px-6">
									<h3 class="font-medium text-foreground">Order Items ({order?.lineItems?.length || 0})</h3>
								</div>
								<div class="divide-y divide-border">
									{#each order?.lineItems || [] as item}
										{@const picture = linePicture(item)}
										<div class="p-3 transition-colors hover:bg-muted/30 sm:p-6">
											<div class="flex gap-6">
												<a href={productHref(item.slug)} class="relative shrink-0 overflow-hidden">
													<LazyImg src={picture.src} alt={picture.alt} class="aspect-[3/4] w-24 object-contain sm:w-24" data-vt-product-media={item.slug} />
												</a>

												<div class="flex flex-1 flex-col">
													<div class="flex flex-col justify-between gap-1 sm:flex-row sm:items-start sm:gap-4">
														<div class="flex-1">
															<a href={productHref(item.slug)} class="group">
																<h4 class="text-base font-semibold text-foreground transition-colors">
																	{item.title}
																</h4>
															</a>
															<LineDesign line={item} currencyCode={page?.data?.store?.currency?.code} />
															<LinePack line={item} class="mt-1" />
															<div class="mt-2 flex flex-wrap gap-4 text-xs font-bold text-muted-foreground">
																<span class="flex items-center gap-1.5">
																	<Tag class="h-3.5 w-3.5" />
																	Qty: {item.qty}
																</span>
																{#if item.size}
																	<span class="h-1 w-1 self-center rounded-full bg-muted"></span>
																	<span>Size: {item.size}</span>
																{/if}
																{#if item.variantTitle}
																	<span class="h-1 w-1 self-center rounded-full bg-muted"></span>
																	<span>{item.variantTitle}</span>
																{/if}
																<!-- The day the shopper was told at checkout (D356), kept on the line. -->
																{#if shipsFromLabel(item)}
																	<span class="h-1 w-1 self-center rounded-full bg-muted"></span>
																	<span class="flex items-center gap-1.5 text-foreground">
																		<Calendar class="h-3.5 w-3.5" aria-hidden="true" />
																		{shipsFromLabel(item)}
																	</span>
																{/if}
																<!-- Wrapped by item (D433). -->
																{#if giftWrapLabel(item)}
																	<span class="h-1 w-1 self-center rounded-full bg-muted"></span>
																	<span class="text-foreground">{giftWrapLabel(item)}</span>
																{/if}
															</div>
														</div>
														<div class="mt-2 sm:mt-0 sm:text-right">
															<p class="text-base font-semibold text-foreground">
																{formatPrice(item.price * item.qty, page?.data?.store?.currency?.code)}
															</p>
															{#if item?.mrp > item?.price}
																<p class="mt-1 text-sm text-muted-foreground line-through">
																	{formatPrice(item.mrp * item.qty, page?.data?.store?.currency?.code)}
																</p>
															{/if}
														</div>
													</div>

													<div class="mt-auto flex items-center justify-between pt-4">
														<div class="flex flex-wrap gap-2">
															{#if item?.status === 'delivered'}
																<Button variant="ghost" size="sm" href={productHref(item?.slug, '#review')} class="h-8 gap-2 text-xs font-bold">
																	Rate & review
																</Button>
															{/if}
														</div>

														{#if item?.files?.length}
															<div class="flex gap-2">
																{#each item.files as file, fx}
																	<Button variant="outline" size="sm" href={file} download class="h-8 gap-2 text-xs">
																		<FileText class="h-3.5 w-3.5" />
																		File {fx + 1}
																	</Button>
																{/each}
															</div>
														{/if}
													</div>
												</div>
											</div>
										</div>
									{/each}
								</div>
							</div>

							<!-- Fulfillments Timeline -->
							{#if order.fulfillments?.length}
								<div class="overflow-hidden rounded-xl border border-muted/20 bg-background">
									<div class="border-b border-border bg-muted/50 px-3 py-4 sm:px-6">
										<h3 class="font-bold text-foreground">Shipments</h3>
									</div>
									<div class="divide-y divide-border">
										{#each order.fulfillments as fulfillment, ix}
											<div class="p-6">
												<div class="flex flex-col gap-6 sm:flex-row sm:items-center">
													<div class="flex-1">
														<div class="flex items-center gap-3">
															<span class="text-sm font-bold text-foreground">Shipment {ix + 1}</span>
															<StatusCell value={fulfillment?.status} />
														</div>
														<div class="mt-4 flex flex-wrap gap-2">
															{#each fulfillment?.lineItems || [] as item}
																<div class="h-12 w-10 shrink-0 overflow-hidden rounded border border-border">
																	<LazyImg src={item.thumbnail || item.img} alt={item.title} class="h-full w-full object-cover" />
																</div>
															{/each}
														</div>
													</div>
													{#if fulfillment?.trackingUrl}
														<Button variant="outline" href={fulfillment.trackingUrl} target="_blank" class="h-10 gap-2">
															<Truck class="h-4 w-4" />
															Track shipment
														</Button>
													{/if}
												</div>
											</div>
										{/each}
									</div>
								</div>
							{/if}
						</div>

						<!-- Sidebar (Details) -->
						<div class="space-y-6">
							<!-- Address Cards -->
							<div class="overflow-hidden rounded-md border border-muted/20 bg-background">
								<div class="bg-muted/20 px-6 py-3">
									<h3 class="font-semibold text-foreground">Address details</h3>
								</div>
								<div class="space-y-8 p-3 sm:p-6">
									<!-- Shipping -->
									<div>
										<div class="mb-3 flex items-center gap-2">
											<MapPin class="h-4 w-4 text-muted-foreground" />
											<h4 class="text-sm font-bold tracking-tight text-foreground">
												{order?.shippingAddress?.address_1 ? 'Shipping address' : 'Billing details'}
											</h4>
										</div>
										<div class="text-sm leading-relaxed text-muted-foreground">
											<p class="font-bold text-foreground">
												{order?.shippingAddress?.firstName}
												{order?.shippingAddress?.lastName}
											</p>
											<p>{order?.shippingAddress?.address_1}</p>
											{#if order?.shippingAddress?.address_2}
												<p>{order?.shippingAddress?.address_2}</p>
											{/if}
											<p>{order?.shippingAddress?.city}, {order?.shippingAddress?.state}</p>
											<p>{order?.shippingAddress?.country || order?.shippingAddress?.countryCode} - {order?.shippingAddress?.zip}</p>
											{#if order?.shippingAddress?.phone}
												<p class="mt-2 font-medium text-foreground">{order?.shippingAddress?.phone}</p>
											{/if}
										</div>
									</div>

									<!-- Billing -->
									{#if order?.billingAddress}
										<div class="pt-0">
											<div class="mb-3 flex items-center gap-2">
												<ReceiptText class="h-4 w-4 text-muted-foreground" />
												<h4 class="text-sm font-bold tracking-tight text-foreground">Billing address</h4>
											</div>
											<div class="text-sm leading-relaxed text-muted-foreground">
												<p class="font-bold text-foreground">
													{order?.billingAddress?.firstName}
													{order?.billingAddress?.lastName}
												</p>
												<p>{order?.billingAddress?.address_1}</p>
												<p>{order?.billingAddress?.city}, {order?.billingAddress?.state} - {order?.billingAddress?.zip}</p>
											</div>
										</div>
									{/if}
								</div>
							</div>

							{#if (order as any)?.deliverySlot?.label}
								<!-- When the order is to arrive (GoCommerce D435). -->
								<div class="overflow-hidden rounded-md border border-muted/20 bg-background">
									<div class="bg-muted/20 px-6 py-3">
										<h3 class="font-semibold text-foreground">Delivery slot</h3>
									</div>
									<p class="p-3 text-sm text-foreground sm:p-6">{(order as any).deliverySlot.label}</p>
								</div>
							{/if}

							{#if (order as any)?.booking}
								<!-- The booked time, with the person and the token number where the store gives them (GoCommerce D583). -->
								<div class="overflow-hidden rounded-md border border-muted/20 bg-background">
									<div class="bg-muted/20 px-6 py-3">
										<h3 class="font-semibold text-foreground">Booking</h3>
									</div>
									<p class="p-3 text-sm text-foreground sm:p-6">{(order as any).booking}</p>
								</div>
							{/if}

							{#if (order as any)?.note}
								<!-- The shopper's own note for the order (GoCommerce D345), printed as text. -->
								<div class="overflow-hidden rounded-md border border-muted/20 bg-background">
									<div class="bg-muted/20 px-6 py-3">
										<h3 class="font-semibold text-foreground">Note for the order</h3>
									</div>
									<p class="whitespace-pre-wrap break-words p-3 text-sm leading-relaxed text-foreground sm:p-6">{(order as any).note}</p>
								</div>
							{/if}

							{#if (order as any)?.upi}
								<UpiPay order={order as any} />
							{/if}
							<DeliveryProof proof={(order as any)?.deliveryProof} class="mt-4" />

							<OrderDownloads downloads={(order as any)?.downloads} orderNo={orderNumberOf(order)} />

							<OrderFiles files={(order as any)?.files} lines={(order as any)?.lineItems} />

							<BoughtGiftCards cards={order?.giftCards} currencyCode={order?.currencyCode || page?.data?.store?.currency?.code} />

							<!-- The coupon this order earned for the next one (GoCommerce D492); nothing when none. -->
							<NextOrderCoupon
								coupon={(order as any)?.nextOrderCoupon}
								currencyCode={order?.currencyCode || page?.data?.store?.currency?.code}
							/>

							<!-- Summary Card -->
							<div class="overflow-hidden rounded-md border border-muted/20 bg-background">
								<div class=" bg-muted/20 px-3 py-4 sm:px-6">
									<h3 class="font-semibold text-foreground">Payment summary</h3>
								</div>
								<div class="p-6">
									<div class="space-y-2">
										<div class="flex justify-between text-sm">
											<span class="text-muted-foreground">Subtotal</span>
											{#if money(order?.subtotal)}
												<span class="font-medium text-foreground">{money(order?.subtotal)}</span>
											{:else}
												<span class="font-medium text-muted-foreground">&mdash;</span>
											{/if}
										</div>

										{#if order?.discount > 0}
											<div class="flex justify-between text-sm text-success">
												<span>Discount</span>
												<span>-{formatPrice(order?.discount, page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										{#if order?.coupon?.code}
											<div class="flex justify-between text-xs font-bold text-primary">
												<span>Coupon ({order.coupon.code})</span>
												<span>Applied</span>
											</div>
										{/if}

										<div class="flex justify-between text-sm">
											<span class="text-muted-foreground">Shipping</span>
											<span class="font-medium text-foreground">
												{order?.shippingCharges > 0 ? formatPrice(order.shippingCharges, page?.data?.store?.currency?.code) : 'FREE'}
											</span>
										</div>

										{#if order?.codCharges && order.codCharges > 0}
											<div class="flex justify-between text-sm">
												<span class="text-muted-foreground">Cash on delivery charge</span>
												<span class="font-medium text-foreground">{formatPrice(order.codCharges, page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										{#if typeof order?.giftWrap === 'number'}
											<div class="flex justify-between text-sm">
												<span class="text-muted-foreground">Gift wrapping</span>
												<span class="font-medium text-foreground">{order.giftWrap > 0 ? formatPrice(order.giftWrap, page?.data?.store?.currency?.code) : 'Free'}</span>
											</div>
										{/if}

										{#if addedTax(order) > 0}
											<div class="flex justify-between text-sm">
												<span class="text-muted-foreground">Tax</span>
												<span class="font-medium text-foreground">{formatPrice(addedTax(order), page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										<!-- Reward points pay before a gift card (D454), beside Total like it. -->
										{#if (order as any)?.pointsAmount > 0}
											<div class="flex justify-between text-sm text-success" data-testid="order-points">
												<span>Paid with {(order as any).pointsUsed.toLocaleString('en-IN')} reward points</span>
												<span>−{formatPrice((order as any).pointsAmount, page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										<!-- The card pays after tax (D250), so what follows it is what the payment method took. -->
										{#if order?.giftCardAmount > 0}
											<div class="flex justify-between text-sm text-success">
												<span>Paid by gift card</span>
												<span>−{formatPrice(order.giftCardAmount, page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										<!-- Store credit pays beside the gift card (D488), so Total is still what the payment method took. -->
										{#if (order as any)?.storeCreditAmount > 0}
											<div class="flex justify-between text-sm text-success" data-testid="order-store-credit">
												<span>Paid by store credit</span>
												<span>−{formatPrice((order as any).storeCreditAmount, page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										<!-- The store's Round Off (GoCommerce D576), already inside Total. -->
										{#if (order as any)?.roundOff}
											<div class="flex justify-between text-sm" data-testid="order-round-off">
												<span class="text-muted-foreground">Round Off</span>
												<span class="font-medium text-foreground tabular-nums">{(order as any).roundOff < 0 ? '−' : ''}{formatPrice(Math.abs((order as any).roundOff), page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										<div class="flex items-baseline justify-between pt-1">
											<span class="text-base font-bold text-foreground">Total</span>
											{#if money(order?.total)}
												<span class="text-base font-bold text-foreground">
													{money(order?.total)}
												</span>
											{:else}
												<span class="text-base font-bold text-muted-foreground">&mdash;</span>
											{/if}
										</div>

										{#if (order as any)?.pointsEarned?.points > 0}
											<!-- What this order earned (D454); spendable once it has arrived and its return window is past. -->
											<p class="flex justify-between gap-4 text-sm" data-testid="order-points-earned">
												<span class="text-muted-foreground">
													{(order as any).pointsEarned.pending ? 'Reward points on the way' : 'Reward points earned'}
												</span>
												<a href="/my/points" class="font-medium text-foreground underline-offset-2 hover:underline focus-visible:underline">
													+{(order as any).pointsEarned.points.toLocaleString('en-IN')}
												</a>
											</p>
										{/if}

										{#if (order as any)?.storeCreditReturned > 0}
											<!-- Given back to the shopper's store credit on a cancel or refund (D488). -->
											<div class="flex justify-between text-sm" data-testid="order-store-credit-returned">
												<span class="text-muted-foreground">Returned to your store credit</span>
												<span class="font-medium text-foreground">{formatPrice((order as any).storeCreditReturned, page?.data?.store?.currency?.code)}</span>
											</div>
										{/if}

										{#if (order as any)?.partialCod}
											<!-- Part-paid cash on delivery (GoCommerce D297). -->
											<PartialCodSplit
												{...(order as any).partialCod}
												paid={(order as any).partialCod.advancePaid}
												currencyCode={order?.currencyCode || page?.data?.store?.currency?.code}
											/>
										{/if}

										<div class="mt-6 flex items-center justify-between gap-2 border-t border-border pt-6">
											<div class="flex items-center gap-2">
												<CreditCardIcon class="h-4 w-4 text-muted-foreground" />
												<span class="text-xs font-bold tracking-tight text-muted-foreground">Payment status</span>
											</div>
											<span
												class="text-xs font-bold {!order?.paymentStatus
													? 'text-muted-foreground'
													: order.paymentStatus?.toLowerCase() === 'paid' || advanceIn(order)
														? 'text-success'
														: 'text-destructive'}"
											>
												{advanceIn(order) && order.paymentStatus?.toLowerCase() !== 'paid' ? 'Advance paid' : order?.paymentStatus || '—'}
											</span>
										</div>
									</div>
								</div>
							</div>

							<!-- Replacement requests (GoCommerce D335): shown only in a store that takes them, on a
							     delivered order still inside its window, or once one has been asked for. -->
							<ReplacementRequest order={order as any} />

							<!-- Each renders nothing in a store without the feature (GoCommerce D452, D448). -->
							<RateSellers orderNo={orderNumberOf(order)} delivered={((order as any)?.engineStatus ?? order?.status)?.toLowerCase?.() === 'delivered'} />
							<OrderMessages orderNo={orderNumberOf(order)} />
						</div>
					</div>

					<!-- Bottom Back Button (Mobile) -->
					<div class="flex justify-center pt-10 lg:hidden">
						<Button variant="ghost" href="/my/orders" class="gap-2">
							<ChevronRight class="h-4 w-4 rotate-180" />
							Back to all orders
						</Button>
					</div>
				</section>
			{:else}
				<div class="flex h-[70vh] flex-col items-center justify-center text-center">
					<div class="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-muted/10">
						<ShoppingBag class="h-10 w-10 text-muted-foreground/50" />
					</div>
					<h2 class="text-2xl font-bold text-foreground">Order not found</h2>
					<p class="mt-2 text-muted-foreground">We couldn't find the order details you're looking for.</p>
					<Button href="/my/orders" class="mt-8 h-12 px-8">View all orders</Button>
				</div>
			{/if}
		</div>
	{/snippet}
</MyOrdersIdRenderer>
