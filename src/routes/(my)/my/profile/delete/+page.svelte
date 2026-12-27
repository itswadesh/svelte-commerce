<script lang="ts">
	import { onMount, tick } from 'svelte'
	import { page } from '$app/state'
	import { goto } from '$app/navigation'
	import { toast } from 'svelte-sonner'
	import { Button } from '$lib/components/ui/button'
	import Input from '$lib/components/form/textbox.svelte'
	import * as InputOTP from '$lib/components/ui/input-otp/index.js'
	import PolicyLink from '$lib/components/common/policy-link.svelte'
	import { isCmsPageResolvable } from '$lib/components/common/cms-pages.js'
	import { userService } from '$lib/core/services/index.js'
	import { getUserState } from '$lib/core/stores/index.js'
	import { fly, fade } from '$lib/motion'
	import { CheckCircle, Loader, Trash2 } from '@lucide/svelte'
	import DownloadMyData from '$lib/components/account/download-my-data.svelte'
	import { closeAccountRefusal, selfServiceAccounts } from '$lib/components/account/self-service'
	import { codeBoxes, codeComplete, codeLengthFrom, codeLockedMessage } from '$lib/utils/code-length'

	// A shopper closes their own account where the backend can do it: the connector has
	// exportMyData() and a deleteUser() that takes a password or a code (GoCommerce connector
	// 0.121). Any other backend keeps the page it had: email the store, or use the contact page.
	// That line stays below the form either way, for a shopper who would rather ask.
	const store = $derived(page?.data?.store)
	const email = $derived(String(store?.contact?.email || store?.businessEmail || '').trim())
	// Dropping the sentence rather than the link: "Please review our Privacy Policy" with the name
	// sitting there unclickable is an instruction the shopper cannot follow.
	const privacyOk = $derived(isCmsPageResolvable('/privacy-policy', page.data?.cmsPages ?? []))
	const selfService = selfServiceAccounts(userService)
	const userState = getUserState()

	let me = $state<{ hasPassword?: boolean; email?: string } | null>(null)
	let loaded = $state(false)
	let password = $state('')
	let code = $state('')
	let codeSentTo = $state('')
	// The digits the engine said the code has; null until it says (see code-length.ts).
	let codeLength = $state<number | null>(null)
	const boxes = $derived(codeBoxes(codeLength))
	let busy = $state(false)
	let error = $state('')
	let openOrders = $state<string[]>([])
	let needsEmail = $state(false)
	let emailSent = $state(false)
	let closed = $state(false)

	const usesCode = $derived(me?.hasPassword === false)
	const ready = $derived(usesCode ? codeComplete(code, codeLength) : password.length > 0)
	// Until the account is read, and when it cannot be (signed out), the email line is the page.
	const showForm = $derived(selfService && (!loaded || !!me))

	onMount(async () => {
		if (!selfService) return
		try {
			me = await userService.getMe()
		} catch {
			me = null
		} finally {
			loaded = true
		}
	})

	const say = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback

	// The code boxes are one input inside InputOTP; it is found by its wrapper.
	let codeBox = $state<HTMLElement | null>(null)
	async function focusCode() {
		await tick()
		codeBox?.querySelector('input')?.focus()
	}

	async function sendCode() {
		if (busy) return
		busy = true
		error = ''
		try {
			const r = await userService.requestDeleteCode()
			codeLength = codeLengthFrom(r)
			codeSentTo = r?.phone || 'your phone'
			code = ''
		} catch (e) {
			error = codeLockedMessage(e) ?? say(e, 'The code could not be sent. Please try again.')
		} finally {
			busy = false
		}
		// After busy clears: the boxes are disabled while it is set, and a disabled input takes no focus.
		if (codeSentTo && !error) await focusCode()
	}

	async function sendConfirmation() {
		if (busy) return
		busy = true
		try {
			await userService.requestEmailVerification()
			emailSent = true
		} catch (e) {
			error = say(e, 'The link could not be sent. Please try again.')
		} finally {
			busy = false
		}
	}

	async function closeAccount(e: Event) {
		e.preventDefault()
		if (busy || !ready) return
		busy = true
		error = ''
		openOrders = []
		needsEmail = false
		emailSent = false
		try {
			await userService.deleteUser(usesCode ? { code } : { password })
		} catch (err) {
			const refusal = closeAccountRefusal(err)
			openOrders = refusal.openOrders
			needsEmail = refusal.needsEmail
			error = codeLockedMessage(err) ?? refusal.message
			busy = false
			if (usesCode && (err as { code?: string })?.code === 'invalid_code') {
				code = ''
				await focusCode()
			}
			return
		}
		closed = true
		busy = false
		// Signed out the way the menu signs out (userState.logout: the token, the me cookie and the
		// cart id go; the engine's own logout answers 401 now and is ignored), then home with the
		// layout read again as a guest's, so members-only prices and the account menu go too. Not
		// logout() itself, which ends on the sign-in prompt; and not staying here, because this
		// page's layout sends a signed-out visitor to sign in once it is read again.
		try {
			userState.user = await userService.logout()
		} catch {
			userState.user = null
		}
		toast.success(closedMessage, { duration: 8000 })
		await goto('/', { replaceState: true, invalidateAll: true })
	}

	const closedMessage = 'Your account is closed. Your orders stay with the store for its accounts, without your name, email, phone or street address.'

	const link = 'font-semibold text-primary underline underline-offset-4 transition-opacity duration-200 hover:opacity-70'
</script>

<svelte:head>
	<title>Close your account | {store?.name || 'Svelte Commerce'}</title>
</svelte:head>

<div class="mx-auto max-w-3xl py-8 md:py-12">
	<h1 class="page-heading">Close your account</h1>

	{#if closed}
		<div in:fly={{ y: 12 }} class="mt-8 rounded-md border bg-card p-6 md:p-8" role="status" data-testid="account-closed">
			<div class="flex items-start gap-3">
				<CheckCircle class="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
				<div>
					<p class="text-base font-semibold text-foreground">Your account is closed.</p>
					<p class="mt-2 text-sm leading-relaxed text-muted-foreground">
						You have been signed out. Your orders stay with the store for its accounts, without your name, email, phone or street address.
					</p>
					<a href="/" class="{link} mt-4 inline-block">Back to the shop</a>
				</div>
			</div>
		</div>
	{:else if showForm}
		<div class="mt-8 space-y-6">
			<section class="rounded-md border bg-card p-6 md:p-8" aria-labelledby="what-goes">
				<h2 id="what-goes" class="text-lg font-bold text-foreground">What closing your account does</h2>
				<ul class="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-foreground">
					<li>Removes your account and signs you out everywhere.</li>
					<li>Removes your saved addresses, your bag, your wishlist and your reviews.</li>
					<li>Removes your newsletter sign-up and any consent you gave to messages from the store.</li>
					<li>
						Keeps your orders, because the store needs them for its accounts and tax records. They no longer show your name, email, phone or street
						address. The state and country stay, because they decide the tax.
					</li>
				</ul>
				<p class="mt-4 text-sm font-semibold text-destructive">This cannot be undone.</p>
				<div class="mt-6 border-t pt-6">
					<p class="mb-3 text-sm text-muted-foreground">You may want a copy of your data first.</p>
					<DownloadMyData />
				</div>
			</section>

			<form
				class="rounded-md border border-destructive/30 bg-card p-6 md:p-8"
				onsubmit={closeAccount}
				aria-labelledby="confirm-close"
				data-testid="close-account-form"
			>
				<h2 id="confirm-close" class="text-lg font-bold text-foreground">Confirm it is you</h2>
				{#if !loaded}
					<div class="mt-4 h-12 w-full animate-pulse rounded-md bg-muted motion-reduce:animate-none" aria-hidden="true"></div>
				{:else if usesCode}
					<p class="mt-2 text-sm text-muted-foreground">We will text a code to the phone you sign in with.</p>
					{#if codeSentTo}
						<div in:fade class="mt-4 space-y-3" bind:this={codeBox}>
							<p class="text-sm text-foreground" role="status">Enter the {boxes}-digit code we sent to {codeSentTo}.</p>
							<InputOTP.Root aria-label="{boxes}-digit code" maxlength={boxes} pattern="\d*" bind:value={code} disabled={busy}>
								{#snippet children({ cells })}
									<InputOTP.Group class="gap-2">
										{#each cells as cell}
											<InputOTP.Slot
												{cell}
												class="h-12 w-11 rounded-radius border bg-background text-lg font-semibold transition-colors {cell.isActive
													? 'border-primary ring-2 ring-ring/35'
													: ''}"
											/>
										{/each}
									</InputOTP.Group>
								{/snippet}
							</InputOTP.Root>
							<button
								type="button"
								class="min-h-11 text-sm underline transition-opacity duration-200 hover:opacity-70"
								disabled={busy}
								onclick={sendCode}
							>
								Send a new code
							</button>
						</div>
					{:else}
						<Button type="button" variant="outline" class="mt-4 h-12 px-6" disabled={busy} onclick={sendCode}>
							{#if busy}<Loader class="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{/if}
							Text me a code
						</Button>
					{/if}
				{:else}
					<div class="mt-4">
						<Input
							id="close-password"
							type="password"
							name="password"
							label="Your password"
							autocomplete="current-password"
							bind:value={password}
							class="h-12"
							required
						/>
					</div>
				{/if}

				{#if error}
					<div
						in:fade
						class="mt-4 rounded-md border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
						role="alert"
						data-testid="close-account-error"
					>
						<p>{error}</p>
						{#if openOrders.length}
							<ul class="mt-2 list-disc pl-5">
								{#each openOrders as number (number)}
									<li>{number}</li>
								{/each}
							</ul>
							<a href="/my/orders" class="{link} mt-2 inline-block">See your orders</a>
						{/if}
						{#if needsEmail}
							{#if emailSent}
								<p class="mt-2 text-foreground" role="status">We sent a confirmation link to {me?.email}. Open it, then come back here.</p>
							{:else}
								<button
									type="button"
									class="mt-2 min-h-11 font-semibold underline underline-offset-4 transition-opacity duration-200 hover:opacity-70"
									disabled={busy}
									onclick={sendConfirmation}
								>
									Send me a confirmation link
								</button>
							{/if}
						{/if}
					</div>
				{/if}

				<Button
					type="submit"
					variant="destructive"
					class="mt-6 h-12 w-full px-6 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 sm:w-auto"
					disabled={busy || !ready}
					data-testid="close-account"
				>
					{#if busy}
						<Loader class="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
						Closing…
					{:else}
						<Trash2 class="mr-2 h-4 w-4" aria-hidden="true" />
						Close my account
					{/if}
				</Button>
			</form>
		</div>
	{/if}

	{#if !closed}
		<div class="mt-6 rounded-md border bg-card p-6 md:p-8">
			<p class="text-base leading-relaxed text-foreground" data-testid="account-closure">
				{showForm ? 'Rather ask the store? You can' : 'To close your account,'}
				{#if email}
					email the store at <a href="mailto:{email}" class="{link} break-all">{email}</a>, or use the
				{:else}
					use the
				{/if}
				<a href="/contact-us" class={link}>contact page</a>.
			</p>
			{#if privacyOk}
				<p class="mt-4 text-sm leading-relaxed text-muted-foreground">
					How the store handles your details is set out in its
					<PolicyLink href="/privacy-policy" class={link}>Privacy Policy</PolicyLink>.
				</p>
			{/if}
		</div>
	{/if}
</div>
