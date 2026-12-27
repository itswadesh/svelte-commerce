<script lang="ts">
	import { page } from '$app/state'
	import { Button } from '$lib/components/ui/button'
	import { userService } from '$lib/core/services/index.js'
	import { fade } from '$lib/motion'
	import { CheckCircle, Download, Loader } from '@lucide/svelte'
	import { myDataFileName } from './self-service'

	// Everything the store keeps about the signed-in shopper, saved as one JSON file. Built in the
	// browser from the engine's answer, so the copy never passes through the storefront's server.
	let busy = $state(false)
	let done = $state(false)
	let error = $state('')

	async function download() {
		if (busy) return
		busy = true
		done = false
		error = ''
		try {
			const data = await userService.exportMyData()
			const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
			const url = URL.createObjectURL(blob)
			const a = document.createElement('a')
			a.href = url
			a.download = myDataFileName(page.data?.store?.name)
			document.body.appendChild(a)
			a.click()
			a.remove()
			setTimeout(() => URL.revokeObjectURL(url), 0)
			done = true
		} catch (e) {
			error = (e as { message?: string })?.message || 'Your data could not be downloaded. Please try again.'
		} finally {
			busy = false
		}
	}
</script>

<div class="space-y-3">
	<Button
		type="button"
		variant="outline"
		class="h-12 px-6 transition-transform duration-150 active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
		disabled={busy}
		onclick={download}
		data-testid="download-my-data"
	>
		{#if busy}
			<Loader class="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
			Preparing your data…
		{:else}
			<Download class="mr-2 h-4 w-4" aria-hidden="true" />
			Download my data
		{/if}
	</Button>
	<div aria-live="polite">
		{#if done}
			<p class="flex items-center gap-1.5 text-sm text-success" in:fade>
				<CheckCircle class="size-4 shrink-0" aria-hidden="true" />
				Downloaded: your account, addresses, orders and what else the store keeps, as a JSON file.
			</p>
		{:else if error}
			<p class="text-sm text-destructive" role="alert" in:fade>{error}</p>
		{/if}
	</div>
</div>
