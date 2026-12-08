<script lang="ts">
	import { enhance } from '$app/forms'
	import { Check } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label'

	let { data, form } = $props()

	type Product = { id: number; title: string }
	type Found = { values: Record<string, string>; products: Product[]; purchased_on: string }

	// Step two's products, kept here so a refused registration leaves the shopper on the same step.
	let found = $state<Found | null>(null)
	let mode = $state<'order' | 'serial'>('order')
	let busy = $state(false)
	let fileError = $state('')
	$effect(() => {
		if (form && 'products' in form && form.products) found = form as unknown as Found
		if (form && 'values' in form && form.values?.mode) mode = form.values.mode as 'order' | 'serial'
	})

	const today = new Date().toISOString().slice(0, 10)
	const MAX = 10 * 1024 * 1024

	function checkFile(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0]
		fileError = f && f.size > MAX ? 'The invoice is larger than 10 MB. Send a smaller picture or PDF.' : ''
	}

	const submitting = () => {
		busy = true
		return async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => {
			await update({ reset: false })
			busy = false
		}
	}
</script>

<svelte:head>
	<title>Register your warranty</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page-width py-6 md:py-10">
	<div class="mx-auto max-w-xl">
		<h1 class="page-heading">Register your warranty</h1>
		<p class="mt-2 text-sm text-muted-foreground md:text-base">
			Tell us what you bought and add a picture or PDF of the invoice. We check it and email you once it is registered.
		</p>

		{#if form && 'registered' in form && form.registered}
			<div class="appear mt-6 rounded-lg border bg-card p-5 md:p-6" role="status">
				<div class="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
					<Check class="h-5 w-5 text-success" aria-hidden="true" />
				</div>
				<h2 class="text-lg font-semibold text-foreground">Registration sent</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					We have your registration for {form.registered}. You will get an email when we have checked it, and you can follow it under
					<a class="underline underline-offset-2" href="/my/warranty">My account</a>.
				</p>
				<div class="mt-5"><Button href="/products" size="lg">Continue shopping</Button></div>
			</div>
		{:else if !found}
			<form method="POST" action="?/find" class="appear mt-6 space-y-4 rounded-lg border bg-card p-4 md:p-6" use:enhance={submitting}>
				{#if data.allowSerial}
					<fieldset class="grid grid-cols-2 gap-2" aria-label="Where you bought it">
						<label class="choice" class:on={mode === 'order'}>
							<input type="radio" name="mode" value="order" bind:group={mode} class="sr-only" />
							Bought here
						</label>
						<label class="choice" class:on={mode === 'serial'}>
							<input type="radio" name="mode" value="serial" bind:group={mode} class="sr-only" />
							Bought elsewhere
						</label>
					</fieldset>
				{:else}
					<input type="hidden" name="mode" value="order" />
				{/if}

				{#if mode === 'order'}
					<div class="space-y-1.5">
						<Label for="w-order">Order number</Label>
						<Input id="w-order" name="order_number" required autocomplete="off" value={form?.values?.order_number ?? ''} />
					</div>
					<div class="space-y-1.5">
						<Label for="w-contact">Email or phone you ordered with</Label>
						<Input id="w-contact" name="contact" required autocomplete="email" value={form?.values?.contact ?? ''} />
					</div>
				{:else}
					<div class="space-y-1.5">
						<Label for="w-serial">Serial number</Label>
						<Input id="w-serial" name="serial_number" required maxlength={100} autocomplete="off" value={form?.values?.serial_number ?? ''} />
					</div>
					<div class="space-y-1.5">
						<Label for="w-q">Product name</Label>
						<Input id="w-q" name="q" required minlength={2} value={form?.values?.q ?? ''} />
					</div>
				{/if}

				{#if form && 'error' in form && form.error}
					<p class="appear text-sm text-destructive" role="alert">{form.error}</p>
				{/if}
				<Button type="submit" size="lg" class="w-full" disabled={busy}>{busy ? 'Looking…' : 'Continue'}</Button>
			</form>
		{:else}
			<form
				method="POST"
				action="?/register"
				enctype="multipart/form-data"
				class="appear mt-6 space-y-4 rounded-lg border bg-card p-4 md:p-6"
				use:enhance={submitting}
			>
				{#if found.values.mode === 'order'}
					<input type="hidden" name="order_number" value={found.values.order_number} />
					<p class="text-sm text-muted-foreground">Order {found.values.order_number}</p>
				{:else}
					<input type="hidden" name="serial_number" value={found.values.serial_number} />
					<p class="text-sm text-muted-foreground">Serial number {found.values.serial_number}</p>
				{/if}

				<div class="space-y-1.5">
					<Label for="w-product">Product</Label>
					<select id="w-product" name="product_id" required class="field-select">
						{#each found.products as p (p.id)}<option value={p.id}>{p.title}</option>{/each}
					</select>
				</div>
				<div class="space-y-1.5">
					<Label for="w-date">Date of purchase</Label>
					<Input id="w-date" name="purchased_on" type="date" required max={today} value={found.purchased_on} />
				</div>
				<div class="space-y-1.5">
					<Label for="w-file">Invoice</Label>
					<input
						id="w-file"
						name="file"
						type="file"
						required
						accept="image/jpeg,image/png,image/webp,image/heic,application/pdf"
						class="field-file"
						onchange={checkFile}
					/>
					<p class="text-xs text-muted-foreground">A photo or PDF, up to 10 MB.</p>
					{#if fileError}<p class="text-sm text-destructive" role="alert">{fileError}</p>{/if}
				</div>
				<div class="space-y-1.5">
					<Label for="w-name">Your name</Label>
					<Input id="w-name" name="name" required autocomplete="name" />
				</div>
				<div class="grid gap-4 sm:grid-cols-2">
					<div class="space-y-1.5">
						<Label for="w-phone">Phone</Label>
						<Input
							id="w-phone"
							name="phone"
							type="tel"
							required
							autocomplete="tel"
							value={found.values.contact?.includes('@') ? '' : (found.values.contact ?? '')}
						/>
					</div>
					<div class="space-y-1.5">
						<Label for="w-email">Email</Label>
						<Input
							id="w-email"
							name="email"
							type="email"
							required
							autocomplete="email"
							value={found.values.contact?.includes('@') ? found.values.contact : ''}
						/>
					</div>
				</div>

				{#if form && 'registerError' in form && form.registerError}
					<p class="appear text-sm text-destructive" role="alert">{form.registerError}</p>
				{/if}
				<div class="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
					<Button type="button" variant="outline" size="lg" onclick={() => (found = null)}>Back</Button>
					<Button type="submit" size="lg" disabled={busy || !!fileError}>{busy ? 'Sending…' : 'Register warranty'}</Button>
				</div>
			</form>
		{/if}
	</div>
</div>

<style>
	.choice {
		display: flex;
		align-items: center;
		justify-content: center;
		min-height: 44px;
		border: 1px solid hsl(var(--border));
		border-radius: 0.5rem;
		font-size: 0.875rem;
		cursor: pointer;
		transition:
			border-color 150ms ease,
			background-color 150ms ease,
			transform 150ms ease;
	}
	.choice.on {
		border-color: currentColor;
		font-weight: 600;
	}
	.choice:focus-within {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.choice:active {
		transform: scale(0.98);
	}
	.field-select,
	.field-file {
		width: 100%;
		min-height: 44px;
		border: 1px solid hsl(var(--input));
		border-radius: var(--radius, 0.375rem);
		background: transparent;
		padding: 0.375rem 0.75rem;
		font-size: 0.875rem;
		transition: border-color 150ms ease;
	}
	.field-select:focus,
	.field-file:focus {
		outline: 2px solid currentColor;
		outline-offset: 1px;
	}
	.appear {
		animation: appear 220ms ease-out;
	}
	@keyframes appear {
		from {
			opacity: 0;
			transform: translateY(4px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.appear {
			animation: none;
		}
		.choice {
			transition: none;
		}
		.choice:active {
			transform: none;
		}
	}
</style>
