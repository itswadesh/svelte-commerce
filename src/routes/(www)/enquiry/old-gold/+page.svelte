<script lang="ts">
	import { onMount, tick } from 'svelte'
	import { page } from '$app/state'
	import { Check, ImagePlus, Send, X } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label'
	import { Textarea } from '$lib/components/ui/textarea'
	import ErrorSummary from '$lib/components/form/error-summary.svelte'
	import Turnstile from '$lib/components/form/turnstile.svelte'
	import { activeBackendProxy } from '$lib/core/connectors/init'
	import { fade, fly, scale } from '$lib/motion'
	import { ITEM_TYPES, fieldOfRefusal, lightPhoto, oldGoldErrors, type OldGoldField, type OldGoldForm } from '$lib/old-gold'

	/**
	 * A jeweller's old-gold form (GoCommerce D575): the shopper says what they have, and the shop calls
	 * or messages them back. It goes from the browser through the connector's pass-through, so the
	 * engine counts its per-address limit against the shopper, not this server. No price is given.
	 */
	let f = $state<OldGoldForm>({ metal: 'gold', grams: '', purity: '', item_type: '', name: '', phone: '', email: '', body: '' })
	let website = $state('')
	let photo = $state<Blob | null>(null)
	let photoUrl = $state('')
	let photoError = $state('')
	let reading = $state(false)

	const robotCheck = $derived(page.data?.store?.plugins?.turnstile as { active?: boolean; siteKey?: string } | undefined)
	let turnstileToken = $state('')
	let turnstile = $state<Turnstile | null>(null)

	let touched = $state<Partial<Record<OldGoldField, boolean>>>({})
	let submitted = $state(false)
	let loading = $state(false)
	let sent = $state(false)
	let serverError = $state('')
	let serverField = $state<OldGoldField | ''>('')
	let summary = $state<ErrorSummary | null>(null)
	let doneHeading = $state<HTMLHeadingElement | null>(null)

	const errors = $derived(oldGoldErrors(f))
	const shown = (k: OldGoldField) => ((touched[k] || submitted) && errors[k]) || (serverField === k ? serverError : '')
	const LABELS: Record<OldGoldField, string> = {
		metal: 'og-metal', grams: 'og-grams', purity: 'og-purity', item_type: 'og-item', name: 'og-name', phone: 'og-phone', email: 'og-email', body: 'og-body'
	}

	async function choosePhoto(e: Event) {
		const input = e.currentTarget as HTMLInputElement
		const file = input.files?.[0]
		photoError = ''
		if (!file) return
		reading = true
		const light = await lightPhoto(file)
		reading = false
		input.value = ''
		if (!light) {
			photoError = 'That photo could not be opened. Try a JPEG or PNG picture.'
			return
		}
		if (photoUrl) URL.revokeObjectURL(photoUrl)
		photo = light
		photoUrl = URL.createObjectURL(light)
	}

	function dropPhoto() {
		if (photoUrl) URL.revokeObjectURL(photoUrl)
		photo = null
		photoUrl = ''
	}

	async function refuse(message: string, field: OldGoldField | '' = '') {
		serverError = message
		serverField = field
		await tick()
		summary?.focus()
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault()
		if (loading) return
		submitted = true
		serverError = ''
		serverField = ''
		if (Object.values(errors).some(Boolean)) return refuse('')
		if (robotCheck?.active && !turnstileToken) return refuse('Finish the check that you are not a robot, then press Send again.')
		const base = activeBackendProxy()?.path
		if (!base) return refuse('This shop is not taking these enquiries online right now. Call or visit the shop instead.')

		const body = new FormData()
		for (const [k, v] of Object.entries(f)) if (v.trim()) body.set(k, v.trim())
		body.set('website', website)
		if (turnstileToken) body.set('turnstile_token', turnstileToken)
		if (photo) body.set('photo', photo, 'photo.jpg')

		loading = true
		try {
			const res = await fetch(`${base}/x/contact/old-gold`, { method: 'POST', body, headers: { accept: 'application/json' } })
			if (res.ok) {
				sent = true
				await tick()
				doneHeading?.focus()
				return
			}
			turnstile?.reset() // a token is good once, and the engine has spent this one
			if (res.status === 429) return refuse('Too many enquiries from here just now. Wait a minute, then send it again. What you wrote is still here.')
			if (res.status === 404) return refuse('This shop is not taking these enquiries online right now. Call or visit the shop instead.')
			const msg = String((await res.json().catch(() => null))?.error?.message ?? '')
			if (res.status === 400 && msg) return refuse(msg.charAt(0).toUpperCase() + msg.slice(1) + '.', fieldOfRefusal(msg))
			return refuse('Your enquiry did not send. Check your connection and press Send again. What you wrote is still here.')
		} catch {
			turnstile?.reset()
			return refuse('Your enquiry did not send. Check your connection and press Send again. What you wrote is still here.')
		} finally {
			loading = false
		}
	}

	// Until this script runs the form has no handler and the browser would submit it itself, and
	// what was typed is wiped when the page wakes up: the fields stay off until then. method="post"
	// keeps a submit that slips through out of the address bar (this page has no action: a 405).
	let ready = $state(false)
	onMount(() => (ready = true))
</script>

<svelte:head>
	<title>Exchange or sell your old gold</title>
</svelte:head>

<div class="page-width py-6 md:py-10">
	<div class="mx-auto max-w-xl">
		<h1 class="page-heading">Exchange or sell your old gold</h1>
		<p class="mt-2 text-sm text-muted-foreground md:text-base">
			Tell us what you have, and the shop will call or message you back. Nothing is priced on this page.
		</p>

		{#if sent}
			<div in:fade class="mt-6 rounded-lg border bg-card p-5 md:p-6" role="status">
				<div in:scale={{ start: 0.8 }} class="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-success/10">
					<Check class="h-5 w-5 text-success" aria-hidden="true" />
				</div>
				<h2 bind:this={doneHeading} tabindex="-1" class="text-lg font-semibold text-foreground outline-none">Enquiry sent</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					The shop has your details and will contact you on {f.phone.trim() || f.email.trim()}.
				</p>
				<div class="mt-5"><Button href="/products" size="lg">Continue shopping</Button></div>
			</div>
		{:else}
			<form method="post" novalidate onsubmit={submit}>
				<fieldset class="min-w-0 mt-6 space-y-5 rounded-lg border bg-card p-4 md:p-6" data-early-tap disabled={!ready}>
					<ErrorSummary
						bind:this={summary}
						items={[
							...(Object.keys(LABELS) as OldGoldField[]).filter((k) => submitted && shown(k)).map((k) => ({ field: LABELS[k], message: shown(k) })),
							...(serverError && !serverField ? [{ message: serverError }] : [])
						]}
					/>

					<fieldset>
						<legend class="text-sm font-medium text-foreground">Metal</legend>
						<div class="mt-2 grid grid-cols-2 gap-2" id="og-metal">
							{#each [['gold', 'Gold'], ['silver', 'Silver']] as [value, label] (value)}
								<label class="og-chip">
									<input type="radio" name="metal" {value} bind:group={f.metal} class="peer sr-only" />
									<span>{label}</span>
								</label>
							{/each}
						</div>
					</fieldset>

					<fieldset>
						<legend class="text-sm font-medium text-foreground">What is it?</legend>
						<div class="mt-2 flex flex-wrap gap-2" id="og-item">
							{#each ITEM_TYPES as t (t)}
								<label class="og-chip">
									<input type="radio" name="item_type" value={t} bind:group={f.item_type} onchange={() => (touched.item_type = true)} class="peer sr-only" />
									<span>{t}</span>
								</label>
							{/each}
						</div>
						{#if shown('item_type')}<p in:fly={{ y: -2 }} class="mt-1.5 text-sm text-destructive">{shown('item_type')}</p>{/if}
					</fieldset>

					<div class="grid grid-cols-2 gap-3">
						<div class="space-y-1.5">
							<Label for="og-grams">Weight in grams</Label>
							<Input
								id="og-grams"
								inputmode="decimal"
								placeholder="12.5"
								bind:value={f.grams}
								onblur={() => (touched.grams = true)}
								oninput={() => serverField === 'grams' && (serverField = '')}
								aria-invalid={shown('grams') ? 'true' : undefined}
								aria-describedby="og-grams-hint"
								class={shown('grams') ? 'border-destructive' : ''}
							/>
						</div>
						<div class="space-y-1.5">
							<Label for="og-purity">Purity <span class="font-normal text-muted-foreground">(optional)</span></Label>
							<Input id="og-purity" placeholder={f.metal === 'silver' ? '925' : '22K'} maxlength={80} bind:value={f.purity} />
						</div>
						<p id="og-grams-hint" class="col-span-2 text-xs text-muted-foreground {shown('grams') ? 'text-destructive' : ''}">
							{shown('grams') || 'A guess is fine.'}
						</p>
					</div>

					<div class="space-y-1.5">
						<span class="text-sm font-medium text-foreground">Photo <span class="font-normal text-muted-foreground">(optional)</span></span>
						{#if photoUrl}
							<div in:fade class="flex items-center gap-3">
								<img src={photoUrl} alt="Your piece" width="64" height="64" class="h-16 w-16 rounded-md border object-cover" />
								<button type="button" class="og-press inline-flex min-h-11 items-center gap-1.5 rounded-md border px-3 text-sm" onclick={dropPhoto}>
									<X class="h-4 w-4" aria-hidden="true" /> Remove
								</button>
							</div>
						{:else}
							<label class="og-press flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground">
								{#if reading}
									<span class="h-4 w-4 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" aria-hidden="true"></span>
									Getting the photo ready…
								{:else}
									<ImagePlus class="h-4 w-4" aria-hidden="true" /> Add a photo of the piece
								{/if}
								<input type="file" accept="image/*" class="sr-only" onchange={choosePhoto} />
							</label>
						{/if}
						{#if photoError}<p in:fly={{ y: -2 }} class="text-sm text-destructive">{photoError}</p>{/if}
					</div>

					<div class="space-y-1.5">
						<Label for="og-name">Your name</Label>
						<Input
							id="og-name"
							autocomplete="name"
							maxlength={200}
							bind:value={f.name}
							onblur={() => (touched.name = true)}
							aria-invalid={shown('name') ? 'true' : undefined}
							class={shown('name') ? 'border-destructive' : ''}
						/>
						{#if shown('name')}<p in:fly={{ y: -2 }} class="text-sm text-destructive">{shown('name')}</p>{/if}
					</div>

					<div class="grid gap-4 sm:grid-cols-2">
						<div class="space-y-1.5">
							<Label for="og-phone">Phone or WhatsApp</Label>
							<Input
								id="og-phone"
								type="tel"
								inputmode="tel"
								autocomplete="tel"
								bind:value={f.phone}
								onblur={() => (touched.phone = true)}
								oninput={() => serverField === 'phone' && (serverField = '')}
								aria-invalid={shown('phone') ? 'true' : undefined}
								class={shown('phone') ? 'border-destructive' : ''}
							/>
							{#if shown('phone')}<p in:fly={{ y: -2 }} class="text-sm text-destructive">{shown('phone')}</p>{/if}
						</div>
						<div class="space-y-1.5">
							<Label for="og-email">Email <span class="font-normal text-muted-foreground">(optional)</span></Label>
							<Input
								id="og-email"
								type="email"
								inputmode="email"
								autocomplete="email"
								autocapitalize="off"
								spellcheck="false"
								bind:value={f.email}
								onblur={() => (touched.email = true)}
								oninput={() => serverField === 'email' && (serverField = '')}
								aria-invalid={shown('email') ? 'true' : undefined}
								class={shown('email') ? 'border-destructive' : ''}
							/>
							{#if shown('email')}<p in:fly={{ y: -2 }} class="text-sm text-destructive">{shown('email')}</p>{/if}
						</div>
					</div>

					<div class="space-y-1.5">
						<Label for="og-body">Anything else <span class="font-normal text-muted-foreground">(optional)</span></Label>
						<Textarea id="og-body" rows={3} maxlength={5000} placeholder="A good time to call, or what you would like in exchange" bind:value={f.body} class="resize-y" />
					</div>

					<div class="og-trap" aria-hidden="true">
						<label for="og-website">Leave this empty</label>
						<input id="og-website" name="website" type="text" tabindex="-1" autocomplete="off" bind:value={website} />
					</div>

					{#if robotCheck?.active && robotCheck.siteKey}
						<Turnstile bind:this={turnstile} siteKey={robotCheck.siteKey} bind:token={turnstileToken} />
					{/if}

					<Button type="submit" size="lg" class="w-full gap-2 sm:w-auto sm:min-w-44" disabled={loading || reading} aria-busy={loading}>
						{#if loading}
							<span class="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" aria-hidden="true"></span>
							Sending…
						{:else}
							<Send class="h-4 w-4" aria-hidden="true" /> Send enquiry
						{/if}
					</Button>
				</fieldset>
			</form>
		{/if}
	</div>
</div>

<style>
	.og-trap {
		position: absolute;
		left: -10000px;
		width: 1px;
		height: 1px;
		overflow: hidden;
	}
	.og-chip span {
		display: flex;
		min-height: 2.75rem;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		border: 1px solid hsl(var(--input));
		border-radius: var(--radius, 0.375rem);
		padding: 0 0.875rem;
		font-size: 0.875rem;
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			background-color var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			border-color var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			color var(--motion-fast, 150ms) var(--motion-ease, ease-out);
	}
	.og-chip input:checked + span {
		border-color: hsl(var(--foreground));
		background: hsl(var(--foreground));
		color: hsl(var(--background));
	}
	.og-chip input:focus-visible + span {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	.og-press {
		transition:
			transform var(--motion-fast, 150ms) var(--motion-ease, ease-out),
			border-color var(--motion-fast, 150ms) var(--motion-ease, ease-out);
	}
	.og-press:focus-within {
		outline: 2px solid hsl(var(--ring));
		outline-offset: 2px;
	}
	@media (hover: hover) {
		.og-chip:hover span,
		.og-press:hover {
			border-color: hsl(var(--foreground) / 0.4);
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.og-chip:active span,
		.og-press:active {
			transform: scale(0.97);
		}
	}
</style>
