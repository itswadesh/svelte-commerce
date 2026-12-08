<script lang="ts">
	// The file checkout asks for with the whole order (GoCommerce D444), and a word about any file a
	// bag line still needs. The engine refuses an order missing a required file with a sentence that
	// names it; this says so before the shopper presses Place order.
	import { getCartState } from '$lib/core/stores/index.js'
	import { bagFiles, drop, fileFor, keep, missing, refreshBag, removeFile, uploadFile } from '$lib/order-files.svelte'
	import { slide } from '$lib/motion'
	import FileField from './file-field.svelte'

	const cartState = getCartState()
	const ask = $derived(bagFiles.asks.order)
	const current = $derived(fileFor(null))
	const lacking = $derived(missing(cartState?.cart as any).filter((s) => s !== ask?.label))
	let busy = $state(false)
	let error = $state('')

	$effect(() => {
		refreshBag(cartState?.cart as any)
	})

	async function choose(file: File) {
		const cartId = cartState?.cart?.id
		if (busy || !cartId) return
		busy = true
		error = ''
		try {
			keep(await uploadFile(cartId, null, file))
		} catch (err) {
			error = (err as Error)?.message || 'Your file was not sent. Please try again.'
		} finally {
			busy = false
		}
	}

	async function remove() {
		const cartId = cartState?.cart?.id
		if (busy || !cartId || !current) return
		busy = true
		try {
			await removeFile(cartId, current.id)
			drop(current.id)
		} catch (err) {
			error = (err as Error)?.message || 'Could not remove the file. Please try again.'
		} finally {
			busy = false
		}
	}
</script>

{#if ask}
	<div class="rounded-lg border border-border bg-background p-3 sm:p-4" data-testid="checkout-order-file" transition:slide>
		<FileField
			label={ask.label}
			required={ask.required}
			maxBytes={bagFiles.asks.maxBytes}
			{current}
			{busy}
			{error}
			onchoose={choose}
			onremove={remove}
		/>
	</div>
{/if}
{#if lacking.length}
	<p class="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-foreground" role="status" transition:slide>
		Before you place the order, add from your bag: {lacking.join('; ')}.
	</p>
{/if}
