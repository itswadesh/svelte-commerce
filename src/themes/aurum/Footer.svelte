<script lang="ts">
	import { page } from '$app/state'
	import { footerColumns, footerView } from '$lib/composer/site-chrome.js'
	import { chromeSettings } from '$lib/composer/chrome-draft.svelte.js'
	import Newsletter from '$lib/components/common/newsletter.svelte'
	import { gardenIdentity } from '$lib/theme/store-kit/identity.js'

	// The active store's own details only; a part it has not set is not drawn.
	const store = $derived(page.data?.store)
	const id = $derived(gardenIdentity(store))
	const legal = $derived(!!(id.legalName || id.taxId))
	const year = new Date().getFullYear()
	// The shop's own footer menu (Site › Footer); without one, only the help links show.
	const columns = $derived(footerColumns(store?.menu?.find((m: { menuId?: string }) => m?.menuId === 'footer')?.items))
	const chromeFooter = $derived.by(() => {
		const settings = chromeSettings('footer', page.data)
		return settings ? footerView(settings) : null
	})
	const newsletterShown = $derived(!!store?.plugins?.newsletter?.active && (chromeFooter?.newsletter ?? true))
	const help = [
		{ name: 'Contact us', href: '/contact-us' },
		{ name: 'Shipping & delivery', href: '/shipping-policy' },
		{ name: 'Returns & refunds', href: '/refund-policy' },
		{ name: 'Track your order', href: '/my/orders' },
		{ name: 'Your account', href: '/my/profile' }
	]
</script>

<div class="au-footer">
	<footer class="shopFooter">
		<div class="au-foot-top">
			<div class="au-foot-note">
				<a class="au-foot-logo" href="/" aria-label={id.name ? `${id.name} home` : 'Home'}>
					{#if store?.logo}<img src={store.logo} alt={id.name} />{:else}{id.name}{/if}
				</a>
				{#if id.tagline}<p class="au-foot-line">{id.tagline}</p>{/if}
				{#if id.address.length || id.email || id.phone}
					<p class="au-foot-contact">
						{#if id.address.length}{id.address.join(', ')}<br />{/if}
						{#if id.email}<a href="mailto:{id.email}">{id.email}</a>{/if}{#if id.email && id.phone}{' · '}{/if}{#if id.phone}<a href={id.phone.href}>{id.phone.label}</a>{/if}
					</p>
				{/if}
			</div>
			{#each columns as col}
				<nav aria-label={col.name || 'Shop'}>
					{#if col.name}<h3>{col.name}</h3>{/if}
					<ul>{#each col.items as item}<li><a href={item.link || '/products'}>{item.name}</a></li>{/each}</ul>
				</nav>
			{/each}
			<nav aria-label="Customer help">
				<h3>Customer help</h3>
				<ul>{#each help as link}<li><a href={link.href}>{link.name}</a></li>{/each}</ul>
			</nav>
			{#if newsletterShown}<div class="au-foot-letter"><Newsletter /></div>{/if}
		</div>
		<div class="au-foot-bottom">
			<span>© {year}{#if id.name}{' '}{id.name}{/if}{#if legal}{' · '}{#if id.legalName}{id.legalName}{/if}{#if id.legalName && id.taxId}{' · '}{/if}{#if id.taxId}GSTIN {id.taxId}{/if}{/if}</span>
			<nav aria-label="Store policies">
				<a href="/privacy-policy">Privacy</a>
				<a href="/terms-and-conditions">Terms</a>
				<a href="/refund-policy">Returns</a>
				<a href="/shipping-policy">Shipping</a>
				<a href="/about-us">About</a>
			</nav>
		</div>
	</footer>
</div>
