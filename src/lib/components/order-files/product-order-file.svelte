<script lang="ts">
	// A product that asks for a file (GoCommerce D442), above the add button. The file is chosen here
	// and sent once the add button has put the product in the bag (sendPicked), so it goes with that
	// bag line. A shopper who skips it can still add it from the bag or at checkout.
	import { page } from '$app/state'
	import { loadAsks, pickedFile, type OrderFileAsk } from '$lib/order-files.svelte'
	import FileField from './file-field.svelte'

	const productId = $derived(String(page.data?.product?.id ?? ''))
	let ask = $state<OrderFileAsk | null>(null)
	let maxBytes = $state(10 << 20)

	$effect(() => {
		const id = productId
		ask = null
		if (pickedFile.productId !== id) {
			pickedFile.productId = id
			pickedFile.file = null
		}
		if (!id) return
		let live = true
		loadAsks([id]).then((a) => {
			if (!live) return
			ask = a.products.find((p) => p.productId === id) ?? null
			maxBytes = a.maxBytes
		})
		return () => {
			live = false
		}
	})

	const current = $derived(
		pickedFile.productId === productId && pickedFile.file
			? { filename: pickedFile.file.name, size: pickedFile.file.size, contentType: pickedFile.file.type }
			: null
	)
</script>

{#if ask}
	<div class="rounded-radius border border-border p-3" data-testid="product-order-file">
		<FileField
			label={ask.label}
			required={ask.required}
			accept={ask.accept}
			{maxBytes}
			{current}
			hint="It goes with this item when you add it to your bag."
			onchoose={(file) => {
				pickedFile.productId = productId
				pickedFile.file = file
			}}
			onremove={() => (pickedFile.file = null)}
		/>
	</div>
{/if}
