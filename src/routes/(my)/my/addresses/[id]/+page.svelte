<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import Input from '$lib/components/ui/input/input.svelte'
	import { addressService } from '$lib/core/services'
	import { InfoIcon, Loader } from '@lucide/svelte'
	import { toast } from '@misiki/kitcommerce-core'
	import { browser } from '$app/environment'
	import { Button } from '$lib/components/ui/button'

	let address: any = $state({})

	const countries = [
		{ name: 'India', value: 'ind' },
		{ name: 'United Kingdoms', value: 'uk' },
		{ name: 'Unigted States of America', value: 'usa' }
	]

	let detailsChanged = $state(false)
	let isLoading = $state(false)
	const saveAddress = async (e?: Event) => {
		// Not the browser's own POST as well: this page has no action, so it would land on a 405.
		e?.preventDefault()
		try {
			const id = page.params.id

			if (id == 'new') {
				address = await addressService.saveAddress(address)

				return
			}

			if (!id) return

			address = await addressService.editAddress(id, address)
		} catch (e: any) {
			toast.error(e.message)
		} finally {
			detailsChanged = false
		}
	}
	const handleDetailsChange = () => {
		detailsChanged = true
	}

	const mount = async () => {
		if (browser) {
			document.onkeydown = function (e) {
				e = e || window.event
				if (e.ctrlKey || e.metaKey) {
					// Check for both Ctrl and Command key
					var c = e.which || e.keyCode // Get key code
					switch (c) {
						case 83: // Block Ctrl/Cmd + S
							e.preventDefault()
							e.stopPropagation()
							saveAddress()
							break
					}
				}
			}
		}

		try {
			const id = page.params.id

			if (!id || id == 'new') return

			let res = await addressService.fetchAddress(id)

			address = res
		} catch (e) {}
	}

	$effect(() => {
		mount()
	})

	// onMount()

	// Until this script runs the form has no handler and the browser would submit it itself, and
	// what was typed is wiped when the page wakes up: the fields stay off until then. method="post"
	// keeps a submit that slips through out of the address bar (this page has no action: a 405).
	let ready = $state(false)
	onMount(() => (ready = true))
</script>

<svelte:head>
	<title>Address page</title>
</svelte:head>
<div class="flex justify-center bg-background px-4 py-8 sm:py-16">
	<div class="border w-full max-w-4xl transform space-y-6 rounded-xl bg-card p-8 transition-all">
		<div class="space-y-2 text-center">
			<!-- <h1 class="text-3xl font-bold text-foreground">Update Vendor: {address.name}</h1> -->
		</div>
		<form method="post" onsubmit={saveAddress} oninput={handleDetailsChange}>
			<fieldset class="min-w-0 w-full space-y-4" data-early-tap disabled={!ready}>
				<h2 class="text-2xl font-bold text-foreground">Address:</h2>
				<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
					<div>
						<label for="firstName" class="text-foreground"> First Name: </label>
						<Input
							id="firstName"
							name="firstName"
							bind:value={address.firstName}
							placeholder="Enter first name"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="lastName" class="text-foreground"> Last Name: </label>
						<Input
							id="lastName"
							name="lastName"
							bind:value={address.lastName}
							placeholder="Enter last name"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="address1" class="text-foreground"> Address 1: </label>
						<Input
							id="address1"
							name="address1"
							bind:value={address.address_1}
							placeholder="Enter Address 1"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>

					<div>
						<label for="address2" class="text-foreground"> Address 2: </label>
						<Input
							id="address2"
							name="address2"
							bind:value={address.address_2}
							placeholder="Enter Address 2"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="city" class="text-foreground">City: </label>
						<Input
							id="city"
							name="city"
							bind:value={address.city}
							placeholder="Enter city"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="state" class="text-foreground">State/Province: </label>
						<Input
							id="state"
							name="state"
							bind:value={address.state}
							placeholder="Enter State/Province"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>

					<div>
						<label for="zip" class="text-foreground">Zip/Postal Code: </label>
						<Input
							id="zip"
							name="zip"
							bind:value={address.zip}
							placeholder="Enter Zip/Postal Code"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="country" class="text-foreground">Country: </label>
						<!-- <Input
							id="country"
							name="country"
							bind:value={address.country}
							placeholder="Enter country"
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/> -->
						<!-- <Select
							id="country"
							title="Select country"
							errors={null}
							label=""
							value={address.country}
							data={countries || []}
							optionSelected={(v: any) => {
								address.country = v
								handleDetailsChange()
							}}
						/> -->
						<select
							bind:value={address.country}
							id="country"
							class="border mt-1 block h-10 w-full rounded-md bg-background px-3 py-2 focus:outline-none sm:text-sm"
						>
							{#each countries as country}
								<option value={country.value}>{country.name}</option>
							{/each}
						</select>
					</div>
				</div>
				<h2 class="text-2xl font-bold text-foreground">Contact Details:</h2>
				<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
					<div>
						<label for="phone" class="text-foreground">Business phone:</label>
						<Input
							id="phone"
							type="phone"
							name="phone"
							bind:value={address.phone}
							placeholder="Enter business phone"
							required
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>

					<div>
						<label for="email" class="text-foreground">Business email:</label>
						<Input
							id="email"
							type="email"
							name="email"
							bind:value={address.email}
							placeholder="Enter business email"
							required
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
				</div>
				<h2 class="text-2xl font-bold text-foreground">Location Details:</h2>
				<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
					<div>
						<label for="lat" class="text-foreground">Latitude:</label>
						<Input
							id="lat"
							type="number"
							name="lat"
							bind:value={address.lat}
							placeholder="Enter latitude"
							required
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="lng" class="text-foreground">Longitude:</label>
						<Input
							id="lng"
							type="number"
							name="lng"
							bind:value={address.lng}
							placeholder="Enter longitude"
							required
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
				</div>
				<h2 class="text-2xl font-bold text-foreground">Additional Details:</h2>
				<div class="grid grid-cols-1 gap-4 md:grid-cols-3">
					<div>
						<label for="isPrimary" class="text-foreground">Is Default Location:</label>
						<input
							id="isPrimary"
							type="checkbox"
							name="isPrimary"
							bind:checked={address.isPrimary}
							placeholder="Is deafult location"
							required
							class="border mt-1 block h-[20px] w-[20px] rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div>
						<label for="isResiddential" class="text-foreground">Is Resident:</label>
						<input
							id="isResiddential"
							type="checkbox"
							name="isResiddential"
							bind:checked={address.isResiddential}
							placeholder="Is Resident:"
							required
							class="border mt-1 block h-[20px] w-[20px] rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
					<div class="md:col-span-3">
						<label for="deliveryInstructions" class="text-foreground">Delivery Instructions:</label>
						<textarea
							id="deliveryInstructions"
							name="deliveryInstructions"
							bind:value={address.deliveryInstructions}
							placeholder="Instructions for delivery"
							required
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						></textarea>
					</div>
					<div>
						<label for="locality" class="text-foreground">Locality:</label>
						<Input
							id="locality"
							name="locality"
							bind:value={address.locality}
							placeholder="Enter locality"
							required
							class="border mt-1 block w-full rounded-md px-3 py-2 focus:outline-none sm:text-sm"
						/>
					</div>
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

	<Button onclick={saveAddress} size="sm">
		{#if isLoading}
			<Loader class="h-4 w-4 animate-spin" />
		{:else}
			Save
		{/if}
	</Button>
</div>
