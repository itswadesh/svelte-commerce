<script lang="ts">
	import { onMount } from 'svelte'
	import Button from '$lib/components/ui/button/button.svelte'
	import { userService } from '$lib/core/services/index.js'
	import { goto } from '$app/navigation'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import { toast } from '@misiki/kitcommerce-core'
	import { Save, ArrowLeft, InfoIcon, Loader, FileChartColumnIncreasing, AlertCircle } from '@lucide/svelte'
	import Textbox from '$lib/components/form/textbox.svelte'
	import { z } from 'zod'

	let user: any = $state({})
	let isLoading = $state(false)
	let detailsChanged = $state(false)
	let loadError = $state('')

	const schemas = {
		firstName: z.string().min(2, 'First name must be at least 2 characters'),
		lastName: z.string().min(2, 'Last name must be at least 2 characters'),
		email: z.string().email('Please enter a valid email address'),
		phone: z
			.string()
			.regex(/^\+?[1-9]\d{1,14}$/, 'Please enter a valid phone number')
			.min(9, 'Please enter a valid phone number')
	}

	const loadUser = async () => {
		try {
			user = await userService.getMe()
		} catch (e: any) {
			loadError = e?.message || 'Could not load your profile. Please sign in and try again.'
		}
	}

	$effect(() => {
		loadUser()
	})

	// Ctrl/Cmd+S saves the profile — scoped to this page. Assigning document.onkeydown
	// leaked the handler across every later client-side navigation, so register and
	// tear down properly instead.
	$effect(() => {
		const onKeydown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key?.toLowerCase() === 's') {
				e.preventDefault()
				e.stopPropagation()
				handleUpdate()
			}
		}
		document.addEventListener('keydown', onKeydown)
		return () => document.removeEventListener('keydown', onKeydown)
	})

	const handleUpdate = async (e?: Event) => {
		// Not the browser's own POST as well: this page has no action, so it would land on a 405.
		e?.preventDefault()
		try {
			isLoading = true
			user = await userService.updateProfile(user)
			goto('/profile')
		} catch (e: any) {
			toast.error(e.message)
		} finally {
			isLoading = false
			detailsChanged = false
		}
	}

	const handleDetailsChange = () => {
		detailsChanged = true
	}

	const onUploadComplete = (urls: string[]) => {
		user.avatar = urls[0]
		handleDetailsChange()
	}

	// Until this script runs the form has no handler and the browser would submit it itself, and
	// what was typed is wiped when the page wakes up: the fields stay off until then. method="post"
	// keeps a submit that slips through out of the address bar (this page has no action: a 405).
	let ready = $state(false)
	onMount(() => (ready = true))
</script>

<svelte:head>
	<title>Profile</title>
</svelte:head>
<div class="flex justify-center bg-background px-4 py-8 sm:py-16">
	<div class="border w-full max-w-md transform space-y-6 rounded-xl bg-card p-8 transition-all">
		<div class="space-y-2 text-center">
			<p class="text-muted-foreground">Update profile details</p>
		</div>

		{#if loadError}
			<div class="flex items-center gap-2 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
				<AlertCircle class="h-4 w-4 shrink-0" />
				<span>{loadError}</span>
			</div>
		{/if}
		<form method="post" onsubmit={handleUpdate} oninput={handleDetailsChange}>
			<fieldset class="min-w-0 grid grid-cols-2 gap-4" data-early-tap disabled={!ready}>
				<!-- Image Upload - occupies the full width of the first row -->
				<div class="col-span-2">
					<h2 class="text-1xl font-bold text-foreground">Avatar:</h2>
					<div class="mt-3 flex w-full flex-row items-center justify-start">
						<!-- <ImageUpload {onUploadComplete} single /> -->
						<LazyImg src={user.avatar} alt={`Avatar Image`} width={70} height={70} class="ml-5 rounded-lg" />
					</div>
				</div>

				<!-- First Name Input -->
				<Textbox
					name="firstName"
					bind:value={user.firstName}
					placeholder="Enter your first name"
					schema={schemas.firstName}
					label="First name"
					required
				/>

				<!-- Last Name Input -->
				<Textbox name="lastName" bind:value={user.lastName} placeholder="Enter your last name" schema={schemas.lastName} label="Last name" required />

				<!-- Email Input -->
				<Textbox name="email" type="email" bind:value={user.email} placeholder="Enter your email" schema={schemas.email} label="Email" required />

				<!-- Phone Input -->
				<Textbox name="phone" type="tel" bind:value={user.phone} placeholder="+1234567890" schema={schemas.phone} label="Phone" required />

				<!-- Update Button, full-width across both columns -->
				<div class="col-span-2">
					<Button
						disabled={isLoading}
						onclick={handleUpdate}
						type="submit"
						class="flex w-full justify-center rounded-md border border-transparent px-4 py-2 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-offset-2"
					>
						{#if isLoading}
							<Loader class="mr-2 h-4 w-4 animate-spin" />
						{/if}
						Update profile
					</Button>
				</div>
			</fieldset>
		</form>
	</div>
</div>
<div
	class="ease-[cubic-bezier(1,.32,.52,.67)] fixed left-0 right-0 top-10 z-50 mx-auto flex w-1/2 max-w-[1000px] flex-row justify-between rounded-lg border border-border-strong bg-muted p-2 text-xs font-semibold text-foreground shadow transition-all duration-150 hover:bg-muted"
	style={detailsChanged ? 'display: flex' : 'display: none'}
>
	<div class="flex flex-row items-center gap-2">
		<InfoIcon class="h-4 w-4" />
		<span>Unsaved changes</span>
	</div>
	<button onclick={handleUpdate} class="rounded bg-card px-2 py-1 text-xs text-foreground shadow">
		{#if isLoading}
			<Loader class="h-4 w-4 animate-spin" />
		{:else}
			Save
		{/if}
	</button>
</div>
