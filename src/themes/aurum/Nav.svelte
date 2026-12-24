<script lang="ts">
	import { page } from '$app/state'
	import { Menu, Search, X, Heart, UserRound, ShoppingBag, ChevronDown, ArrowRight, ArrowUpRight } from '@lucide/svelte'
	import { headerView } from '$lib/composer/site-chrome.js'
	import { getCartState } from '$lib/core/stores/index.js'
	import { gardenIdentity } from '$lib/theme/store-kit/identity.js'
	import { aurumMenu } from './menu.js'

	const store = $derived(page.data?.store)
	const brand = $derived(gardenIdentity(store))
	const cartState = getCartState()
	const qty = $derived(Number(cartState?.cart?.qty) || 0)
	const announcement = $derived(headerView(page.data?.chrome?.header?.settings).announcement)
	const home = $derived(page.url.pathname === '/' && page.status < 400)
	// The store's own header menu (Site › Header), with its second level. Without one, the same plain
	// links on every page: the home page's featured categories are not loaded elsewhere.
	const custom = $derived(aurumMenu(store))
	const links = $derived(custom.length ? custom : [
		{ name: 'Shop all', href: '/products', children: [] }, { name: 'Categories', href: '/categories', children: [] },
		{ name: 'New arrivals', href: '/products?sort=updatedAt%3Adesc', children: [] }, { name: 'Contact', href: '/contact-us', children: [] }
	])
	let panel = $state('')
	let open = $state(-1)
	let y = $state(0)
	$effect(() => { page.url.href; panel = ''; open = -1 })
</script>

<svelte:window bind:scrollY={y} onkeydown={(e) => { if (e.key === 'Escape') { panel = ''; open = -1 } }} />
<header class="au-header" class:solid={y > 12 || !!panel}>
	<div class="au-strip">
		{#if announcement && (home || announcement.everyPage)}
			<a class="au-note" href={announcement.link || '/products'}>{announcement.text} <ArrowUpRight size={12} /></a>
		{:else}
			New arrivals.<a href="/products?sort=updatedAt%3Adesc">Discover the collection <ArrowUpRight size={12} /></a>
		{/if}
	</div>
	<div class="au-bar">
		<button class="au-menu" aria-label="Menu" aria-expanded={panel === 'menu'} onclick={() => panel = panel === 'menu' ? '' : 'menu'}>
			{#if panel === 'menu'}<X />{:else}<Menu />{/if}
		</button>
		<span class="au-intro">{brand.tagline || brand.name}</span>
		<a class="au-logo" href="/" aria-label={brand.name || 'Home'}>
			{#if store?.logo}<img src={store.logo} alt={brand.name} />{:else}{brand.name || 'Home'}{/if}
		</a>
		<div class="au-actions">
			<button aria-label="Search" aria-expanded={panel === 'search'} onclick={() => panel = panel === 'search' ? '' : 'search'}>
				{#if panel === 'search'}<X />{:else}<Search />{/if}
			</button>
			{#if store?.plugins?.isWishlist?.active}<a class="au-wish" href="/my/wishlist" aria-label="Wishlist"><Heart /></a>{/if}
			<a href="/my/profile" aria-label="My account"><UserRound /></a>
			<span class="au-bag-slot">
				<a class="au-bag" href="/checkout/cart" aria-label={qty ? `Shopping bag, ${qty} items` : 'Shopping bag'} data-testid="cart-icon">
					<ShoppingBag />{#if qty}<span aria-hidden="true">{qty > 99 ? '99+' : qty}</span>{/if}
				</a>
			</span>
		</div>
	</div>
	<nav aria-label="Shop" onmouseleave={() => open = -1}>
		{#each links as link, i}
			<div class="au-item" role="presentation" onmouseenter={() => open = link.children.length ? i : -1}>
				<a href={link.href}>{link.name}</a>
				{#if link.children.length}
					<button class="au-toggle" aria-label={`${link.name} menu`} aria-expanded={open === i} onclick={() => open = open === i ? -1 : i}><ChevronDown size={14} /></button>
					{#if open === i}
						<div class="au-drop">
							<div class="au-drop-inner">
								<ul>{#each link.children as child}<li><a href={child.href}>{child.name}</a></li>{/each}</ul>
								<a class="au-drop-all" href={link.href}>{link.name} <ArrowRight size={14} /></a>
							</div>
						</div>
					{/if}
				{/if}
			</div>
		{/each}
	</nav>
	{#if panel === 'menu'}
		<nav class="au-panel" aria-label="Mobile navigation">
			{#each links as link, i}
				<div class="au-row">
					<a href={link.href} onclick={() => panel = ''}>{link.name}</a>
					{#if link.children.length}
						<button class="au-toggle" aria-label={`${link.name} menu`} aria-expanded={open === i} onclick={() => open = open === i ? -1 : i}><ChevronDown size={16} /></button>
					{/if}
					{#if open === i}
						<div class="au-sub">{#each link.children as child}<a href={child.href} onclick={() => panel = ''}>{child.name}</a>{/each}</div>
					{/if}
				</div>
			{/each}
			{#if store?.plugins?.isWishlist?.active}<a href="/my/wishlist">Wishlist</a>{/if}
			<a href="/my/profile">My account</a>
		</nav>
	{:else if panel === 'search'}
		<form class="au-panel" role="search" action="/products">
			<input type="search" name="search" placeholder="Search jewellery" aria-label="Search jewellery" required />
			<button type="submit" class="au-btn">Search</button>
		</form>
	{/if}
</header>
