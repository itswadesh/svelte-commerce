<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js'
	import { goto } from '$app/navigation'
	import { ChevronDown, ChevronRight, LoaderCircle, LockKeyhole, MapPin, Pencil, Truck } from '@lucide/svelte'
	import { formatPrice, taxIsPending, totalLabel } from '$lib/utils/price'
	import Spinner from '$lib/components/common/spinner.svelte'
	import AddressListModal from '$lib/components/address/address-list-modal.svelte'
	import { loadSkippedAddressBook } from '$lib/saved-addresses'
	import AddressFormModal from '$lib/components/address/address-form-modal.svelte'
	import { page } from '$app/state'
	import Checkbox from '$lib/components/ui/checkbox/checkbox.svelte'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label/index.js'
	import { Textarea } from '$lib/components/ui/textarea'
	import { Skeleton } from '$lib/components/ui/skeleton/index.js'
	import OrderTrustBadges from '$lib/core/components/plugins/order-trust-badges.svelte'
	import { showAuthModal } from '$lib/core/components/index.js'
	import Textbox from '$lib/components/form/textbox.svelte'
	import { AddressModule, emptyAddress, checkoutAddressSchema as schemas } from '$lib/core/composables/index.js'
	import CheckoutHeader from '$lib/components/checkout/checkout-header.svelte'
	import PriceSummary from '$lib/components/checkout/price-summary.svelte'
	import { askFreeDelivery } from '$lib/components/cart/free-delivery-bar.svelte'
	import { freeDeliveryState } from '$lib/product/upsells'
	import { appendOneTimeCartId } from '$lib/core/utils/index.js'
	import CheckoutButton from '$lib/components/buttons/checkout-button.svelte'
	import AddressForm from './address-form.svelte'
	import WhatsappOptin from '$lib/components/checkout/whatsapp-optin.svelte'
	import { browser } from '$app/environment'
	import { signInFirst } from '$lib/sign-in-first'
	import { loadWhatsappOffer, saveWhatsappConsent, type WhatsappOffer } from '$lib/whatsapp'
	import { authService, cartService } from '$lib/core/services/index.js'
	import FulfilmentChoice from '$lib/components/order/fulfilment-choice.svelte'
	import OrderBlockNotice from '$lib/components/order/order-block-notice.svelte'
	import { checkoutQuestions, orderBlock, unanswered } from '$lib/order/rules'
	import { toast } from '@misiki/kitcommerce-core'
	import { onMount, tick } from 'svelte'
	import { trackBeginCheckout } from '$lib/analytics'
	import { replaceState } from '$app/navigation'
	import { PaymentModule } from '$lib/core/composables/index.js'
	import { LiveQuote } from '$lib/checkout/quote.svelte'
	import { offerStoreMethods, placeOrder } from '$lib/checkout/place-order'
	import { keepMethodsFresh } from '$lib/checkout/method-list'
	import { clearCheckoutProblem } from '$lib/checkout/problem.svelte'
	import Payment from '../payment/payment.svelte'
	import { fly, slide } from '$lib/motion'

	const addressModule = new AddressModule()

	// One-page checkout (GoCommerce D328): with the store's plugin on, delivery, payment and Place order
	// join this page below the address, from the payment step's own module and component, so both
	// layouts quote and place an order the same way. Read once: the store record does not change
	// under a shopper, and core's modules can only be made while the page is set up. Off, nothing
	// here is made and the page is the address step it always was.
	const onePage = !!page.data?.store?.plugins?.onePageCheckout?.active
	const pay = onePage ? new PaymentModule() : null
	const quote = pay ? new LiveQuote(pay) : null
	if (pay) $effect(() => offerStoreMethods(pay))
	if (pay) $effect(() => keepMethodsFresh(pay))
	// A failed attempt's notice (checkout-problem.svelte) belongs to this visit only.
	$effect(() => clearCheckoutProblem)
	const cartState = addressModule.cartState
	// A basket with nothing to post (GoCommerce D254) is asked for the buyer's details, not a delivery
	// address. Connectors that do not say keep the address step as it was.
	const detailsOnly = $derived(cartState.cart?.needAddress === false)
	const userState = addressModule.userState

	const isEmailOk = $derived(addressModule.isEmailOk)
	const isPhoneOk = $derived(addressModule.isPhoneOk)

	// Order on WhatsApp, part 2 (GoCommerce D271). Each is off, and changes nothing, while its plugin is.
	const plugins = $derived(page.data?.store?.plugins)
	// Collecting from the shop asks only the name, email and phone, for signed-in shoppers too.
	const pickup = $derived(!!plugins?.pickup?.active && !!(cartState.cart as any)?.pickup)
	const block = $derived(orderBlock(plugins, cartState.cart?.subtotal))
	const questions = $derived(checkoutQuestions(plugins))
	let answers = $state<Record<string, string>>({})
	let answersSeeded = false
	$effect(() => {
		if (answersSeeded || !cartState.cart?.id) return
		answersSeeded = true
		answers = { ...((cartState.cart as any)?.answers ?? {}) }
	})
	const missingAnswer = $derived(unanswered(questions, answers))

	// The shopper's note for the order (GoCommerce D345), seeded once from the cart like the answers.
	// The counter counts what maxlength counts, so the two never disagree.
	const NOTE_MAX = 500
	let note = $state('')
	let noteOpen = $state(false)
	let noteSeeded = false
	$effect(() => {
		if (noteSeeded || !cartState.cart?.id) return
		noteSeeded = true
		note = String((cartState.cart as any)?.note ?? '')
		noteOpen = !!note
	})

	// `saveContactInfo` runs its zod `.parse()` calls BEFORE opening its own try block, so an
	// invalid or missing email/phone throws straight out of the handler: no toast, no inline
	// error, the button just does nothing and the shopper is stuck at the first step of checkout.
	async function saveContactInfo(e: Event) {
		try {
			await addressModule.saveContactInfo(e)
		} catch (err: any) {
			toast.error(err?.issues?.[0]?.message || err?.message || 'Please check your email and phone number')
		}
	}

	// Two problems with the raw handler: a saved address disappeared on a single tap with no
	// confirmation, and it filters the address out of the list OUTSIDE its try/catch — so a failed
	// delete still removed it from the UI and it reappeared on the next reload. `paginateAddress`
	// merges the server list back in (deduped by id), which self-corrects: a delete that failed
	// puts the row back, one that succeeded leaves it gone.
	async function deleteAddress(address: any) {
		const where = [address?.address_1, address?.city].filter(Boolean).join(', ')
		if (!confirm(`Delete this address?${where ? `\n\n${where}` : ''}`)) return
		await addressModule.handleDeleteAddress(address)
		await addressModule.paginateAddress(1)
	}

	// Off when the store turned guest checkout off (GoCommerce D340). The layout's server load already
	// sends a guest to sign in; this catches a stale sign-in cookie, whose session the browser lost.
	const guestsAllowed = $derived(page.data?.store?.plugins?.isGuestCheckout?.active !== false)
	const isGuestCheckout = $derived(guestsAllowed && !userState?.user?.role)

	$effect(() => {
		if (!browser || guestsAllowed) return
		Promise.resolve(userState.hasLoaded).then(() => {
			if (!userState.user?.userId) goto(signInFirst(page.url.pathname + page.url.search), { replaceState: true })
		})
	})

	// The payment step's Change link routes here as `?showEditAddress=true`, and the core module's
	// mount() answers it with `handleAddressChangeClick()` — which for a guest opens the address
	// dialog on top of the inline form that already holds the very same address, with no email
	// field, a Delete Address link, and `editAddress` left true so Continue to Payment greys out
	// whichever way the dialog is dismissed. A guest edits in place: close it, drop the flag so a
	// reload cannot re-open it, and put the cursor in the prefilled form (UX-080).
	let guestEditFlagHandled = false

	$effect(() => {
		if (guestEditFlagHandled || !isGuestCheckout || !page.url.searchParams.has('showEditAddress')) return
		if (!addressModule.showAddressForm) return
		guestEditFlagHandled = true
		addressModule.showAddressForm = false
		addressModule.editAddress = false
		addressModule.currentAddressType = null
		const url = new URL(page.url)
		url.searchParams.delete('showEditAddress')
		try {
			replaceState(url, page.state)
		} catch {
			// replaceState is unavailable before hydration finishes; the flag is already neutralised.
		}
		requestAnimationFrame(() => {
			const form = document.getElementById('checkout-address-form')
			;(form?.querySelector('[name="firstName"]') as HTMLElement | null)?.focus()
		})
	})

	// What the order still needs before Continue to Payment can fire. It used to live inside the
	// button as its disabled label, which is both the least legible text in the flow and a moving
	// target where the shopper expects one constant forward action (UX-301).
	const continueBlocker = $derived(
		block
			? 'paused' in block
				? 'We are not taking orders right now.'
				: 'Your order is under the minimum.'
			: !isEmailOk
				? 'Add an email address to continue.'
				: !isPhoneOk
					? 'Add a phone number to continue.'
					: !cartState.cart?.shippingAddress
						? pickup
							? 'Add your name to continue.'
							: 'Add a delivery address to continue.'
						: addressModule.editAddress
							? 'Save your address to continue.'
							: missingAnswer
								? `Answer “${missingAnswer.text}” to continue.`
								: ''
	)

	// The pinned footer carries whichever action actually moves the shopper forward. Until the guest
	// address is saved that is Save Address — Continue to Payment cannot fire without a shipping
	// address, so offering it there was a dead end, and the form's own Save sat below the fold.
	// Anything Continue needs and the cart lacks — email included, now that it is mandatory. Keying
	// this on the address alone left a guest with a saved address but no email staring at a
	// permanently disabled "Select Address" while the only control that could fix it sat below the
	// fold.
	const fillingGuestAddress = $derived(
		(isGuestCheckout || pickup) && !(isEmailOk && isPhoneOk && cartState.cart?.shippingAddress)
	)

	const taxPending = $derived(taxIsPending(page?.data?.store?.currency?.includesTax, cartState.cart))
	// A pickup has no delivery to price, so its total is known before any address.
	const shippingResolved = $derived(pickup || !!cartState.cart?.shippingAddress)
	const barLabel = $derived(totalLabel(shippingResolved, taxPending))

	// The bag said "FREE delivery on this order"; before an address this step said "Address required"
	// for the same bag (SNX-024). Asked the way the bag's bar asks, so both steps read the same.
	let freeDelivery = $state(false)
	$effect(() => {
		void cartState.cart?.subtotal
		const country = (cartState.cart as any)?.shippingAddress?.country ?? ''
		let live = true
		askFreeDelivery(country).then((f) => {
			if (live) freeDelivery = !!freeDeliveryState(f)?.qualifies
		})
		return () => {
			live = false
		}
	})

	// Submitting through the form element runs its own validation and error display; the footer
	// button is outside the form, so it cannot be a plain submit button.
	const submitAddressForm = () => (document.getElementById('checkout-address-form') as HTMLFormElement | null)?.requestSubmit()
	let loadingForGuestCheckout = $state(false)

	// Coming back from the payment step: prefill the guest form with the saved
	// address so it can be edited in place.
	onMount(async () => {
		await cartState.hasLoaded
		// A shopper signed in by phone: the core skips their address book (see saved-addresses.ts).
		await userState.hasLoaded
		await loadSkippedAddressBook(addressModule, userState.user).catch(() => {})
		cartLoaded = true
		// The address step is where checkout begins; the basket before it is still shopping.
		trackBeginCheckout(cartState.cart, page.data?.store?.currency?.code)
		if (isGuestCheckout) {
			if (cartState.cart.shippingAddress) {
				addressModule.currentAddress = cartState.cart.shippingAddress
				addressModule.currentAddressType = 'shipping'
				addressModule.isBillingAddressSameAsShipping = true
			}
		}
	})

	// kitcommerce-core's AddressModule.mount() chooses a signed-in shopper's first saved address only
	// when the list arrives before the cart has loaded, which it does not after a visit from the bag.
	// `isUpdatingCart` is false during the cart's first fetch, so the load is awaited in onMount.
	let cartLoaded = $state(false)
	let savedAddressChosen = false
	$effect(() => {
		if (savedAddressChosen || !cartLoaded || isGuestCheckout) return
		if (!cartState.cart?.lineItems?.length || cartState.cart.shippingAddress) return
		if (addressModule.loadingForSaveToCart || addressModule.showAddressForm || addressModule.showAddressList) {
			savedAddressChosen = true
			return
		}
		const saved = addressModule.addresses[0]
		if (!saved || cartState.isUpdatingCart) return
		savedAddressChosen = true
		addressModule.currentAddress = { ...saved }
		addressModule.currentAddressType = 'shipping'
		addressModule.isBillingAddressSameAsShipping = true
		addressModule.saveAddressToCart()
	})

	// The WhatsApp boxes. The offer is asked for while the cart loads, so the boxes are usually there
	// before the step draws rather than pushing the summary down after it.
	let whatsappOffer = $state<WhatsappOffer>({ enabled: false, marketing: false })
	let whatsappOrderUpdates = $state(false)
	let whatsappMarketing = $state(false)
	if (browser) loadWhatsappOffer().then((offer) => (whatsappOffer = offer))

	// The answers go when the shopper moves on to payment, when the phone is final: the contact phone
	// on the cart (what the order is placed with), else the one in the address form. Not awaited, so
	// a slow engine never holds up checkout; a client-side navigation does not cancel the request.
	// On one page that moment is Place order. False when the order cannot go on.
	async function saveBeforePayment(): Promise<boolean> {
		if (block) return false
		if (missingAnswer) {
			document.getElementById(questionId(missingAnswer.text))?.focus()
			return false
		}
		// The answers go with the order; the engine refuses one that leaves a required question empty.
		// The note is kept on the engine's cart (GoCommerce D345), sent only when it changed.
		const noteChanged = note.trim() !== String((cartState.cart as any)?.note ?? '')
		if (questions.length || noteChanged) {
			const kept = questions.length
				? Object.fromEntries(questions.map((q) => [q.text, String(answers[q.text] ?? '').trim()]))
				: undefined
			try {
				cartState.cart = await cartService.updateCart2({
					cartId: cartState.cart?.id,
					...(kept ? { answers: kept } : {}),
					...(noteChanged ? { note: note.trim() } : {})
				})
			} catch (e) {
				toast.error(e instanceof Error ? e.message : 'Could not save your answers. Please try again.')
				if (noteChanged) {
					noteOpen = true
					await tick()
					document.getElementById('checkout-note')?.focus()
				}
				return false
			}
		}
		if (whatsappOffer.enabled) {
			void saveWhatsappConsent({
				cartId: cartState.cart?.id,
				phone: cartState.cart?.phone || addressModule.currentAddress?.phone || cartState.cart?.shippingAddress?.phone,
				orderUpdates: whatsappOrderUpdates,
				marketing: whatsappOffer.marketing && whatsappMarketing
			})
		}
		return true
	}

	async function proceedToPayment() {
		if (await saveBeforePayment()) await addressModule.handleProceedToPayment()
	}

	// What one page shows once the order has somewhere to go: the same facts the payment step needs.
	const payReady = $derived(!!pay && isEmailOk && isPhoneOk && !!cartState.cart?.shippingAddress && !addressModule.editAddress)
	// Core checks the billing address when the address step moves on; one page has no such moment.
	const placeBlocker = $derived(
		continueBlocker ||
			(!addressModule.isBillingAddressSameAsShipping && !cartState.cart?.billingAddress?.address_1 ? 'Add a billing address to continue.' : '')
	)
	async function placeOnePage() {
		// Leaving an address field to tap Place order starts a save of what was just typed; the order
		// waits for it, so it goes with the address on screen. ponytail: an edit that leaves the form
		// incomplete is not saved, and the order keeps the last complete address.
		await guestSave?.catch(() => {})
		if (pay && quote && (await saveBeforePayment())) await placeOrder(pay, quote)
	}

	const questionId = (text: string) => `checkout-question-${questions.findIndex((q) => q.text === text)}`

	// Why the guest's address is saved before the order rather than with it: the engine's cart needs
	// it before it can quote delivery (rates, free delivery, tax by state), offer COD and list the
	// payment methods, all of which one page draws below the form. So the save stays, but on one page
	// it happens by itself once the form is complete (`autosave`), with no Save button.
	let guestSave: Promise<void> | null = null
	function handleGuestSubmit(address: any, opts?: { auto?: boolean }) {
		guestSave = saveGuest(address, !!opts?.auto)
		return guestSave
	}

	async function saveGuest(address: any, auto: boolean) {
		try {
			loadingForGuestCheckout = true

			await cartState.updateEmail({ email: address.email, phone: address.phone })
			// saveAddressToCart (not handleFormSave) so the save is actually awaited.
			await addressModule.saveAddressToCart()
			if (!cartState.cart.shippingAddress) {
				// A stale auth session (connect.sid) makes the API stamp user_id=0 on the
				// address insert and 500. Guests don't need that session — drop it and retry.
				await authService.logout().catch(() => {})
				await addressModule.saveAddressToCart()
			}
			// On one page, delivery and payment appear below once the address is saved.
			if (!onePage && !auto && isPhoneOk && isEmailOk && cartState.cart.shippingAddress && !addressModule.editAddress) {
				await proceedToPayment()
			}
		} finally {
			loadingForGuestCheckout = false
		}
	}
</script>

<svelte:head>
	<title>{onePage ? 'Checkout' : 'Address'} - {page?.data?.store?.name || ''}</title>
</svelte:head>

<div class="min-h-screen py-4 sm:py-8">
	<div class="container mx-auto px-4">
		<CheckoutHeader step={2} />

		<!-- Same as the cart step: the progress indicator is a control, not the page heading. -->
		<h1 class="sr-only">{onePage ? 'Checkout' : detailsOnly ? 'Your details' : 'Delivery address'}</h1>
		<!-- <div class="mb-8 flex justify-between lg:px-4 items-center">
		  <div>
				<p class="font-semibold tracking-tight text-xl">My addresses</p>
			</div>
			<Button variant="link" onclick={() => {
				goto("/checkout/cart")
			}} >
				Back to cart
			</Button>
		</div> -->

		{#await cartState.hasLoaded}
			<!-- The shape of the page that is coming, not a spinner in an empty region. This step used
			     to render a single small spinner for around two and a half seconds, so the checkout
			     read as a blank page between the step indicator and the footer at the exact moment a
			     shopper is deciding whether to trust it. -->
			<div class="grid gap-8 lg:grid-cols-[1fr_400px]" aria-busy="true" aria-label="Loading checkout">
				<div class="min-w-0 space-y-6">
					<Skeleton class="h-24 w-full rounded-lg" />
					<div class="space-y-3 rounded-lg border p-6">
						<Skeleton class="h-4 w-40" />
						<div class="grid gap-3 sm:grid-cols-2">
							{#each Array(6) as _}
								<Skeleton class="h-11 w-full rounded-md" />
							{/each}
						</div>
						<Skeleton class="h-11 w-40 rounded-md" />
					</div>
				</div>
				<div class="space-y-3 rounded-lg border p-6">
					<Skeleton class="h-4 w-32" />
					{#each Array(4) as _}
						<Skeleton class="h-4 w-full" />
					{/each}
					<Skeleton class="mt-4 h-11 w-full rounded-md" />
				</div>
			</div>
		{:then}
			{#if addressModule.noItemsChecked && cartState?.cart?.lineItems?.length > 0}
				<div class="flex h-96 flex-col items-center justify-center gap-3">
					<p class="text-xl text-muted-foreground">You must select at least one item in cart for checkout</p>
					<Button variant="outline" href={appendOneTimeCartId('/checkout/cart')}>Go back to cart</Button>
				</div>
			{:else if cartState?.cart?.lineItems?.length === 0 && !cartState?.isUpdatingCart}
				<div class="flex h-96 flex-col items-center justify-center gap-3">
					<p class="text-xl text-muted-foreground">Your cart is empty</p>
					<Button variant="outline" href="/">Continue shopping</Button>
				</div>
			{:else}
				<div class="grid gap-4 sm:gap-8 lg:grid-cols-[1fr_400px]">
					<!-- Left Column. `min-w-0`: a grid item's default `min-width: auto` lets a wide
					     min-content child (a nowrap button, a long token) stretch the column past the
					     viewport, which scrolls the whole page sideways on a phone. -->
					<div class="min-w-0 space-y-6">
						<!-- Contact Details -->
						{#await userState.hasLoaded then _}
							<!-- A plain line, not a highlighted banner (merchant request, 2026-11-28): a guest just
							     fills the form, and anyone with an account has the way in. -->
							{#if !userState.user?.userId && guestsAllowed}
								<p class="text-sm text-muted-foreground" data-testid="checkout-login-link">
									<!-- before: is an invisible 44px tap area; the link keeps its one-line size. -->
									Already have an account?
									<button
										type="button"
										class="relative rounded-sm before:absolute before:-inset-x-2 before:-inset-y-3 before:content-[''] font-semibold text-foreground underline underline-offset-4 transition-[color,opacity] duration-fast hover:text-primary active:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
										onclick={() => showAuthModal('login')}
									>
										Log in
									</button>
								</p>
							{/if}
						{/await}
						<!-- Logged-in shoppers only. The guest form below already collects email and phone —
						     `handleGuestSubmit` pushes both onto the cart before saving the address — so asking
						     for them in a separate Contact Details step first made guests fill two forms with
						     the same fields. -->
						{#if !pickup && !isGuestCheckout && (addressModule.isPhoneRequired || addressModule.isEmailRequired)}
							<div class="overflow-hidden rounded-lg border border-border bg-background">
								<div class="flex items-center justify-between border-b border-border px-5 py-4">
									<div class="flex items-center space-x-3">
										<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">Contact details</h2>
									</div>
									{#if cartState.cart.email && !addressModule.editEmail && !userState.user?.userId}
										<Button onclick={addressModule.handleEditEmail} variant="ghost" size="sm" class="h-8">
											<Pencil class="mr-1.5 h-3 w-3" />
											<span>Edit</span>
										</Button>
									{/if}
								</div>

								{#if isEmailOk && isPhoneOk && !addressModule.editEmail}
									<div class="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 sm:gap-6 sm:p-6">
										<div class="flex flex-col gap-1">
											<p class="text-[10px] font-bold tracking-tighter text-muted-foreground">Email address</p>
											<p class="text-sm font-medium text-foreground">{cartState.cart.email}</p>
										</div>
										<div class="flex flex-col gap-1">
											<p class="text-[10px] font-bold tracking-tighter text-muted-foreground">Phone number</p>
											<p class="text-sm font-medium text-foreground">{cartState.cart.phone}</p>
										</div>
									</div>
								{:else if !isEmailOk || !isPhoneOk || addressModule.editEmail}
									<form class="space-y-4 p-5" onsubmit={saveContactInfo}>
										<div class="space-y-1">
											<label for="checkout-email" class="block text-sm font-medium text-foreground">
												Email address {#if !addressModule.isEmailRequired}<span class="text-muted-foreground">(optional)</span>{/if}
											</label>
											<Textbox
												id="checkout-email"
												type="email"
												autocomplete="email"
												bind:value={addressModule.email}
												required={addressModule.isEmailRequired}
												class="w-full"
												schema={schemas.email}
												placeholder="your@email.com"
											/>
											<p class="mt-1 text-xs text-muted-foreground">We'll send order confirmation to this email</p>
										</div>
										<div class="space-y-1">
											<label for="checkout-phone" class="block text-sm font-medium text-foreground">
												Phone number {#if !addressModule.isPhoneRequired}<span class="text-muted-foreground">(optional)</span>{/if}
											</label>
											<Textbox
												id="checkout-phone"
												type="tel"
												autocomplete="tel"
												bind:value={addressModule.phone}
												required={addressModule.isPhoneRequired}
												class="w-full"
												schema={schemas.phone}
												placeholder="XXXXXXXXXX"
											/>
											<p class="mt-1 text-xs text-muted-foreground">For delivery updates</p>
										</div>
										<div class="flex justify-end space-x-3 pt-2">
											{#if cartState.cart.email}
												<Button variant="outline" onclick={() => (addressModule.editEmail = false)} type="button">Cancel</Button>
											{/if}
											<Button type="submit" disabled={cartState.isUpdatingCart} class="min-w-[120px]">
												{#if cartState.isUpdatingCart}
													<Spinner label="Saving contact details" />
												{:else}
													Save contact
												{/if}
											</Button>
										</div>
									</form>
								{/if}
							</div>
						{/if}
						<!-- Shipping Address. Guests reach this straight away: their email and phone are fields
						     of this form, so gating it on `isEmailOk && isPhoneOk` would hide the only place
						     they can be entered. -->
						{#if plugins?.pickup?.active}
							<FulfilmentChoice address={plugins.pickup.address} />
						{/if}
						{#if pickup}
							<div class="rounded-lg border border-border bg-background p-4 sm:p-6">
								<div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
									<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">Your details</h2>
									{#if isGuestCheckout}
										<Button variant="link" onclick={() => showAuthModal('login')} class="h-auto self-start whitespace-normal p-0 text-left sm:self-auto">
											Login to fill these in
										</Button>
									{/if}
								</div>
								<AddressForm
									bind:address={addressModule.currentAddress}
									isLoading={loadingForGuestCheckout}
									onsave={handleGuestSubmit}
									autosave={onePage}
									pickup
								/>
							</div>
						{:else if isGuestCheckout || (isEmailOk && isPhoneOk)}
							<div class="overflow-hidden rounded-lg border border-border bg-background">
								{#if isGuestCheckout}
									<!-- Guest checkout: inline address form, no login required -->
									<div class="p-4 sm:p-6">
										<div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
											<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">
												{detailsOnly ? 'Your details' : 'Delivery address'}
											</h2>
											<Button variant="link" onclick={() => showAuthModal('login')} class="h-auto whitespace-normal p-0 text-left">
												{detailsOnly ? 'Login to fill these in' : 'Login to view your saved addresses'}
											</Button>
										</div>
										{#if detailsOnly}
											<p class="mb-4 text-sm text-muted-foreground">
												Nothing is posted to you. Your state is used for the tax on your invoice.
											</p>
										{/if}
										<AddressForm
											bind:address={addressModule.currentAddress}
											isLoading={loadingForGuestCheckout}
											onsave={handleGuestSubmit}
											autosave={onePage}
											{detailsOnly}
										/>
									</div>
								{:else if cartState.cart.shippingAddress}
									<div class="">
										<div class="flex items-center justify-between border-b border-border px-5 py-4">
											<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">Delivery address</h2>
											{#if !addressModule.loadingForSaveToCart}
												<Button onclick={addressModule.handleAddressChangeClick} variant="ghost" class="h-8">Change</Button>
											{/if}
										</div>
										{#if addressModule.loadingForSaveToCart && addressModule.currentAddressType == 'shipping'}
											<div class="p-4 sm:p-6">
												<Skeleton class="h-[100px] w-full rounded-lg" />
											</div>
										{:else}
											<div class="p-4 sm:p-6">
												<div class="mb-4 flex items-center">
													<MapPin class="mr-2 h-4 w-4 text-primary" />
													<h3 class="text-sm font-bold tracking-tight text-foreground">
														{cartState.cart.shippingAddress?.firstName}
														{cartState.cart.shippingAddress?.lastName}
													</h3>
												</div>
												<div class="space-y-1 text-sm leading-relaxed text-muted-foreground">
													<p>{cartState.cart.shippingAddress?.address_1}</p>
													{#if cartState.cart.shippingAddress?.address_2}
														<p>{cartState.cart.shippingAddress?.address_2}</p>
													{/if}
													<p>
														{cartState.cart.shippingAddress?.city}, {cartState.cart.shippingAddress?.state}
													</p>
													<p>
														{cartState.cart.shippingAddress?.countryCode}
														{cartState.cart.shippingAddress?.zip}
													</p>
													<p class="mt-4 border-border pt-4 font-medium">
														<span class="mr-2 text-[10px] font-bold tracking-tighter text-muted-foreground">Phone</span>
														{cartState.cart.shippingAddress?.phone}
													</p>
												</div>
											</div>
										{/if}
									</div>
								{:else if detailsOnly}
									<div class="p-4 sm:p-6">
										<h2 class="mb-2 text-base font-bold text-foreground" style="font-family: var(--font-body);">Your details</h2>
										<p class="mb-4 text-sm text-muted-foreground">
											Nothing is posted to you. Your state is used for the tax on your invoice.
										</p>
										<AddressForm
											bind:address={addressModule.currentAddress}
											isLoading={loadingForGuestCheckout}
											onsave={handleGuestSubmit}
											autosave={onePage}
											detailsOnly
										/>
									</div>
								{:else}
									<div class="p-4 sm:p-6">
										<div class="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
											<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">Shipping address</h2>

											{#if !userState?.user?.role}
												<Button variant="link" onclick={() => showAuthModal('login')} class="h-auto p-0">Login to view saved addresses</Button>
											{/if}
										</div>
										<form class="">
											{#if addressModule.loadingForSaveToCart && addressModule.currentAddressType == 'shipping'}
												<Skeleton class="h-[100px] w-full rounded-lg" />
											{:else}
												<div
													class="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-background py-8 text-center"
												>
													<p class="mb-6 text-sm text-muted-foreground">No shipping address selected</p>
													<Button type="button" variant="default" class="px-8" onclick={addressModule.handleAddNewAddress}>Add new address</Button>
												</div>
											{/if}
										</form>
									</div>
								{/if}
							</div>

							{#if !addressModule.isBillingAddressSameAsShipping}
								<div class="overflow-hidden rounded-lg border border-border bg-background">
									<div class="">
										<div class="flex items-center justify-between border-b border-border px-5 py-4">
											<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">Billing address</h2>
											{#if !addressModule.loadingForSaveToCart}
												<Button onclick={addressModule.handleBilingAddOrChangeClick} variant="ghost" class="h-8">
													{#if cartState.cart.billingAddress?.address_1}
														Change
													{:else}
														Add address
													{/if}
												</Button>
											{/if}
										</div>
										{#if addressModule.loadingForSaveToCart && addressModule.currentAddressType == 'billing'}
											<div class="p-4 sm:p-6">
												<Skeleton class="h-[100px] w-full rounded-lg" />
											</div>
										{:else if cartState.cart?.billingAddress?.address_1}
											<div class="p-4 sm:p-6">
												<div class="mb-4 flex items-center">
													<MapPin class="mr-2 h-4 w-4 text-primary" />
													<h3 class="text-sm font-bold tracking-tight text-foreground">
														{cartState.cart.billingAddress?.firstName}
														{cartState.cart.billingAddress?.lastName}
													</h3>
												</div>
												<div class="space-y-1 text-sm leading-relaxed text-muted-foreground">
													<p>{cartState.cart.billingAddress?.address_1}</p>
													{#if cartState.cart.billingAddress?.address_2}
														<p>{cartState.cart.billingAddress?.address_2}</p>
													{/if}
													<p>{cartState.cart.billingAddress?.city}, {cartState.cart.billingAddress?.state}</p>
													<p>{cartState.cart.billingAddress?.countryCode} {cartState.cart.billingAddress?.zip}</p>
													<p class="mt-4 border-t border-border pt-4 font-medium">
														<span class="mr-2 text-[10px] font-bold tracking-tighter text-muted-foreground">Phone</span>
														{cartState.cart.billingAddress?.phone}
													</p>
												</div>
											</div>
										{:else}
											<div class="bg-background p-8 text-center">
												<p class="text-sm text-muted-foreground">No billing address saved.</p>
											</div>
										{/if}
									</div>
								</div>
							{/if}
							{#if !isGuestCheckout}
								<div class="flex items-center justify-start gap-2 p-4 transition-colors hover:bg-muted/20">
									<Checkbox
										checked={addressModule.isBillingAddressSameAsShipping}
										onCheckedChange={addressModule?.handleBillingAddressSameCheck}
										id="isBillingAddressSameAsShipping"
									/>
									<label for="isBillingAddressSameAsShipping" class="cursor-pointer text-xs font-bold tracking-tight text-foreground"
										>Billing address same as shipping</label
									>
								</div>
							{/if}
						{/if}
						{#if questions.length}
							<div class="space-y-4 rounded-lg border border-border bg-background p-4 sm:p-6">
								<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">A few questions from the shop</h2>
								{#each questions as question, i (question.text)}
									<div class="flex flex-col gap-2">
										<Label for="checkout-question-{i}"
											>{question.text}{#if question.required}<span class="ml-0.5 text-destructive">*</span>{:else}<span
													class="ml-1 font-normal text-muted-foreground">(optional)</span
												>{/if}</Label
										>
										<Input
											id="checkout-question-{i}"
											bind:value={answers[question.text]}
											required={question.required}
											maxlength={500}
											class="h-11"
										/>
									</div>
								{/each}
							</div>
						{/if}
						<WhatsappOptin
							storeName={page?.data?.store?.name}
							offer={whatsappOffer}
							bind:orderUpdates={whatsappOrderUpdates}
							bind:marketing={whatsappMarketing}
						/>
						{#if payReady && pay && quote}
							<div in:fly={{ y: 8 }}>
								<Payment part="main" paymentModule={pay} {quote} />
							</div>
						{:else if onePage}
							<!-- The rest of the page, named before it can be filled, so a shopper sees the whole
							     checkout at once rather than wondering what follows the address. -->
							<section class="rounded-lg border border-dashed border-border p-4 sm:p-6" aria-labelledby="checkout-pay-later">
								<h2 id="checkout-pay-later" class="text-base font-bold text-muted-foreground" style="font-family: var(--font-body);">
									Delivery and payment
								</h2>
								<p class="mt-1 text-sm text-muted-foreground">
									{pickup || detailsOnly ? 'Add your details' : 'Add your address'} to choose how it reaches you and how to pay.
								</p>
							</section>
						{/if}
						<!-- After delivery and payment, and folded away until asked for (merchant request,
						     2026-11-28): most orders carry no note. A note already on the cart opens it. -->
						<div class="rounded-lg border border-border bg-background">
							<button
								type="button"
								class="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg px-4 py-3 text-left text-sm font-semibold text-foreground transition-colors duration-fast hover:bg-muted/40 active:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-6"
								aria-expanded={noteOpen}
								aria-controls="checkout-note-panel"
								onclick={() => (noteOpen = !noteOpen)}
							>
								<span>
									Add a note for the order<span class="ml-1 font-normal text-muted-foreground">(optional)</span>
								</span>
								<ChevronDown
									class="size-4 shrink-0 text-muted-foreground transition-transform duration-panel ease-standard motion-reduce:transition-none {noteOpen
										? 'rotate-180'
										: ''}"
									aria-hidden="true"
								/>
							</button>
							{#if noteOpen}
								<div id="checkout-note-panel" class="flex flex-col gap-2 px-4 pb-4 sm:px-6 sm:pb-6" transition:slide>
									<Label for="checkout-note" class="sr-only">Note for the order</Label>
									<p id="checkout-note-help" class="text-sm text-muted-foreground">
										Gift message, GSTIN, landmark or delivery instructions
									</p>
									<Textarea
										id="checkout-note"
										bind:value={note}
										rows={3}
										maxlength={NOTE_MAX}
										aria-describedby="checkout-note-help checkout-note-count"
										class="resize-y transition-[border-color,box-shadow] duration-200 motion-reduce:transition-none"
									/>
									<p
										id="checkout-note-count"
										class="self-end text-xs tabular-nums transition-colors duration-200 {note.length >= NOTE_MAX
											? 'text-destructive'
											: 'text-muted-foreground'}"
									>
										{note.length}/{NOTE_MAX}
									</p>
								</div>
							{/if}
						</div>
					</div>

					<!-- Right Column - Order Summary -->
					{#if payReady && pay && quote}
						<div class="flex flex-col gap-3" in:fly={{ y: 8 }}>
							<OrderBlockNotice {block} currency={page?.data?.store?.currency?.code} />
							<Payment part="aside" paymentModule={pay} {quote} onplace={placeOnePage} {placeBlocker} />
						</div>
					{:else}
					<div class="space-y-4">
						<div class="checkout-summary space-y-4 rounded-lg border border-border bg-background p-6">
							<div class="mb-6 flex flex-col gap-1">
								<h2 class="text-base font-bold text-foreground" style="font-family: var(--font-body);">Price summary</h2>
								<div class="h-1 w-12 bg-primary-ink"></div>
							</div>
							{#if addressModule.loadingForCart}
								<PriceSummary loading />
							{:else}
								<div class="space-y-4">
									<PriceSummary
										subtotal={cartState.cart.subtotal}
										discount={cartState.cart.discountAmount}
										shipping={cartState.cart.shippingCharges}
										tax={cartState.cart.tax}
										total={cartState.cart.total}
										currencyCode={page?.data?.store?.currency?.code}
										{shippingResolved}
										{pickup}
										{freeDelivery}
										{taxPending}
									/>

									<OrderBlockNotice {block} currency={page?.data?.store?.currency?.code} />

									{#if addressModule.showError}
										<div class="mt-4 rounded-radius border border-destructive/40 bg-destructive/5 p-3 text-sm font-medium text-destructive">
											{addressModule.errorMessage}
										</div>
									{/if}

									<div class="mt-6 flex items-center justify-center gap-2 rounded-radius border border-border bg-background px-4 py-3">
										<LockKeyhole class="h-3.5 w-3.5 text-muted-foreground" />
										<p class="text-[10px] font-bold text-muted-foreground">Secure 256-bit encryption</p>
									</div>

									{#if !addressModule.showAddressList && !addressModule.showAddressForm}
										{#if fillingGuestAddress}
											<!-- Named for what it does. The in-form control saves; this one saves and moves the
											     order on, so the two full-width buttons on the step no longer carry the same
											     label in the same weight (UX-081). -->
											<CheckoutButton
												text="Save & continue"
												onclick={submitAddressForm}
												loading={loadingForGuestCheckout}
												total={formatPrice(cartState.cart.total, page?.data?.store?.currency?.code)}
												totalLabel={barLabel}
											/>
										{:else if onePage}
											<!-- Nothing to pay with yet; the one forward action is named for where it ends. -->
											{#if placeBlocker}
												<p class="text-sm text-muted-foreground">{placeBlocker}</p>
											{/if}
											<CheckoutButton
												text="Place order"
												onclick={() => {}}
												disabled
												total={formatPrice(cartState.cart.total, page?.data?.store?.currency?.code)}
												totalLabel={barLabel}
											/>
										{:else}
											{#if continueBlocker}
												<p class="text-sm text-muted-foreground">{continueBlocker}</p>
											{/if}
											<CheckoutButton
												text="Continue to payment"
												disabled={!!continueBlocker}
												onclick={proceedToPayment}
												loading={addressModule.loadingForCheckout}
												total={formatPrice(cartState.cart.total, page?.data?.store?.currency?.code)}
												totalLabel={barLabel}
											/>
										{/if}
									{/if}
								</div>
							{/if}
						</div>

						<OrderTrustBadges />
					</div>
					{/if}
				</div>
			{/if}
		{/await}
	</div>
</div>

<AddressListModal
	bind:show={addressModule.showAddressList}
	addresses={addressModule.addresses}
	paginateAddress={addressModule.paginateAddress}
	onaddnew={addressModule.handleAddNewAddressFromModal}
	onedit={addressModule.handleEditAddress}
	onselect={addressModule.handleSelectAddress}
	ondelete={deleteAddress}
/>

<!-- Shipping & Biling address -->
<AddressFormModal
	bind:show={addressModule.showAddressForm}
	bind:address={addressModule.currentAddress}
	isEdit={addressModule.isEditingAddress}
	onback={addressModule.handleFormBack}
	onclose={addressModule.handleFormClose}
	onsave={addressModule.handleFormSave}
	ondelete={deleteAddress}
/>
