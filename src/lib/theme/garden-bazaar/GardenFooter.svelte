<script lang="ts">
	import { page } from '$app/state'
	import { footerColumns } from '$lib/composer/site-chrome.js'
	import { gardenIdentity } from './garden.js'
	import './garden.css'

	// The active store's own details only; a part it has not set is not drawn.
	const id = $derived(gardenIdentity(page.data?.store))
	const legal = $derived(!!(id.legalName || id.taxId))
	const year = new Date().getFullYear()
	// The shop's own footer menu (Site › Footer); without one, only the help links show.
	const columns = $derived(footerColumns(page.data?.store?.menu?.find((m: { menuId?: string }) => m?.menuId === 'footer')?.items))
</script>

<div class="gb-shop"><footer class="shopFooter"><div class="footerInner"><div><a aria-label={id.name ? `${id.name} home` : 'Home'} class="brand" href="/"><svg aria-hidden="true" fill="none" height="22" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.65" viewBox="0 0 24 24" width="22"><path d="M12 20v-8M12 14c-5 0-7-2-7-6 4 0 7 2 7 6Zm0-3c0-5 3-7 7-7 0 4-2 7-7 7Z"></path></svg>{id.mark[0]}{#if id.mark[1]}<span>{id.mark[1]}</span>{/if}</a>{#if id.tagline}<p>{id.tagline}</p>{/if}</div>{#each columns as col}<nav aria-label={col.name || 'Shop'}>{#if col.name}<h2>{col.name}</h2>{/if}<ul>{#each col.items as item}<li><a href={item.link || '/products'}>{item.name}</a></li>{/each}</ul></nav>{/each}<nav aria-label="Customer help"><h2>Customer help</h2><ul><li><a href="/contact-us">Contact us</a></li><li><a href="/my/profile">My account</a></li><li><a href="/my/orders">My orders</a></li><li><a href="/checkout/cart">Cart</a></li></ul></nav></div>
<div class="storePolicyFooter" style="max-width:1760px;margin:0 auto;padding:12px clamp(16px,3vw,50px) 28px;text-align:center">
<nav aria-label="Store policies" style="display:flex;flex-wrap:wrap;justify-content:center;gap:10px 24px">
<a href="/refund-policy" style="color:inherit;text-decoration:underline;text-underline-offset:4px">Returns, Refunds &amp; Cancellations</a>
<a href="/shipping-policy" style="color:inherit;text-decoration:underline;text-underline-offset:4px">Shipping &amp; Delivery</a>
<a href="/terms-and-conditions" style="color:inherit;text-decoration:underline;text-underline-offset:4px">Terms &amp; Conditions</a>
<a href="/privacy-policy" style="color:inherit;text-decoration:underline;text-underline-offset:4px">Privacy Policy</a>
<a href="/contact-us" style="color:inherit;text-decoration:underline;text-underline-offset:4px">Contact Us</a>
<a href="/about-us" style="color:inherit;text-decoration:underline;text-underline-offset:4px">About Us</a>
</nav>
{#if legal || id.address.length || id.email || id.phone}
<p style="margin:14px 0 0;font-size:.86rem;line-height:1.65">{#if id.legalName}<strong>{id.legalName}</strong>{/if}{#if id.legalName && id.taxId}{' · '}{/if}{#if id.taxId}GSTIN {id.taxId}{/if}{#if legal}<br/>{/if}{#if id.address.length}{id.address.join(', ')}<br/>{/if}{#if id.email}<a href="mailto:{id.email}" style="color:inherit;text-decoration:underline">{id.email}</a>{/if}{#if id.email && id.phone}{' · '}{/if}{#if id.phone}<a href={id.phone.href} style="color:inherit;text-decoration:underline">{id.phone.label}</a>{/if}</p>
{/if}
</div>
<div class="footerTail">© {year}{#if id.name}{' '}<a href="/">{id.name}</a>{/if}. All rights reserved.</div></footer></div>
