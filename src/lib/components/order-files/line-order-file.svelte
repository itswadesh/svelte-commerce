<script lang="ts">
	// The file a bag line's product asks for (GoCommerce D444), under the line like gift wrapping.
	// Sent the moment it is chosen and kept with the line, so it survives a reload and the step to
	// checkout; taking the line out of the bag takes its file with it.
	import { getCartState } from '$lib/core/stores/index.js'
	import { askFor, bagFiles, drop, fileFor, keep, refreshBag, removeFile, uploadFile } from '$lib/order-files.svelte'
	import FileField from './file-field.svelte'

	let { line }: { line: { id: string; productId?: string; title?: string } } = $props()

	const cartState = getCartState()
	const ask = $derived(askFor(line?.productId))
	const current = $derived(fileFor(String(line?.id)))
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
			keep(await uploadFile(cartId, String(line.id), file))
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
	<div class="mt-2" data-testid="line-order-file">
		<FileField
			compact
			label={ask.label}
			required={ask.required}
			accept={ask.accept}
			maxBytes={bagFiles.asks.maxBytes}
			{current}
			{busy}
			{error}
			onchoose={choose}
			onremove={remove}
		/>
	</div>
{/if}
