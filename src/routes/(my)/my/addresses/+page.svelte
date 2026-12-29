<script lang="ts">
	import { LoaderCircle, Plus, Trash2, MapPin, Pencil, Home, Briefcase, Phone, MoreVertical } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import AddressFormModal from '$lib/components/address/address-form-modal.svelte'
	import * as Dialog from '$lib/components/ui/dialog'
	import Pagination from '$lib/components/common/pagination.svelte'
	import { MyAddressesModule, MyOrdersRenderer } from '$lib/core/composables/index.js'
	import { fade, fly } from '$lib/motion'
	import { uniqueById } from '$lib/saved-addresses'
	import type { Address } from '$lib/core/types'

	const addressesModule = new MyAddressesModule()

	let showDeleteConfirmation = $state(false)
	let addressToDelete = $state<any>(null)

	function confirmDelete(address: any) {
		addressToDelete = address
		showDeleteConfirmation = true
	}

	async function handleDeleteConfirmation() {
		if (addressToDelete) {
			await addressesModule.handleDelete(addressToDelete)
			showDeleteConfirmation = false
			addressToDelete = null
		}
	}
</script>

<svelte:head>
	<title>Addresses | Svelte Commerce</title>
</svelte:head>

<div class="acct-page mx-auto max-w-7xl px-0 md:py-8 md:py-12">
	<!-- Header -->
	<div class="acct-head mb-10 flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
		<div>
			<h1 class="page-heading">Your addresses</h1>
			<p class="mt-2 text-sm text-muted-foreground">Manage your shipping and billing addresses.</p>
		</div>
		<Button onclick={addressesModule.handleAddNew} class="h-12 px-6">
			<Plus class="mr-2 h-4 w-4" />
			Add new address
		</Button>
	</div>

	{#if addressesModule.loading}
		<div class="flex min-h-[400px] items-center justify-center">
			<LoaderCircle class="h-8 w-8 animate-spin text-primary" />
		</div>
	{:else if addressesModule.addresses}
		<div in:fade class="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
			{#if addressesModule.addresses?.data?.length === 0}
				<div class="acct-empty col-span-full flex flex-col items-center justify-center py-20 text-center">
					<div class="relative mb-6">
						<div class="absolute inset-0 scale-150 animate-pulse rounded-full bg-muted"></div>
						<div class="relative flex h-24 w-24 items-center justify-center rounded-full border border-border bg-card">
							<MapPin class="h-10 w-10 text-muted-foreground" />
						</div>
					</div>
					<h2 class="text-2xl font-bold text-foreground">No addresses yet</h2>
					<p class="mt-2 max-w-xs text-muted-foreground">Add an address to speed up your checkout process.</p>
				</div>
			{:else}
				{#each uniqueById<Address>(addressesModule.addresses?.data) as address, i (address.id)}
					<div
						in:fly={{ y: 12, delay: Math.min(i, 5) * 40 }}
						class="acct-card acct-address group relative flex flex-col overflow-hidden rounded-md border border-border bg-card transition-[border-color,box-shadow] duration-fast"
					>
						<!-- Address Details -->
						<div class="flex flex-1 flex-col p-6 pb-4">
							<div class="mb-4 flex items-start justify-between">
								<div>
									<p class="text-sm font-bold text-foreground">{address.firstName} {address.lastName}</p>
								</div>
							</div>

							<div class="space-y-1 text-sm font-medium leading-relaxed text-muted-foreground">
								<p>
									{address.address_1}
									{#if address.address_2}
										, {address.address_2}
									{/if}
								</p>
								<p class="text-foreground">{address.city}, {address.state} {address.zip}</p>
								<p>{address.country}</p>
							</div>

							<div class="mt-6 flex items-center gap-2 text-xs font-bold text-muted-foreground">
								<Phone class="h-3.5 w-3.5" />
								{address.phone}
							</div>
						</div>

						<div class="flex border-t border-border">
							<Button
								variant="ghost"
								onclick={() => addressesModule.handleEdit(address)}
								class="flex-1 h-auto py-3 rounded-none border-r border-border"
							>
								<Pencil class="h-3 w-3 mr-2" />
								Edit
							</Button>
							<Button
								variant="ghost"
								onclick={() => confirmDelete(address)}
								class="flex-1 h-auto py-3 rounded-none text-destructive"
							>
								<Trash2 class="h-3 w-3 mr-2" />
								Delete
							</Button>
						</div>
					</div>
				{/each}
			{/if}
		</div>

		<div class="mt-12 flex justify-center">
			<Pagination
				noOfPage={Math.ceil(addressesModule.addresses.count / addressesModule.addresses.pageSize)}
				paginateProducts={addressesModule.paginateAddress}
			/>
		</div>
	{/if}

	<AddressFormModal
		bind:show={addressesModule.showAddressFormModal}
		bind:address={addressesModule.selectedAddress}
		isEdit={addressesModule.isEditing}
		onsave={addressesModule.handleSave}
		ondelete={confirmDelete}
	/>

	<Dialog.Root bind:open={showDeleteConfirmation}>
		<Dialog.Content class="sm:max-w-[425px]">
			<Dialog.Header>
				<Dialog.Title>Delete address</Dialog.Title>
				<Dialog.Description>Are you sure you want to delete this address? This action cannot be undone.</Dialog.Description>
			</Dialog.Header>
			<Dialog.Footer class="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
				<Button variant="outline" onclick={() => (showDeleteConfirmation = false)} class="flex-1 sm:flex-none">Cancel</Button>
				<Button variant="destructive" onclick={handleDeleteConfirmation} class="flex-1 sm:flex-none">Delete</Button>
			</Dialog.Footer>
		</Dialog.Content>
	</Dialog.Root>
</div>

