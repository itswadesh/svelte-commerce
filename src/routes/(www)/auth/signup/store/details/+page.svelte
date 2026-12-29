<script lang="ts">
	import { LoaderIcon } from '@lucide/svelte'
	import Button from '$lib/components/ui/button/button.svelte'
	import { authService } from '$lib/core/services/index.js'
	import { toast } from '@misiki/kitcommerce-core'
	import Textbox from '$lib/components/form/textbox.svelte'
	import { z } from 'zod'
	import { getUserState } from '$lib/core/stores/index.js'
	import { onMount } from 'svelte'

	const userState = getUserState()
	import { goto } from '$app/navigation'
	import { page } from '$app/state'

	let firstName = $state('')
	let lastName = $state('')
	let email = $state('')
	let phone = $state('')
	let password = $state('')
	let confirmPassword = $state('')
	let isLoading = $state(false)

	onMount(() => {
		// Get email from previous step
		const savedEmail = sessionStorage.getItem('signup_email')
		if (!savedEmail) {
			goto('/auth/signup/store')
		}
		email = savedEmail ?? ''
	})

	const schemas = {
		firstName: z
			.string()
			.min(2, 'First name must be at least 2 characters')
			.max(50, 'First name must be less than 50 characters')
			.regex(/^[a-zA-Z\s]*$/, 'First name can only contain letters and spaces'),
		lastName: z
			.string()
			.min(2, 'Last name must be at least 2 characters')
			.max(50, 'Last name must be less than 50 characters')
			.regex(/^[a-zA-Z\s]*$/, 'Last name can only contain letters and spaces'),
		phone: z
			.string()
			.regex(/^(\+?\d{1,3}[- ]?)?\d{10}$/, 'Please enter a valid phone number')
			.refine((val) => {
				// Remove any non-digit characters
				const digits = val.replace(/\D/g, '')
				// Check if it's exactly 10 digits or if it starts with country code
				return digits.length === 9 || (digits.length > 9 && digits.length <= 17)
			}, 'Please enter a valid phone number'),
		password: z
			.string()
			.min(8, 'Password must be at least 8 characters')
			.max(100, 'Password must be less than 100 characters')
			.regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
			.regex(/[a-z]/, 'Password must contain at least one lowercase letter')
			.regex(/[0-9]/, 'Password must contain at least one number')
			.regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
		confirmPassword: z
			.string()
			.min(8, 'Password must be at least 8 characters')
			.max(100, 'Password must be less than 100 characters')
			.refine((val) => val === password, {
				message: 'Passwords do not match'
			})
	}

	async function handleSubmit(e: SubmitEvent) {
		e.preventDefault()
		try {
			isLoading = true
			const res = await authService.joinAsAdmin({
				firstName,
				lastName,
				// The form asks no business name; the owner's name stands in until they set one in the admin.
				businessName: [firstName, lastName].filter(Boolean).join(' '),
				phone,
				email,
				password,
				origin: page.url.origin
			})
			if (!res?.id) {
				toast.error('Failed to create account')
			}

			// Only clear storage and redirect on success
			sessionStorage.removeItem('signup_email')
			toast.success('Account created successfully')
			goto('/auth/signup/success', { state: { signupEmail: email } })
		} catch (e: any) {
			toast.error(e.message || 'Failed to create account')
			// Don't redirect, let user fix the error and try again
		} finally {
			isLoading = false
		}
	}

	// Until this script runs the form has no handler and the browser would submit it itself, and
	// what was typed is wiped when the page wakes up: the fields stay off until then. method="post"
	// keeps a submit that slips through out of the address bar (this page has no action: a 405).
	let ready = $state(false)
	onMount(() => (ready = true))
</script>

<svelte:head>
	<title>Complete Store Setup - {page?.data?.store?.name || ''}</title>
	<meta name="description" content="Complete your store setup at {page?.data?.store?.name} and start selling online." />
</svelte:head>

<div
	class="flex justify-center bg-background px-4 py-8 sm:py-16"
	role="main"
>
	<div class="grid w-full max-w-4xl items-center gap-8 md:grid-cols-2">
		<!-- Left side - Progress -->
		<div class="hidden space-y-6 p-8 md:block" aria-hidden="true">
			<div class="space-y-4">
				<h1 class="page-heading">Almost there!</h1>
				<p class="text-lg text-muted-foreground">Complete your account details to start setting up your store.</p>
			</div>

			<div class="space-y-8">
				<div class="relative">
					<div class="flex items-center space-x-4">
						<div class="flex h-8 w-8 items-center justify-center rounded-full bg-success text-primary-foreground">
							<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
								<path
									fill-rule="evenodd"
									d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
									clip-rule="evenodd"
								/>
							</svg>
						</div>
						<div>
							<p class="font-medium text-foreground">Email verification</p>
							<p class="text-sm text-muted-foreground">{email}</p>
						</div>
					</div>
				</div>

				<div class="relative">
					<div class="flex items-center space-x-4">
						<div class="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground">
							<span class="text-sm font-bold">2</span>
						</div>
						<div>
							<p class="font-medium text-foreground">Account setup</p>
							<p class="text-sm text-muted-foreground">Create your login credentials</p>
						</div>
					</div>
				</div>
			</div>
		</div>

		<!-- Right side - Details form -->
		<div class="border w-full max-w-md transform space-y-6 rounded-xl bg-card p-8 transition-all">
			<div class="space-y-2">
				<h2 class="page-heading">Complete your details</h2>
				<p class="text-muted-foreground">Fill in your information to create your store</p>
			</div>

			<form method="post" on:submit={handleSubmit} aria-label="Store details form">
				<fieldset class="min-w-0 space-y-4" data-early-tap disabled={!ready}>
					<div class="grid grid-cols-2 gap-4">
						<Textbox
							name="firstName"
							bind:value={firstName}
							placeholder="John"
							schema={schemas.firstName}
							label="First name"
							required
							aria-label="First name"
							autocomplete="given-name"
						/>
						<Textbox
							name="lastName"
							bind:value={lastName}
							placeholder="Doe"
							schema={schemas.lastName}
							label="Last name"
							required
							aria-label="Last name"
							autocomplete="family-name"
						/>
					</div>

					<Textbox
						name="phone"
						type="tel"
						bind:value={phone}
						placeholder="+1234567890"
						schema={schemas.phone}
						label="Phone number"
						required
						aria-label="Phone number"
						autocomplete="tel"
					/>

					<Textbox
						name="password"
						type="password"
						bind:value={password}
						placeholder="••••••••"
						schema={schemas.password}
						label="Password"
						required
						aria-label="Password"
						autocomplete="new-password"
					/>

					<Textbox
						name="confirmPassword"
						type="password"
						bind:value={confirmPassword}
						placeholder="••••••••"
						schema={schemas.confirmPassword}
						label="Confirm password"
						required
						aria-label="Confirm password"
						autocomplete="new-password"
					/>

					<Button type="submit" class="w-full" disabled={isLoading} aria-label={isLoading ? 'Creating store...' : 'Create store'}>
						{#if isLoading}
							<LoaderIcon class="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
							<span class="sr-only">Creating store...</span>
						{/if}
						{isLoading ? 'Creating store...' : 'Create store'}
					</Button>
				</fieldset>
			</form>

			<div class="text-center">
				<button class="text-sm text-muted-foreground hover:text-foreground" on:click={() => (window.location.href = '/auth/signup/store')}>
					← Back to email
				</button>
			</div>
		</div>
	</div>
</div>
