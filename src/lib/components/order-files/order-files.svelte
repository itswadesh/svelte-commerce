<script lang="ts">
	// The files the shopper sent with their order (GoCommerce D442), on their own order pages. Each
	// link holds the order's key, as the invoice link does, so it opens only for this shopper.
	import { FileText, Image as ImageIcon, Download } from '@lucide/svelte'
	import { fileSize, type OrderFile } from '$lib/order-files.svelte'

	let { files = [], lines = [] }: { files?: OrderFile[] | null; lines?: { id?: string | number; title?: string }[] } = $props()

	function forWhat(f: OrderFile) {
		if (!f.orderLineId) return 'For the whole order'
		const l = (lines ?? []).find((l) => String(l?.id) === f.orderLineId)
		return l?.title ? `For ${l.title}` : 'For an item'
	}
</script>

{#if files?.length}
	<section class="flex flex-col gap-2" data-testid="order-files">
		<h3 class="text-sm font-semibold text-foreground">Files you sent</h3>
		<ul class="flex flex-col gap-2">
			{#each files as f (f.id)}
				<li class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border p-3 text-sm">
					{#if f.contentType?.startsWith('image/')}
						<ImageIcon class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					{:else}
						<FileText class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					{/if}
					<span class="flex min-w-0 flex-1 flex-col">
						<span class="font-medium text-foreground">{f.label}</span>
						<span class="truncate text-xs text-muted-foreground" title={f.filename}>{forWhat(f)} · {f.filename} · {fileSize(f.size)}</span>
					</span>
					{#if f.url}
						<span class="flex shrink-0 items-center gap-1">
							<a
								class="motion-press inline-flex min-h-11 items-center rounded-md px-3 font-medium text-primary underline-offset-2 transition-colors duration-fast hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
								href={f.url}
								target="_blank"
								rel="noopener noreferrer">Open</a
							>
							<a
								class="motion-press inline-flex size-11 items-center justify-center rounded-md text-muted-foreground transition-colors duration-fast hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:size-9"
								href={f.downloadUrl ?? f.url}
								rel="noopener noreferrer"
								aria-label="Download {f.filename}"
							>
								<Download class="size-4" />
							</a>
						</span>
					{/if}
				</li>
			{/each}
		</ul>
	</section>
{/if}
