<script lang="ts">
	import { page } from '$app/state'
	import { Menu, Search, X, Heart, UserRound, ShoppingBag } from '@lucide/svelte'
	import { headerView } from '$lib/composer/site-chrome.js'
	import { gardenIdentity, menuLinks } from '../garden-bazaar/garden.js'

	const store = $derived(page.data?.store)
	const brand = $derived(gardenIdentity(store))
	const announcement = $derived(headerView(page.data?.chrome?.header?.settings).announcement)
	const home = $derived(page.url.pathname === '/' && page.status < 400)
	// The store's own header menu (Site › Header). Without one, the same plain links on every page:
	// the home page's featured categories are not loaded elsewhere, so the menu would change per page.
	const custom = $derived(menuLinks(store, 'header'))
	const links = $derived(custom.length ? custom : [
		{ name: 'Shop all', href: '/products' }, { name: 'Categories', href: '/categories' },
		{ name: 'New arrivals', href: '/products?sort=updatedAt%3Adesc' }, { name: 'Contact', href: '/contact-us' }
	])
	let panel = $state('')
	let y = $state(0)
	$effect(() => { page.url.href; panel = '' })
</script>

<svelte:window bind:scrollY={y} onkeydown={(e) => { if (e.key === 'Escape') panel = '' }} />
<header class="au-header" class:solid={y > 12 || !!panel}>
	<div class="au-strip">
		{#if announcement && (home || announcement.everyPage)}
			<a href={announcement.link || '/products'}>{announcement.text}</a>
		{:else}
			<a href="/products?sort=updatedAt%3Adesc">New arrivals　<u>Discover the collection</u></a>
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
			{#if store?.plugins?.isWishlist?.active}<a href="/my/wishlist" aria-label="Wishlist"><Heart /></a>{/if}
			<a class="au-account" href="/my/profile" aria-label="My account"><UserRound /></a>
			<a href="/checkout/cart" aria-label="Shopping bag" data-testid="cart-icon"><ShoppingBag /></a>
		</div>
	</div>
	<nav aria-label="Shop">{#each links as link}<a href={link.href}>{link.name}</a>{/each}</nav>
	{#if panel === 'menu'}
		<nav class="au-panel" aria-label="Mobile navigation">
			{#each links as link}<a href={link.href} onclick={() => panel = ''}>{link.name}</a>{/each}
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
