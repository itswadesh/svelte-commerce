<script lang="ts">
	import { onMount } from 'svelte'
	import { Button } from '$lib/components/ui/button'
	import { Label } from '$lib/components/ui/label'
	import { Textarea } from '$lib/components/ui/textarea'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade, slide } from '$lib/motion'
	import { orderService } from '$lib/core/services/index.js'
	import { CheckCircle2, FileText, Image as ImageIcon, MessageSquare, Paperclip, Send, X } from '@lucide/svelte'

	/**
	 * Messages about an order (GoCommerce D448, connector 0.82). The store's thread comes first,
	 * then one per seller with items on the order; the shopper picks whom to write to. Shown only
	 * while the store has the `order-messages` plugin on: the connector answers null otherwise, and
	 * this renders nothing. Attachments open through the order's key, never a public link.
	 */
	type MessageFile = { id: string; filename: string; contentType: string; size: number; url: string }
	type Message = { id: string; sellerId: string | null; author: 'shopper' | 'store' | 'seller'; body: string; files: MessageFile[]; createdAt: string }
	type Thread = { sellerId: string | null; name: string; messages: Message[] }

	let { orderNo = '' }: { orderNo?: string } = $props()

	const MAX_FILES = 3
	const MAX_BYTES = 5 * 1024 * 1024
	const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
	// The engine's refusals, in the shopper's words. 429's own sentence names the minutes to wait.
	const REFUSED: Record<number, string> = {
		409: 'This store is not taking messages on orders at the moment.',
		413: 'A file is too large. Each file can be at most 5 MB.',
		415: 'Only photos (JPEG, PNG or WebP) and PDFs can be attached.',
		429: 'You have sent several messages in a short time. Please wait a few minutes and try again.'
	}

	let threads = $state<Thread[] | null>(null)
	let current = $state(0)
	let body = $state('')
	let files = $state<File[]>([])
	let busy = $state(false)
	let error = $state('')
	let sent = $state(false)

	const thread = $derived(threads?.[current] ?? null)

	onMount(async () => {
		if (!orderNo || typeof (orderService as any)?.listMessages !== 'function') return
		threads = await (orderService as any).listMessages({ orderNo }).catch(() => null)
	})

	function size(bytes: number) {
		if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`
		return `${Math.max(1, Math.round(bytes / (1 << 10)))} KB`
	}

	function when(at: string) {
		const d = new Date(at)
		return isNaN(d.getTime()) ? '' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
	}

	function from(m: Message) {
		return m.author === 'shopper' ? 'You' : thread?.name || 'The store'
	}

	function addFiles(e: Event) {
		const input = e.currentTarget as HTMLInputElement
		error = ''
		for (const file of Array.from(input.files ?? [])) {
			if (files.length >= MAX_FILES) {
				error = `You can attach up to ${MAX_FILES} files.`
				break
			}
			if (!TYPES.includes(file.type)) {
				error = REFUSED[415]
				continue
			}
			if (file.size > MAX_BYTES) {
				error = `${file.name} is larger than 5 MB.`
				continue
			}
			files = [...files, file]
		}
		input.value = ''
	}

	async function send(e: SubmitEvent) {
		e.preventDefault()
		if (busy || !thread) return
		if (!body.trim() && !files.length) return void (error = 'Write a message or attach a file.')
		busy = true
		error = ''
		sent = false
		try {
			const made: Message = await (orderService as any).postMessage({ orderNo, body, sellerId: thread.sellerId, files })
			threads = threads!.map((t, i) => (i === current ? { ...t, messages: [...t.messages, made] } : t))
			body = ''
			files = []
			sent = true
		} catch (err) {
			const { status, message } = (err ?? {}) as { status?: number; message?: string }
			error =
				(status && REFUSED[status]) ||
				(message ? message.charAt(0).toUpperCase() + message.slice(1) : '') ||
				'Your message could not be sent. Please try again.'
		} finally {
			busy = false
		}
	}
</script>

{#if threads?.length}
	<section class="rounded-md border border-border bg-background p-4 text-left sm:p-6" aria-labelledby="order-messages-heading" data-testid="order-messages">
		<h2 id="order-messages-heading" class="flex items-center gap-2 text-base font-semibold text-foreground">
			<MessageSquare class="size-5 shrink-0 text-primary" aria-hidden="true" />
			Messages
		</h2>

		{#if threads.length > 1}
			<div class="mt-3 flex flex-wrap gap-2" role="group" aria-label="Write to">
				{#each threads as t, i (t.sellerId ?? 'store')}
					<button
						type="button"
						class="min-h-11 max-w-full truncate rounded-full border px-4 text-sm transition-[color,background-color,border-color,transform] duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:active:scale-100 {i === current
							? 'border-primary bg-primary text-primary-foreground'
							: 'border-border bg-background text-foreground hover:border-primary'}"
						aria-pressed={i === current}
						onclick={() => {
							current = i
							error = ''
							sent = false
						}}
					>
						{t.name || 'The store'}{#if t.messages.length}<span class="ml-1 opacity-80">({t.messages.length})</span>{/if}
					</button>
				{/each}
			</div>
		{/if}

		{#if thread}
			{#if thread.messages.length}
				<ol class="mt-4 space-y-3" aria-label="Messages with {thread.name || 'the store'}">
					{#each thread.messages as m (m.id)}
						<li class="flex {m.author === 'shopper' ? 'justify-end' : 'justify-start'}" in:slide>
							<div
								class="max-w-[85%] rounded-lg px-3 py-2 text-sm {m.author === 'shopper'
									? 'bg-primary/10 text-foreground'
									: 'border border-border bg-muted/30 text-foreground'}"
							>
								<p class="text-xs font-medium text-muted-foreground">
									{from(m)}{#if when(m.createdAt)}{' · '}<time datetime={m.createdAt}>{when(m.createdAt)}</time>{/if}
								</p>
								{#if m.body}<p class="mt-1 whitespace-pre-wrap break-words">{m.body}</p>{/if}
								{#if m.files.length}
									<ul class="mt-2 space-y-1">
										{#each m.files as f (f.id)}
											<li>
												<a
													href={f.url}
													target="_blank"
													rel="noopener"
													class="inline-flex min-h-11 max-w-full items-center gap-2 rounded-md px-1 text-primary underline-offset-2 transition-colors duration-150 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
												>
													{#if f.contentType.startsWith('image/')}
														<ImageIcon class="size-4 shrink-0" aria-hidden="true" />
													{:else}
														<FileText class="size-4 shrink-0" aria-hidden="true" />
													{/if}
													<span class="break-all">{f.filename}</span>
													<span class="shrink-0 text-xs text-muted-foreground">{size(f.size)}</span>
												</a>
											</li>
										{/each}
									</ul>
								{/if}
							</div>
						</li>
					{/each}
				</ol>
			{:else}
				<p class="mt-3 text-sm text-muted-foreground">Write to {thread.name || 'the store'} about this order. Their answer appears here.</p>
			{/if}

			<form class="mt-4 space-y-3" onsubmit={send} novalidate>
				<div class="space-y-2">
					<Label for="order-message-body">Your message to {thread.name || 'the store'}</Label>
					<Textarea id="order-message-body" bind:value={body} rows={3} maxlength={2000} oninput={() => (sent = false)} />
				</div>

				{#if files.length}
					<ul class="flex flex-wrap gap-2" aria-label="Files to send">
						{#each files as f, i (f.name + i)}
							<li class="flex max-w-full items-center gap-1 rounded-full border border-border py-1 pl-3 pr-1 text-xs" in:fade>
								<span class="truncate">{f.name}</span>
								<button
									type="button"
									class="flex size-9 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-150 hover:bg-muted active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none motion-reduce:active:scale-100"
									aria-label="Remove {f.name}"
									onclick={() => (files = files.filter((_, j) => j !== i))}
								>
									<X class="size-4" aria-hidden="true" />
								</button>
							</li>
						{/each}
					</ul>
				{/if}

				<div class="flex flex-wrap items-center gap-2">
					{#if files.length < MAX_FILES}
						<label
							class="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground transition-[border-color,transform] duration-150 hover:border-primary active:scale-95 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring motion-reduce:transition-none motion-reduce:active:scale-100"
						>
							<Paperclip class="size-4" aria-hidden="true" />
							Attach photos or PDFs
							<input type="file" class="sr-only" accept={TYPES.join(',')} multiple onchange={addFiles} data-testid="order-message-files" />
						</label>
					{/if}
					<Button
						type="submit"
						class="ml-auto h-11 gap-2 transition-transform duration-150 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100"
						disabled={busy}
						aria-busy={busy}
					>
						{#if busy}
							<span class="flex items-center gap-2" in:fade><Spinner label="Sending your message" /> Sending…</span>
						{:else}
							<span class="flex items-center gap-2" in:fade><Send class="size-4" aria-hidden="true" /> Send</span>
						{/if}
					</Button>
				</div>
				<p class="text-xs text-muted-foreground">Up to 3 photos or PDFs, 5 MB each.</p>

				{#if error}
					<p class="text-sm text-destructive" role="alert" in:fade>{error}</p>
				{:else if sent}
					<p class="flex items-center gap-2 text-sm font-medium text-success" role="status" in:fade>
						<CheckCircle2 class="size-4" aria-hidden="true" />Message sent.
					</p>
				{/if}
			</form>
		{/if}
	</section>
{/if}
