<script lang="ts">
	import { page } from '$app/state'
	import { headerView } from '$lib/composer/site-chrome.js'
	import { gardenIdentity, primaryLinks } from './garden.js'
	import './garden.css'

	const id = $derived(gardenIdentity(page.data?.store))
	// The strip is the store's announcement (Site › Header); the main links add its header menu.
	const announcement = $derived(headerView(page.data?.chrome?.header?.settings).announcement)
	const strip = $derived(announcement && (announcement.everyPage || page.url.pathname === '/') ? announcement : null)
	const links = $derived(primaryLinks(page.data?.store))
</script>

<div class="gb-shop" id="top"><header>
{#if strip}<div aria-label="Shop shortcuts" class="strip">
<a href={strip.link || '/products'}><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><path d="M20 4c-9 0-14 4-14 10 0 4 4 5 7 3 5-2 7-7 7-13ZM4 20l10-10"></path></svg> {strip.text}</a>
</div>{/if}
<div class="mast"><div class="mastShell">
<a aria-label={id.name ? `${id.name} home` : 'Home'} class="brand" href="/"><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><path d="M12 20v-8M12 14c-5 0-7-2-7-6 4 0 7 2 7 6Zm0-3c0-5 3-7 7-7 0 4-2 7-7 7Z"></path></svg>{id.mark[0]}{#if id.mark[1]}<span>{id.mark[1]}</span>{/if}</a>
<form action="/products" class="search" method="get" role="search"><input aria-label="Search products" name="search" placeholder="Search products…" required="" type="search"/><button aria-label="Search" type="submit"><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><circle cx="11" cy="11" r="6"></circle><path d="m16 16 4 4"></path></svg></button></form>
<div class="actions"><a href="/my/profile"><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><circle cx="12" cy="8" r="3.5"></circle><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"></path></svg><span>My Account</span></a><a href="/checkout/cart"><span>View Bag</span><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><rect height="14" rx="2" width="16" x="4" y="7"></rect><path d="M8 7V5a4 4 0 0 1 8 0v2"></path></svg></a></div>
</div></div>
<nav aria-label="Main navigation" class="primary"><a aria-current={page.url.pathname === '/' ? 'page' : undefined} href="/">Home</a>{#each links as l (l.href)}<a href={l.href}>{l.name}</a>{/each}</nav>
</header></div>
