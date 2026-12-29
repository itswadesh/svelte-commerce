<script lang="ts">
	import { getImageCDNUrl } from '$lib/core/utils/image-cdn'
	import PolicyLink from '$lib/components/common/policy-link.svelte'
	import PrivacyNotice from '$lib/components/common/privacy-notice.svelte'
	import { isCmsPageResolvable } from '$lib/components/common/cms-pages.js'
	import { ArrowLeft, Check, LoaderIcon, X, Phone, Mail } from '@lucide/svelte'
	import * as InputOTP from '$lib/components/ui/input-otp/index.js'
	import Button from '$lib/components/ui/button/button.svelte'
	import { env } from '$env/dynamic/public'
	import Textbox from '$lib/components/form/textbox.svelte'
	import Modal from '../common/modal.svelte'
	import { page } from '$app/state'
	import { goto } from '$app/navigation'
	import { dev } from '$app/environment'
	import AuthButton from '$lib/components/auth/auth-button.svelte'
	import { LoginModule, loginModuleSchema as schemas } from '$lib/core/composables/index.js'
	import { z } from 'zod'
	import { toast } from '@misiki/kitcommerce-core'
	import { authService, profileService } from '$lib/core/services/index.js'
	import type { User } from '$lib/core/types'

	// What the dev-mode OTP patches below read from the arguments they wrap.
	type OtpArgs = { phone?: string; otp?: string }
	import { fly } from '$lib/motion'
	import { withDialCode } from '$lib/utils/phone-number'
	import { takesSellerApplications } from '$lib/utils/sellers'
	import { codeBoxes, codeComplete, codeFilled, codeLengthFrom, codeLockedMessage, isCodeShape } from '$lib/utils/code-length'

	let { show = $bindable(false), manageHistory = true } = $props()

	const customPhoneSchema = z.string().refine((val) => schemas.phone.safeParse(val.replace(/\s+/g, '')).success, 'Please enter a valid phone number')

	const loginModule = new LoginModule()
	const userState = loginModule.userState
	let resendSeconds = $state(0)
	let otpCooldownStarted = $state(false)
	// The digits the engine said the code has; null until it says (see code-length.ts).
	let codeLength = $state<number | null>(null)
	const boxes = $derived(codeBoxes(codeLength))
	let resendTimer: ReturnType<typeof setInterval> | undefined

	const recipient = $derived(
		loginModule.identifier.length > 4
			? `${loginModule.identifier.slice(0, Math.min(4, loginModule.identifier.length - 4))}${'•'.repeat(4)}${loginModule.identifier.slice(-2)}`
			: loginModule.identifier
	)
	const loginPrompt = $derived(loginModule.isPhoneNumber ? 'We will text you a code to sign in.' : 'Enter your email and password.')

	// The old markup branched on `identifier.length === 0` before falling back to isPhoneNumber, so
	// a store locked to one login type showed its configured label only while the field was empty.
	// The store's setting does not change as the shopper types, so it wins outright when it is set.
	// Not "can this be linked?" but "can this be read?" — see the consent block in the markup.
	const termsResolvable = $derived(isCmsPageResolvable('/terms-and-conditions', page.data?.cmsPages ?? []))

	const identifierLabel = $derived(
		page.data.store?.loginType === 'PHONE'
			? 'Phone number'
			: page.data.store?.loginType === 'EMAIL'
				? 'Email address'
				: loginModule.isPhoneNumber
					? 'Phone number'
					: 'Email address'
	)

	// The engine sends a phone one code a minute (ext/identity's loginCodeGap). A shorter wait here
	// offered "Resend code" that the engine then refused with "a code was sent a moment ago".
	const RESEND_WAIT_SECONDS = 60

	// "A code was sent a moment ago": the earlier code is on its way and still works, so the
	// shopper is better on the code step, waiting out the minute, than stuck in front of a refusal.
	// The daily limit answers the same status but says "tomorrow", and stays a refusal.
	function codeAlreadySent(e: any) {
		return e?.status === 429 && e?.code === 'too_many_requests' && !/tomorrow/i.test(String(e?.message ?? ''))
	}

	function startResendCooldown() {
		resendSeconds = RESEND_WAIT_SECONDS
		if (resendTimer) clearInterval(resendTimer)
		resendTimer = setInterval(() => {
			resendSeconds = Math.max(0, resendSeconds - 1)
			if (resendSeconds === 0 && resendTimer) {
				clearInterval(resendTimer)
				resendTimer = undefined
			}
		}, 1000)
	}

	// Send code, on the phone step. What LoginModule.handleSubmit does for a phone, except that a
	// code sent a moment ago moves the shopper on to the code step instead of stopping them here.
	async function sendCode() {
		loginModule.isLoading = true
		try {
			codeLength = codeLengthFrom(await authService.getOtp({ phone: loginModule.identifier }))
		} catch (e: any) {
			if (!codeAlreadySent(e)) {
				toast.error(codeLockedMessage(e) ?? (e.message || 'Could not send the code'))
				return
			}
			toast.info(e.message)
		} finally {
			loginModule.isLoading = false
		}
		try {
			// LoginModule.handleSubmit passes the phone the same way; the type names only an email.
			await (loginModule.cartState as any)?.updateEmail({ phone: loginModule.identifier })
		} catch {
			// The cart's contact is a convenience; the sign-in goes on without it.
		}
		loginModule.step = 2
	}

	async function handleResendOtp() {
		if (resendSeconds > 0) return
		try {
			if (dev) {
				toast.success('OTP resent successfully (Dev Mode: 1111)')
				startResendCooldown()
				return
			}
			codeLength = codeLengthFrom(await authService.getOtp({ phone: loginModule.identifier }))
			triedOtp = ''
			toast.success('OTP resent successfully')
			startResendCooldown()
		} catch (e: any) {
			if (codeAlreadySent(e)) {
				toast.info(e.message)
				startResendCooldown()
				return
			}
			toast.error(codeLockedMessage(e) ?? (e.message || 'Failed to resend OTP'))
		}
	}

	$effect(() => {
		if (loginModule.step === 2 && loginModule.otpInputRef) {
			const el = loginModule.otpInputRef as HTMLElement
			const input = el.querySelector('input') as HTMLInputElement | null
			if (input) {
				input.focus()
			} else {
				el.focus()
			}
		}
	})

	$effect(() => {
		if (loginModule.step === 2 && !otpCooldownStarted) {
			otpCooldownStarted = true
			startResendCooldown()
		} else if (loginModule.step !== 2) {
			otpCooldownStarted = false
			triedOtp = ''
			// Another number may get another engine's answer; the next code says its own length.
			codeLength = null
		}
	})

	// Chrome on Android fills the code in from the text when it ends "@<this site> #<code>"
	// (the Web OTP API; the engine adds that line only for the store's own site, D124). The
	// shopper is asked once to allow it; declined, unsupported or a text without the line, the
	// boxes are typed as before. iPhones offer the code above the keyboard on their own, from
	// the boxes' autocomplete="one-time-code". Leaving the step stops listening.
	//
	// Off unless PUBLIC_WEB_OTP is "true": Chrome asks the shopper to allow it either way, and the
	// texts only carry that last line once the store's DLT template ends with it. Asked to allow
	// something that then reads nothing, a shopper is worse off than not being asked.
	const webOtp = env.PUBLIC_WEB_OTP === 'true'
	$effect(() => {
		if (!webOtp || loginModule.step !== 2 || typeof window === 'undefined' || !('OTPCredential' in window)) return
		const listening = new AbortController()
		navigator.credentials
			.get({ otp: { transport: ['sms'] }, signal: listening.signal } as CredentialRequestOptions)
			.then((credential) => {
				const code = (credential as (Credential & { code?: string }) | null)?.code
				if (isCodeShape(code) && loginModule.step === 2) loginModule.otp = code
			})
			.catch(() => {})
		return () => listening.abort()
	})

	$effect(() => {
		if (show) {
			loginModule.step = 1
			loginModule.otp = ''
			loginModule.identifier = ''
			triedOtp = ''
		}
	})

	import { onDestroy, onMount } from 'svelte'

	onMount(() => {
		if (dev) {
			// Purge any dev-session mock cookies to avoid remote API validation errors.
			// Keyed off `me`, since a real connect.sid is httpOnly and unreadable here.
			if (document.cookie.includes('dev_user')) {
				document.cookie = 'connect.sid=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
				document.cookie = 'me=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
			}

			// Monkey patch send OTP to intercept rate limit error
			const originalGetOtp = authService.getOtp
			authService.getOtp = async (args: OtpArgs) => {
				try {
					return await originalGetOtp.call(authService, args)
				} catch (err: any) {
					if (err.message?.includes('Please wait') || err.message?.includes('cooldown') || err.status === 429) {
						toast.success('Dev Mode: Rate limit bypassed. Use OTP 1111')
						loginModule.step = 2
						setTimeout(() => {
							loginModule.otpInputRef?.focus()
						}, 100)
						return { success: true, message: 'Bypassed' } as unknown as User
					}
					throw err
				}
			}

			// Monkey patch verify OTP to support 1111 bypass on rate limit failover
			const originalVerifyOtp = authService.verifyOtp
			authService.verifyOtp = async (args: OtpArgs) => {
				if (args.otp === '1111') {
					const mockUser = {
						id: 'dev_user',
						// UserState gates on me.userId, so the mock must carry one too
						userId: 'dev_user',
						phone: args.phone,
						firstName: 'Dev',
						lastName: 'User',
						role: 'user'
					}
					document.cookie = `connect.sid=dev-session; path=/; max-age=${60 * 60 * 24 * 30}`
					document.cookie = `me=${encodeURIComponent(JSON.stringify(mockUser))}; path=/; max-age=${60 * 60 * 24 * 30}`
					userState.user = mockUser as unknown as User
					show = false
					return mockUser as unknown as User
				}
				return await originalVerifyOtp.call(authService, args)
			}
		}
	})

	onDestroy(() => {
		if (resendTimer) clearInterval(resendTimer)
	})

	let triedOtp = $state('')

	// Phone first, the way bewakoof signs in: one number, one code, and then the shopper is back where
	// they were. A returning shopper is signed straight in. A new one is asked once, on one short
	// step, for a name (email optional), and the account opens on Continue.
	//
	// On a store that takes both ways, the engine opens no account for a new phone until told to
	// (D123), so a shopper who signed up by email can still add the phone to that account instead of
	// getting a second one. That used to be a question put to every new shopper ("Already have an
	// account?", sign in with email or sign up), which read as being asked to sign up all over again.
	// It is now a link on the name step, for the few it concerns.
	const asksIfNew = $derived(page.data.store?.loginType === 'BOTH')
	let phoneToken = $state('')
	let haveAccount = $state(false)
	let linkEmail = $state('')
	let linkPassword = $state('')
	let busy = $state(false)
	// The account the code signed in to or opened, while the name step is still to do.
	let opened = $state<User | null>(null)
	let fullName = $state('')
	let profileEmail = $state('')

	// Back to `redirect`, or the page the dialog opened on, and the page's data read again: a store
	// that keeps its prices for members drew this page for a guest.
	function finishSignIn(me: User) {
		const redirectTo = new URLSearchParams(window.location.search).get('redirect')
		userState.user = me
		opened = null
		loginModule.removeUrlParams()
		show = false
		goto(decodeURIComponent(redirectTo || '') || window.location.pathname, { replaceState: true, invalidateAll: true })
	}

	function askForName(me: User | null) {
		opened = me
		if (me) userState.user = me
		fullName = ''
		profileEmail = ''
		haveAccount = false
		linkEmail = ''
		linkPassword = ''
		loginModule.step = 3
	}

	async function verifyCode() {
		// One check at a time: a code is spent by the check that signs in, so a second one sent
		// alongside it answers "invalid code" over a shopper who is already signed in.
		if (busy) return
		triedOtp = loginModule.otp
		busy = true
		try {
			const res = await authService.verifyOtp({ phone: loginModule.identifier, otp: loginModule.otp, askIfNew: asksIfNew })
			if (res && 'newPhone' in res && res.newPhone) {
				phoneToken = res.phoneToken
				askForName(null)
			} else if (!(res as User)?.firstName?.trim()) {
				// A phone-only store opens the account with the code itself; it has no name yet.
				askForName(res as User)
			} else {
				finishSignIn(res as User)
			}
		} catch (e: any) {
			toast.error(codeLockedMessage(e) ?? (e.message || 'Could not check the code'))
		} finally {
			busy = false
		}
	}

	async function completeProfile(e: SubmitEvent) {
		e.preventDefault()
		if (busy || !fullName.trim()) return
		busy = true
		try {
			// Opened once: a second Continue (after an email another account has) must not spend the
			// phone's proof again.
			opened ??= await authService.openPhoneAccount({ phone: loginModule.identifier, phoneToken })
			userState.user = opened
			const saved = await profileService.updateProfile({ name: fullName.trim(), email: profileEmail.trim() || undefined })
			finishSignIn(saved ?? opened)
		} catch (err: any) {
			toast.error(err.message || 'Could not save your details')
		} finally {
			busy = false
		}
	}

	async function addPhoneToEmailAccount(e: SubmitEvent) {
		e.preventDefault()
		busy = true
		try {
			finishSignIn(await authService.login({ email: linkEmail, password: linkPassword, phone: loginModule.identifier, phoneToken }))
		} catch (err: any) {
			toast.error(err.message || 'Could not sign in')
		} finally {
			busy = false
		}
	}

	// The code is checked as soon as its last box is filled, once. A code already tried is not
	// sent again by itself: autofill on a phone can fill the boxes, clear them and fill them again
	// with the same code, and forgetting the code when the boxes emptied sent it twice. Continue
	// still checks it on purpose; a new code (resent, or a new number) can be checked as it lands.
	$effect(() => {
		if (
			loginModule.step === 2 &&
			codeFilled(loginModule.otp, codeLength) &&
			loginModule.otp !== triedOtp &&
			!loginModule.isLoading &&
			!userState.loading &&
			!busy
		) {
			verifyCode()
		}
	})
</script>

<Modal
	bind:show
	{manageHistory}
	rounded={false}
	hideHeader
	hideFooter
	useMaxHeight
	class="p-0 max-sm:h-[100dvh] max-sm:w-screen max-sm:!rounded-none"
	rootClass="shadow-z-10 sm:rounded-radius"
	hAuto
	wAuto
>
	<!-- One rhythm for the whole dialog. Every vertical gap comes from this `space-y-5`, from the
	     field group's `space-y-3`, or from a component's own margin — never from a second scope
	     nested inside the first. The previous markup stacked five of them (space-y-6 > space-y-5 >
	     space-y-4 > space-y-4 > space-y-2, plus mt-2/pt-2/pt-1.5), which is where the dialog's
	     height came from. Sizes are dialog scale, not page scale: this is a doorway a shopper
	     passes through mid-purchase, not a screen to be read. -->
	<div
		class="auth-panel w-full space-y-5 bg-card p-5 text-foreground max-sm:flex max-sm:min-h-[100dvh] max-sm:flex-col max-sm:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-sm:pt-[max(0.75rem,env(safe-area-inset-top))] sm:w-[380px] sm:p-6"
	>
		<!-- The brand mark and the close control share one row, so the dialog no longer spends a
		     44px band on the close button before any content starts. -->
		<div class="flex items-center justify-between gap-3">
			{#if page?.data?.store?.logo}
				<img src={getImageCDNUrl(page.data.store.logo, 320, 0)} alt={page.data.store.name} class="h-7 w-auto object-contain" />
			{:else}
				<!-- No logo: the store's name as a wordmark. Its first letter in a bordered square read as a
				     keyboard key, a shortcut nobody had defined. -->
				<span class="min-w-0 truncate text-base font-semibold">{page?.data?.store?.name ?? ''}</span>
			{/if}
			<button
				type="button"
				aria-label="Close"
				class="-mr-1.5 inline-flex size-9 items-center justify-center rounded-radius text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:size-11"
				onclick={() => {
					show = false
					loginModule.removeUrlParams()
				}}
			>
				<X class="size-5" />
			</button>
		</div>

		{#if loginModule.step === 1}
			<!-- h2, not h1: the page underneath already owns the h1, and a dialog that opens over it
			     must not give the document a second one. -->
			<div>
				<h2 class="auth-panel__title text-xl font-semibold">Sign in</h2>
				<p class="mt-1 text-sm text-muted-foreground">{loginPrompt}</p>
			</div>

			<form
				onsubmit={async (e) => {
					if (loginModule.isPhoneNumber) {
						e.preventDefault()
						loginModule.identifier = withDialCode(loginModule.identifier, page?.data?.store?.storeCountry?.dialCode || '+91')
						await sendCode()
						return
					}
					const success = await loginModule.handleSubmit(e)
					if (success) {
						loginModule.removeUrlParams()
						show = false
					}
				}}
				class="space-y-4 max-sm:flex max-sm:flex-1 max-sm:flex-col"
			>
				<!-- Textbox ships its own `mb-3`, so the group zeroes it and sets the gap once. Without
				     that, the space between fields was the component's margin plus the parent's rhythm. -->
				<div class="space-y-3 [&>div]:mb-0">
					{#if !page.data.store?.loginType || page.data.store?.loginType == 'BOTH'}
						<div class="relative flex rounded-radius bg-muted p-1" role="group" aria-label="Sign-in method">
							<div
								class="absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-radius border bg-background shadow-xs transition-transform duration-200 ease-out motion-reduce:transition-none"
								style:transform={loginModule.isPhoneNumber ? 'translateX(0)' : 'translateX(100%)'}
							></div>

							<button
								type="button"
								aria-pressed={loginModule.isPhoneNumber}
								class="relative z-10 flex h-9 flex-1 items-center justify-center gap-1.5 rounded-radius text-sm font-medium transition-colors max-md:h-11 {loginModule.isPhoneNumber
									? 'text-foreground'
									: 'text-foreground/70 hover:text-foreground'}"
								onclick={() => !loginModule.isPhoneNumber && loginModule.switchLoginType()}
							>
								<Phone class="size-4" />
								Phone
							</button>

							<button
								type="button"
								aria-pressed={!loginModule.isPhoneNumber}
								class="relative z-10 flex h-9 flex-1 items-center justify-center gap-1.5 rounded-radius text-sm font-medium transition-colors max-md:h-11 {!loginModule.isPhoneNumber
									? 'text-foreground'
									: 'text-foreground/70 hover:text-foreground'}"
								onclick={() => loginModule.isPhoneNumber && loginModule.switchLoginType()}
							>
								<Mail class="size-4" />
								Email
							</button>
						</div>
					{/if}

					{#key loginModule.isPhoneNumber}
						<Textbox
							name="identifier"
							label={identifierLabel}
							bind:value={loginModule.identifier}
							autocomplete="username"
							placeholder={loginModule.isPhoneNumber ? '+91 234 567 890' : 'you@example.com'}
							type={loginModule.isPhoneNumber ? 'tel' : 'email'}
							schema={loginModule.isPhoneNumber ? customPhoneSchema : schemas.email}
							oninput={(e) => {
								if (loginModule.isPhoneNumber) {
									const target = e.target as HTMLInputElement
									const current = target.value
									const cleaned = current.replace(/[^\d\+\s]/g, '')
									if (current !== cleaned) {
										const start = target.selectionStart
										target.value = cleaned
										loginModule.identifier = cleaned
										if (start !== null) {
											target.setSelectionRange(start - 1, start - 1)
										}
									} else {
										loginModule.identifier = current
									}
								}
							}}
							class="h-11 md:h-10"
							required
						/>
					{/key}

					{#if !loginModule.isPhoneNumber}
						<Textbox
							name="password"
							label="Password"
							type="password"
							bind:value={loginModule.password}
							autocomplete="current-password"
							placeholder="Enter your password"
							schema={schemas.password}
							class="h-11 md:h-10"
							required
						/>
						<div class="flex justify-end">
							<AuthButton
								type="forgot-password"
								extraqueries={{ email: loginModule.identifier }}
								aria-label="Reset your password"
								class="inline-flex cursor-pointer items-center rounded-radius text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
							>
								Forgot password?
							</AuthButton>
						</div>
					{/if}
				</div>

				<Button type="submit" class="h-11 w-full text-sm font-semibold md:h-10" disabled={userState.loading || loginModule.isLoading}>
					{#if loginModule.isPhoneNumber && (loginModule.isLoading || userState.loading)}
						<LoaderIcon class="mr-2 size-4 animate-spin" />
						Sending code…
					{:else if userState.loading && !loginModule.isPhoneNumber}
						<LoaderIcon class="mr-2 size-4 animate-spin" />
						Signing in…
					{:else}
						{loginModule.isPhoneNumber ? 'Send code' : 'Sign in'}
					{/if}
				</Button>

				<!-- One tail block, so the bottom-pinning on a phone survives whichever lines render. -->
				<div class="space-y-3 max-sm:!mt-auto max-sm:pt-6">
					{#if loginModule.showSignupButton && page.data.store?.loginType !== 'PHONE' && page.data.store?.plugins?.closedSignups?.active !== true}
						<p class="text-center text-sm text-muted-foreground">
							New to {page?.data?.store?.name}?
							<AuthButton
								type="signup"
								aria-label="Create an account"
								class="inline cursor-pointer font-medium text-foreground underline-offset-4 hover:underline">Create an account</AuthButton
							>
						</p>
					{/if}

					<!-- The consent sentence is gated on whether the terms can actually be read, not just
					     on whether they can be linked. PolicyLink degrades a dead link to plain text, which
					     is the honest thing to do with a link — but applied here it left the storefront
					     telling a shopper they had agreed to a document it could not show them, with the
					     name of that document sitting there unclickable. A claim nobody can check is worse
					     than no claim, so when the page is not published the sentence does not appear. It
					     returns, as a working link, the moment the merchant writes the page.
					     The vendor link used to be its own stacked block beneath this one. -->
					{#if termsResolvable || takesSellerApplications(page?.data?.store)}
						<p class="text-center text-xs leading-relaxed text-muted-foreground">
							{#if termsResolvable}
								By continuing you agree to our
								<PolicyLink href="/terms-and-conditions" class="text-foreground hover:underline" onclick={() => (show = false)}
									>Terms &amp; Conditions</PolicyLink
								>.
							{/if}
							{#if takesSellerApplications(page?.data?.store)}
								Selling with us?
								<a href="/auth/join-as-vendor" class="text-foreground hover:underline" onclick={() => (show = false)}>Join as a vendor</a>.
							{/if}
						</p>
					{/if}
					<!-- A phone code creates the account on first use, so this step is where details are
					     collected: the notice belongs here, not only on the separate sign-up page. -->
					<PrivacyNotice text="We use your details to run your account and orders." class="text-center" onnavigate={() => (show = false)} />
				</div>
			</form>
		{:else if loginModule.step === 2}
			<div class="space-y-5">
				<div class="flex items-center justify-between gap-3">
					<button
						type="button"
						class="-ml-2 inline-flex h-9 items-center gap-1 rounded-radius px-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-md:h-11"
						onclick={() => (loginModule.step = 1)}
					>
						<ArrowLeft class="size-4" /> Change number
					</button>
					<span class="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
						<Check class="size-3.5 text-primary" /> Code sent
					</span>
				</div>

				<div>
					<h2 class="auth-panel__title text-xl font-semibold">Check your phone</h2>
					<p class="mt-1 text-sm text-muted-foreground">
						Enter the {boxes}-digit code sent to <span class="font-medium text-foreground">{recipient}</span>.
					</p>
					{#if dev}
						<p class="mt-1 text-xs font-medium text-warning">Dev mode: use 1111</p>
					{/if}
				</div>

				<!-- The code row used to sit in a 540px-tall flex column with py-10 above and below it,
				     which is most of why this step scrolled on a phone. It is one row of boxes. -->
				<div class="flex justify-center">
					<InputOTP.Root
						aria-label="{boxes}-digit verification code"
						maxlength={boxes}
						pattern="\d*"
						bind:value={loginModule.otp}
						bind:ref={loginModule.otpInputRef}
					>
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
				</div>
				<input type="hidden" name="otp" bind:value={loginModule.otp} />

				<div class="space-y-3">
					<Button
						class="h-11 w-full text-sm font-semibold md:h-10"
						onclick={verifyCode}
						disabled={!(codeComplete(loginModule.otp, codeLength) || (dev && loginModule.otp === '1111')) || userState.loading || busy}
					>
						{#if userState.loading || busy}
							<LoaderIcon class="mr-2 size-4 animate-spin" /> Verifying…
						{:else}
							Continue
						{/if}
					</Button>
					<p class="text-center text-sm text-muted-foreground">
						{#if resendSeconds > 0}
							Resend code in {resendSeconds}s
						{:else}
							Didn't get it? <button
								type="button"
								class="font-medium text-foreground underline-offset-4 transition-colors hover:underline"
								onclick={handleResendOtp}>Resend code</button
							>
						{/if}
					</p>
				</div>
			</div>
		{:else if loginModule.step === 3}
			<div class="space-y-5 max-sm:flex max-sm:flex-1 max-sm:flex-col" in:fly={{ y: 8 }}>
				{#if !opened}
					<div>
						<button
							type="button"
							class="-ml-2 inline-flex h-9 items-center gap-1 rounded-radius px-2 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:bg-muted hover:text-foreground active:scale-[0.98] motion-reduce:transform-none max-md:h-11"
							onclick={() => (haveAccount ? (haveAccount = false) : (loginModule.step = 1))}
						>
							<ArrowLeft class="size-4" />
							{haveAccount ? 'Back' : 'Change number'}
						</button>
					</div>
				{/if}

				{#if haveAccount}
					<div>
						<h2 class="auth-panel__title text-xl font-semibold">Add this number to your account</h2>
						<p class="mt-1 text-sm text-muted-foreground">
							Sign in with your email, and <span class="font-medium text-foreground">{loginModule.identifier}</span> signs in to the same account from now
							on.
						</p>
					</div>
					<form onsubmit={addPhoneToEmailAccount} class="space-y-4">
						<div class="space-y-3 [&>div]:mb-0">
							<Textbox
								name="email"
								label="Email address"
								type="email"
								bind:value={linkEmail}
								autocomplete="username"
								placeholder="you@example.com"
								schema={schemas.email}
								class="h-11 md:h-10"
								required
							/>
							<Textbox
								name="password"
								label="Password"
								type="password"
								bind:value={linkPassword}
								autocomplete="current-password"
								placeholder="Enter your password"
								schema={schemas.password}
								class="h-11 md:h-10"
								required
							/>
							<div class="flex justify-end">
								<AuthButton
									type="forgot-password"
									extraqueries={{ email: linkEmail }}
									aria-label="Reset your password"
									class="inline-flex cursor-pointer items-center rounded-radius text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
								>
									Forgot password?
								</AuthButton>
							</div>
						</div>
						<Button type="submit" class="h-11 w-full text-sm font-semibold md:h-10" disabled={busy}>
							{#if busy}
								<LoaderIcon class="mr-2 size-4 animate-spin" /> Signing in…
							{:else}
								Sign in and add this number
							{/if}
						</Button>
					</form>
				{:else}
					<div>
						<h2 class="auth-panel__title text-xl font-semibold">Complete your profile</h2>
						<p class="mt-1 text-sm text-muted-foreground">Your number is verified. Tell us your name and you are done.</p>
					</div>
					<form onsubmit={completeProfile} class="space-y-4">
						<div class="space-y-3 [&>div]:mb-0">
							<Textbox
								name="name"
								label="Full name"
								bind:value={fullName}
								autocomplete="name"
								placeholder="Your name"
								class="h-11 md:h-10"
								required
							/>
							<Textbox
								name="email"
								label="Email (optional)"
								type="email"
								bind:value={profileEmail}
								autocomplete="email"
								placeholder="For order updates"
								class="h-11 md:h-10"
							/>
						</div>
						<Button type="submit" class="h-11 w-full text-sm font-semibold md:h-10" disabled={busy || !fullName.trim()}>
							{#if busy}
								<LoaderIcon class="mr-2 size-4 animate-spin motion-reduce:animate-none" /> Saving…
							{:else}
								Continue
							{/if}
						</Button>
					</form>
					{#if asksIfNew && !opened}
						<p class="text-center text-sm text-muted-foreground max-sm:!mt-auto">
							Signed up with your email before?
							<button
								type="button"
								class="inline-flex min-h-11 items-center font-medium text-foreground underline-offset-4 transition-colors duration-150 hover:underline"
								onclick={() => (haveAccount = true)}>Sign in with it</button
							>
						</p>
					{/if}
				{/if}
			</div>
		{/if}
	</div>
</Modal>
