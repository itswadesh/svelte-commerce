<script lang="ts">
	import { onMount, tick } from 'svelte'
	import { page } from '$app/state'
	import { Check, Store } from '@lucide/svelte'
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label'
	import { Textarea } from '$lib/components/ui/textarea'
	import ErrorSummary from '$lib/components/form/error-summary.svelte'
	import { authService } from '$lib/core/services'
	import { fade, fly, scale } from '$lib/motion'

	/**
	 * A seller's application to sell on this store. On GoCommerce it lands as a pending vendor for the
	 * owner to approve (POST /api/vendors/applications, through the connector's joinAsVendor), and the
	 * page exists only while the marketplace plugin is on (+page.ts). No password: the application is
	 * not an account, and the owner opens the seller's login once they approve. The checks mirror the
	 * engine's, so an application that passes here is one the engine takes; the engine still checks.
	 */
	type Field = 'contact' | 'business' | 'email' | 'phone' | 'about'

	const storeName = $derived(String(page.data?.store?.name ?? '').trim())

	let contact = $state('')
	let business = $state('')
	let email = $state('')
	let phone = $state('')
	let about = $state('')

	let touched = $state<Record<Field, boolean>>({ contact: false, business: false, email: false, phone: false, about: false })
	let submitted = $state(false)
	let loading = $state(false)
	let sent = $state(false)
	let sentAs = $state('')
	let serverError = $state('')
	let serverField = $state<'' | Field>('')
	let summary = $state<ErrorSummary | null>(null)
	let doneHeading = $state<HTMLHeadingElement | null>(null)

	const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
	// Characters, as the engine counts them, not UTF-16 units.
	const chars = (s: string) => Array.from(s.trim()).length
	const digits = (s: string) => (s.match(/\d/g) ?? []).length
	const errors = $derived<Record<Field, string>>({
		contact: !contact.trim() ? 'Enter your name' : chars(contact) > 120 ? 'Your name is too long: 120 characters at most' : '',
		business: !business.trim() ? 'Enter the name of your business' : chars(business) > 120 ? 'The business name is too long: 120 characters at most' : '',
		email: !email.trim() ? 'Enter your email, so the store can reply' : !EMAIL.test(email.trim()) ? 'Check the email address: it should look like name@example.com' : '',
		phone: !phone.trim()
			? 'Enter a phone number'
			: /[^\d+\-(). ]/.test(phone.trim())
				? 'Use only digits, spaces and + - ( ) in the phone number'
				: digits(phone) < 7 || digits(phone) > 15
					? 'Check the phone number: it should have 7 to 15 digits'
					: '',
		about: chars(about) > 2000 ? 'This is too long: 2,000 characters at most' : ''
	})
	const FIELDS: Field[] = ['contact', 'business', 'email', 'phone', 'about']
	// An error shows once the seller has left the field or pressed Send, never while they type; one the
	// store's server gave shows beside its field until the seller changes that field.
	const shown = $derived(
		Object.fromEntries(FIELDS.map((f) => [f, (touched[f] || submitted ? errors[f] : '') || (serverField === f ? serverError : '')])) as Record<Field, string>
	)
	const edited = (field: Field) => {
		if (serverField === field) serverField = ''
	}

	/** What went wrong, in words that say what to do about it. */
	function explain(err: unknown): string {
		const e = err as { status?: number; message?: string; name?: string } | null
		if (e?.status === 404 || e?.name === 'NotSupportedError') return 'This store is not taking seller applications right now.'
		if ((e?.status === 400 || e?.status === 409 || e?.status === 429) && e.message) return e.message.charAt(0).toUpperCase() + e.message.slice(1) + '.'
		return 'Your application did not send. Check your connection and press Send again. What you wrote is still here.'
	}

	/** Which field a refusal is about, from the engine's own words ("email is not a valid address"). */
	function fieldOf(err: unknown): '' | Field {
		const e = err as { status?: number; message?: string } | null
		if (e?.status === 409) return 'business'
		if (e?.status !== 400) return ''
		const m = String(e.message ?? '')
		if (/business name/i.test(m)) return 'business'
		if (/your name/i.test(m)) return 'contact'
		if (/email/i.test(m)) return 'email'
		if (/phone/i.test(m)) return 'phone'
		if (/what you sell/i.test(m)) return 'about'
		return ''
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault()
		if (loading) return
		submitted = true
		serverError = ''
		serverField = ''
		if (FIELDS.some((f) => errors[f])) {
			await tick()
			summary?.focus()
			return
		}
		loading = true
		try {
			await authService.joinAsVendor({
				contactName: contact.trim(),
				businessName: business.trim(),
				email: email.trim(),
				phone: phone.trim(),
				about: about.trim()
			} as unknown as Parameters<typeof authService.joinAsVendor>[0])
			sentAs = email.trim()
			sent = true
			await tick()
			doneHeading?.focus()
		} catch (err) {
			serverError = explain(err)
			serverField = fieldOf(err)
			await tick()
			summary?.focus()
		} finally {
			loading = false
		}
	}

	// Until this script runs the form has no handler: the browser would submit it itself, a GET that put
	// what was typed in the address bar, and what was typed is wiped when the page wakes up. The fields
	// stay off until then; method="post" keeps a submit that slips through out of the URL (no action: a 405).
	let ready = $state(false)
	onMount(() => (ready = true))
</script>

<svelte:head>
	<title>Sell with us{storeName ? ` | ${storeName}` : ''}</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="flex justify-center bg-background px-4 py-8 sm:py-16">
	<div class="w-full max-w-lg">
		{#if sent}
			<div in:fade class="rounded-lg border bg-card p-5 shadow-sm sm:p-8" role="status">
				<div in:scale={{ start: 0.8 }} class="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-success/10">
					<Check class="h-5 w-5 text-success" aria-hidden="true" />
				</div>
				<h1 bind:this={doneHeading} tabindex="-1" class="page-heading outline-none">Application sent</h1>
				<p class="mt-2 text-muted-foreground">
					{storeName || 'The store'} has your application. It waits for their review, and your seller login is set up once they approve
					it. Any reply goes to <span class="break-all font-medium text-foreground">{sentAs}</span>.
				</p>
				<div class="mt-6">
					<Button href="/" size="lg" class="w-full sm:w-auto">Back to the shop</Button>
				</div>
			</div>
		{:else}
			<section class="rounded-lg border bg-card p-5 shadow-sm sm:p-8" aria-labelledby="join-title">
				<div class="space-y-2">
					<div class="flex h-11 w-11 items-center justify-center rounded-full bg-muted" aria-hidden="true">
						<Store class="h-5 w-5 text-foreground" />
					</div>
					<h1 id="join-title" class="page-heading">Sell on {storeName || 'this store'}</h1>
					<p class="text-muted-foreground">Tell the store about your business. They review each application before a seller can list products.</p>
				</div>

				<form method="post" novalidate onsubmit={submit} class="mt-6">
					<fieldset class="min-w-0 space-y-4" data-early-tap disabled={!ready}>
						<ErrorSummary
							bind:this={summary}
							items={[
								...(submitted ? FIELDS.filter((f) => shown[f]).map((f) => ({ field: `join-${f}`, message: shown[f] })) : []),
								...(serverError && !serverField ? [{ message: serverError }] : [])
							]}
						/>

						<div class="grid gap-4 sm:grid-cols-2">
							<div class="space-y-1.5">
								<Label for="join-contact">Your name</Label>
								<Input
									id="join-contact"
									name="contactName"
									autocomplete="name"
									maxlength={120}
									bind:value={contact}
									onblur={() => (touched.contact = true)}
									oninput={() => edited('contact')}
									aria-invalid={shown.contact ? 'true' : undefined}
									aria-describedby={shown.contact ? 'join-contact-error' : undefined}
									class="md:h-10 {shown.contact ? 'border-destructive' : ''}"
									required
								/>
								{#if shown.contact}
									<p id="join-contact-error" in:fly={{ y: -2 }} class="text-sm text-destructive">{shown.contact}</p>
								{/if}
							</div>

							<div class="space-y-1.5">
								<Label for="join-business">Business name</Label>
								<Input
									id="join-business"
									name="businessName"
									autocomplete="organization"
									maxlength={120}
									bind:value={business}
									onblur={() => (touched.business = true)}
									oninput={() => edited('business')}
									aria-invalid={shown.business ? 'true' : undefined}
									aria-describedby={shown.business ? 'join-business-error' : undefined}
									class="md:h-10 {shown.business ? 'border-destructive' : ''}"
									required
								/>
								{#if shown.business}
									<p id="join-business-error" in:fly={{ y: -2 }} class="text-sm text-destructive">{shown.business}</p>
								{/if}
							</div>
						</div>

						<div class="grid gap-4 sm:grid-cols-2">
							<div class="space-y-1.5">
								<Label for="join-email">Email</Label>
								<Input
									id="join-email"
									name="email"
									type="email"
									inputmode="email"
									autocomplete="email"
									placeholder="you@example.com"
									autocapitalize="off"
									spellcheck="false"
									bind:value={email}
									onblur={() => (touched.email = true)}
									oninput={() => edited('email')}
									aria-invalid={shown.email ? 'true' : undefined}
									aria-describedby={shown.email ? 'join-email-error' : undefined}
									class="md:h-10 {shown.email ? 'border-destructive' : ''}"
									required
								/>
								{#if shown.email}
									<p id="join-email-error" in:fly={{ y: -2 }} class="text-sm text-destructive">{shown.email}</p>
								{/if}
							</div>

							<div class="space-y-1.5">
								<Label for="join-phone">Phone</Label>
								<Input
									id="join-phone"
									name="phone"
									type="tel"
									inputmode="tel"
									autocomplete="tel"
									bind:value={phone}
									onblur={() => (touched.phone = true)}
									oninput={() => edited('phone')}
									aria-invalid={shown.phone ? 'true' : undefined}
									aria-describedby={shown.phone ? 'join-phone-error' : undefined}
									class="md:h-10 {shown.phone ? 'border-destructive' : ''}"
									required
								/>
								{#if shown.phone}
									<p id="join-phone-error" in:fly={{ y: -2 }} class="text-sm text-destructive">{shown.phone}</p>
								{/if}
							</div>
						</div>

						<div class="space-y-1.5">
							<Label for="join-about">What do you sell? <span class="font-normal text-muted-foreground">(optional)</span></Label>
							<Textarea
								id="join-about"
								name="about"
								rows={4}
								maxlength={2000}
								bind:value={about}
								onblur={() => (touched.about = true)}
								oninput={() => edited('about')}
								aria-invalid={shown.about ? 'true' : undefined}
								aria-describedby={shown.about ? 'join-about-error' : undefined}
								class="min-h-24 resize-y {shown.about ? 'border-destructive' : ''}"
							/>
							{#if shown.about}
								<p id="join-about-error" in:fly={{ y: -2 }} class="text-sm text-destructive">{shown.about}</p>
							{/if}
						</div>

						<!-- Keeps its width while sending, so the row does not jump. -->
						<Button type="submit" size="lg" class="w-full gap-2 px-6 sm:w-auto sm:min-w-48" disabled={loading} aria-busy={loading}>
							{#if loading}
								<span class="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground" aria-hidden="true"
								></span>
								Sending…
							{:else}
								Send application
							{/if}
						</Button>
					</fieldset>
				</form>
			</section>
		{/if}
	</div>
</div>
