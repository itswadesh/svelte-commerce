<script lang="ts">
	// The store's mobile bottom bar (GoCommerce D396): up to four links along the bottom of a phone,
	// chosen under Theme settings. The layout mounts it only when the store turned it on and never at
	// checkout; md:hidden keeps it off tablets and computers. Every other fixed thing at the foot of
	// the screen sits above it through --bottom-bar-space, which the layout sets with it.
	//
	// The cart is a link to the cart page rather than the drawer the header opens: this bar used to
	// carry its own copy of the cart, whose remove button did nothing.
	import { page } from '$app/state'
	import { Compass, Heart, Home, LayoutGrid, Package, ShoppingBag, UserRound } from '@lucide/svelte'
	import { taxonomy } from '$lib/core/connectors/taxonomy'
	import { getCartState } from '$lib/core/stores/index.js'
	import { mobileBarButtons, type ThemeOptions } from '$lib/composer/theme-options'

	let { options }: { options: ThemeOptions } = $props()

	const cartState = getCartState()
	const cartCount = $derived(Number(cartState?.cart?.qty) || 0)

	const BUTTONS = {
		home: { label: 'Home', icon: Home, href: '/' },
		categories: { label: taxonomy.many, icon: LayoutGrid, href: '/categories' },
		account: { label: 'Account', icon: UserRound, href: '/my' },
		cart: { label: 'Cart', icon: ShoppingBag, href: '/checkout/cart' },
		wishlist: { label: 'Wishlist', icon: Heart, href: '/wishlist' },
		orders: { label: 'My orders', icon: Package, href: '/my/orders' },
		explore: { label: 'Explore', icon: Compass, href: '/products' }
	}

	const items = $derived(mobileBarButtons(options).map((key) => ({ key, ...BUTTONS[key] })))

	function isActive(href: string) {
		// A signed-in shopper's wishlist lives under /my; it is the same button.
		const path = page.url.pathname.replace(/^\/my\/wishlist/, '/wishlist')
		return href === '/' ? path === '/' : path === href || path.startsWith(href + '/')
	}
</script>

<nav aria-label="Shortcuts" class="bottom-bar fixed inset-x-0 bottom-0 z-sticky border-t border-border bg-card font-sans md:hidden">
	<ul class="flex h-16 items-stretch justify-around px-2">
		{#each items as item (item.key)}
			{@const active = isActive(item.href)}
			<li class="flex flex-1">
				<a
					href={item.href}
					aria-current={active ? 'page' : undefined}
					aria-label={item.key === 'cart' && cartCount ? `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}` : undefined}
					class="bottom-bar__link flex flex-1 flex-col items-center justify-center gap-0.5 rounded-md text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 hover:text-foreground focus-visible:ring-ring {active
						? 'text-foreground'
						: 'text-muted-foreground'}"
				>
					<span class="relative flex h-6 w-6 items-center justify-center">
						<item.icon size={22} strokeWidth={active ? 2.2 : 1.7} aria-hidden="true" />
						{#if item.key === 'cart' && cartCount > 0}
							{#key cartCount}
								<span
									class="bottom-bar__badge absolute -right-2 -top-1.5 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground"
									aria-hidden="true"
								>
									{cartCount > 99 ? '99+' : cartCount}
								</span>
							{/key}
						{/if}
					</span>
					<span class="max-w-full truncate">{item.label}</span>
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	/* 0 while no page sets viewport-fit=cover (see the (www) layout); kept so the bar still clears a
	   home indicator if one ever does. */
	.bottom-bar {
		padding-bottom: env(safe-area-inset-bottom, 0px);
		animation: bottom-bar-in 260ms ease-out;
	}
	@keyframes bottom-bar-in {
		from {
			transform: translateY(100%);
			opacity: 0;
		}
	}
	.bottom-bar__link {
		transition:
			color 200ms ease,
			opacity 150ms ease,
			transform 150ms ease;
		-webkit-tap-highlight-color: transparent;
	}
	.bottom-bar__link:active {
		transform: scale(0.94);
		opacity: 0.7;
	}
	.bottom-bar__badge {
		animation: bottom-bar-pop 240ms ease-out;
	}
	@keyframes bottom-bar-pop {
		from {
			transform: scale(0.6);
			opacity: 0;
		}
	}
	/* No movement; a press still answers by dimming. */
	@media (prefers-reduced-motion: reduce) {
		.bottom-bar__link:active {
			transform: none;
		}
		.bottom-bar,
		.bottom-bar__badge {
			animation: none;
		}
	}
</style>
