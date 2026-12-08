<script lang="ts">
	// One file the store asks for (GoCommerce D444): what to upload, whether it is required, and the
	// file once chosen, with Replace and Remove. It only draws and reports: the caller decides whether
	// a choice is sent at once (a bag line, checkout) or kept until the product is added (a product
	// page). Files may be medical, so nothing is previewed here, only the name.
	import { Paperclip, FileText, Image as ImageIcon, X } from '@lucide/svelte'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade, slide } from '$lib/motion'
	import { fileSize, inputAccept, precheck, type OrderFileAccept } from '$lib/order-files.svelte'

	let {
		label,
		required = false,
		accept = 'images_pdf',
		maxBytes = 10 << 20,
		current = null,
		busy = false,
		error = '',
		hint = '',
		compact = false,
		onchoose,
		onremove
	}: {
		label: string
		required?: boolean
		accept?: OrderFileAccept
		maxBytes?: number
		current?: { filename: string; size: number; contentType?: string } | null
		busy?: boolean
		error?: string
		hint?: string
		compact?: boolean
		onchoose: (file: File) => void
		onremove?: () => void
	} = $props()

	let input = $state<HTMLInputElement | null>(null)
	let local = $state('')
	const shown = $derived(local || error)
	const id = `of-${Math.random().toString(36).slice(2, 9)}`

	function chosen(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0]
		e.currentTarget.value = ''
		if (!file) return
		local = precheck(file, accept, maxBytes)
		if (!local) onchoose(file)
	}

	const kinds = $derived(accept === 'images' ? 'A photo' : accept === 'pdf' ? 'A PDF' : 'A photo or PDF')
</script>

<div class="flex flex-col gap-1.5 {compact ? 'text-xs' : 'text-sm'}" data-testid="order-file">
	<div class="flex flex-wrap items-center gap-x-3 gap-y-1">
		<span class="font-medium text-foreground">
			{label}
			<span class="font-normal text-muted-foreground">{required ? '(required)' : '(optional)'}</span>
		</span>
	</div>

	{#if current}
		<div
			class="flex min-h-11 min-w-0 items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5"
			in:fade
		>
			{#if current.contentType?.startsWith('image/')}
				<ImageIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			{:else}
				<FileText class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
			{/if}
			<span class="min-w-0 flex-1 truncate text-foreground" title={current.filename}>{current.filename}</span>
			<span class="shrink-0 text-muted-foreground">{fileSize(current.size)}</span>
			{#if busy}
				<Spinner label="Sending your file" />
			{:else}
				<button
					type="button"
					class="motion-press shrink-0 rounded-md px-2 py-1 font-medium text-primary underline-offset-2 transition-colors duration-fast hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
					onclick={() => input?.click()}
				>
					Replace
				</button>
				{#if onremove}
					<button
						type="button"
						class="motion-press -mr-1 flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors duration-fast hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
						aria-label="Remove {current.filename}"
						onclick={onremove}
					>
						<X class="size-4" />
					</button>
				{/if}
			{/if}
		</div>
	{:else}
		<button
			type="button"
			class="motion-press flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-dashed border-border px-3 py-2 font-medium text-foreground transition-colors duration-fast ease-standard hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 sm:w-auto sm:justify-start"
			disabled={busy}
			onclick={() => input?.click()}
			aria-describedby="{id}-hint"
		>
			{#if busy}
				<Spinner label="Sending your file" />
				Sending…
			{:else}
				<Paperclip class="size-4 shrink-0" aria-hidden="true" />
				Choose a file
			{/if}
		</button>
	{/if}

	<span id="{id}-hint" class="text-xs text-muted-foreground">
		{kinds}, up to {Math.round(maxBytes / (1 << 20))} MB. Only the store can see it.{hint ? ` ${hint}` : ''}
	</span>

	{#if shown}
		<p class="text-xs text-destructive" role="alert" transition:slide>{shown}</p>
	{/if}

	<input bind:this={input} type="file" class="sr-only" tabindex="-1" aria-label={label} accept={inputAccept(accept)} onchange={chosen} />
</div>
