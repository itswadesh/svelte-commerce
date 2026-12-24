<script lang="ts">
	import { page } from '$app/state'
	import Logo from '$lib/components/common/logo.svelte'
	import { LockKeyhole } from '@lucide/svelte'
	import { keepResolvableLinks, policyLabel } from '$lib/components/common/cms-pages.js'
	import CookieSettingsLink from '$lib/components/common/cookie-settings-link.svelte'
	import CompanyCheckout from '$lib/components/checkout/company-checkout.svelte'
	import AuthModal from '$lib/components/auth/auth-modal.svelte'
	import BraintreePay from '$lib/components/checkout/braintree-pay.svelte'
	import { cardPayment } from '$lib/checkout/braintree.svelte'
	import { cardPaid } from '$lib/checkout/place-order'

	let { children } = $props()

	// The sign-in dialog lives in the storefront's nav, which checkout leaves out, so the address
	// step's "log in" and "Login to view your saved addresses" opened nothing. Checkout mounts its own.
	let showAuth = $state(false)

	// The reduced chrome checkout gets instead of the storefront's nav and footer: the brand mark
	// home, a reassurance, and a single row of legal links and payment marks. Nothing that invites
	// the shopper back out of the flow mid-purchase.
	const storeName = $derived(page.data?.store?.name ?? '')
	const legalLinks = $derived(
		keepResolvableLinks(
			[
				{ name: policyLabel('/terms-and-conditions', page.data?.cmsTitles, 'Terms'), link: '/terms-and-conditions' },
				{ name: policyLabel('/privacy-policy', page.data?.cmsTitles, 'Privacy'), link: '/privacy-policy' },
				{ name: policyLabel('/refund-policy', page.data?.cmsTitles, 'Refunds'), link: '/refund-policy' },
				{ name: 'Contact', link: '/contact-us' }
			],
			page.data?.cmsPages ?? []
		)
	)
</script>

<!-- Checkout URLs are per-session and must never be indexed. robots.txt only stops crawling,
     not indexing, so state it on the page for the whole checkout tree. -->
<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="gb-checkout flex min-h-screen flex-col">
	{#if page.data?.themeParts?.CheckoutNav && page.url.pathname.replace(/\/$/, '') === '/checkout/cart'}
		{@const CheckoutNav = page.data.themeParts.CheckoutNav}
		<!-- A store theme's own header on the bag (src/themes/<id>/components.ts). -->
		<CheckoutNav />
	{:else}
	<header class="border-b border-border bg-background">
		<div class="page-width flex h-14 items-center justify-between gap-4">
			<Logo />
			<p class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
				<LockKeyhole class="h-3.5 w-3.5" aria-hidden="true" />
				Secure checkout
			</p>
		</div>
	</header>
	{/if}

	<main id="main" class="flex-1">
		<CompanyCheckout>
			{@render children?.()}
		</CompanyCheckout>
	</main>

	<footer class="border-t border-border bg-background">
		<div class="page-width flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-4">
			<p class="text-xs text-muted-foreground">© {new Date().getFullYear()} {storeName}</p>
			{#if legalLinks.length}
				<nav aria-label="Checkout legal links" class="flex min-w-0 max-w-full flex-wrap items-center gap-x-4">
					{#each legalLinks as item}
						<a
							href={item.link}
							class="inline-flex min-h-11 min-w-11 max-w-full items-center justify-center text-center text-xs text-muted-foreground transition-colors hover:text-foreground md:min-h-8 md:min-w-0"
						>
							{item.name}
						</a>
					{/each}
				</nav>
			{/if}
			<CookieSettingsLink
				class="inline-flex min-h-11 items-center text-xs text-muted-foreground underline underline-offset-2 transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8"
			/>
		</div>
	</footer>
</div>

<AuthModal bind:show={showAuth} />

<!-- Braintree's card form, for an order placed from either checkout layout and waiting for its card. -->
{#if cardPayment.session}
	{@const session = cardPayment.session}
	<BraintreePay {session} onpaid={(orderNo) => cardPaid(orderNo, session.cartId)} onclose={() => (cardPayment.session = null)} />
{/if}
