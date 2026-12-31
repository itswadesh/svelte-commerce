<script lang="ts">
	import { Button } from '$lib/components/ui/button'
	import { Input } from '$lib/components/ui/input'
	import { Label } from '$lib/components/ui/label'
	import Spinner from '$lib/components/common/spinner.svelte'
	import { fade } from '$lib/motion'
	import { formatPrice } from '$lib/utils/price'
	import { readUpiLink } from '$lib/checkout/upi-link'
	import { orderService } from '$lib/core/services/index.js'
	import { Check, CheckCircle2, Copy, Download, Smartphone } from '@lucide/svelte'

	/**
	 * Pay by UPI (GoCommerce D277): the order is placed and unpaid, and the money goes straight to the
	 * shop's own UPI ID. The engine hands the order its payment as a upi:// link, with the amount and
	 * the order number as the note, and the same link as a QR code. The shopper then types the
	 * 12-digit UPI reference their app shows, and the shop checks it against its bank before marking
	 * the order paid.
	 *
	 * UPI apps refuse a link that opens them with an amount for a personal UPI ID ("declined for
	 * security reasons", T169), and nearly every shop's ID is a personal one. So the QR code and the
	 * ID, amount and note to pay by hand come first for everyone, and the one-tap button is offered
	 * only when the link is a merchant payment. The engine draws the QR as SVG from the link alone,
	 * so it is safe to put in the page.
	 */
	type Order = {
		orderNo: string
		total: number
		currencyCode?: string
		paymentReference?: string | null
		upi?: { url: string; qrSvg: string; vpa: string; payee?: string } | null
	}
	let { order }: { order: Order } = $props()

	let reference = $state('')
	let sent = $state('')
	let busy = $state(false)
	let error = $state('')
	$effect.pre(() => {
		// The reference the shop already has, so a shopper back on the page sees it, not an empty box.
		sent = order?.paymentReference ?? ''
	})

	const link = $derived(readUpiLink(order.upi?.url))
	const amount = $derived(formatPrice(order.total, order.currencyCode || 'INR'))
	// What the shopper types into their app: the link's own figure, which is what the QR asks for.
	const amountToPay = $derived(link.amount || Number(order.total || 0).toFixed(2))
	const note = $derived(link.note || order.orderNo)
	const payee = $derived(order.upi?.payee || order.upi?.vpa || '')
	const digits = $derived(reference.replace(/[\s-]/g, ''))
	const canLink = typeof (orderService as any)?.submitUpiReference === 'function'

	// Each copy answers on its own button. Where the browser refuses the clipboard, the value is
	// selected instead, so a long press copies it.
	type Copyable = 'vpa' | 'amount'
	let copied = $state<Copyable | ''>('')
	let copyTimer: ReturnType<typeof setTimeout> | undefined
	async function copy(what: Copyable, text: string, valueId: string) {
		try {
			await navigator.clipboard.writeText(text)
			copied = what
			clearTimeout(copyTimer)
			copyTimer = setTimeout(() => (copied = ''), 2000)
		} catch {
			copied = ''
			const el = document.getElementById(valueId)
			if (el) window.getSelection()?.selectAllChildren(el)
		}
	}

	// A shopper paying on the phone that has their UPI app cannot point its camera at this screen.
	// Saved as a picture, the code can be picked from the gallery in the app's scanner, which pays
	// it as a scanned QR code, not as a refused link. An iPhone keeps a download in Files, where the
	// apps do not look, so there it goes to the share sheet's Save Image.
	let saving = $state(false)
	let saved = $state(false)
	let saveFailed = $state(false)
	async function qrPicture(): Promise<Blob> {
		const size = 600
		const pad = 40
		const svg = order.upi!.qrSvg.replace('<svg ', `<svg width="${size}" height="${size}" `)
		const src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
		try {
			const img = new Image()
			img.src = src
			await img.decode()
			const canvas = document.createElement('canvas')
			canvas.width = size + pad * 2
			canvas.height = size + pad * 2 + 80
			const g = canvas.getContext('2d')
			if (!g) throw new Error('no canvas')
			g.fillStyle = '#fff'
			g.fillRect(0, 0, canvas.width, canvas.height)
			g.drawImage(img, pad, pad, size, size)
			g.fillStyle = '#000'
			g.textAlign = 'center'
			g.font = '600 30px system-ui, sans-serif'
			g.fillText(`Pay ${amount} by UPI`, canvas.width / 2, size + pad + 30)
			g.font = '24px system-ui, sans-serif'
			g.fillText(`${order.upi!.vpa} · note ${note}`, canvas.width / 2, size + pad + 70)
			return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/png'))
		} finally {
			URL.revokeObjectURL(src)
		}
	}
	const onApple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
	async function saveQr() {
		if (saving) return
		saving = true
		saveFailed = false
		try {
			const blob = await qrPicture()
			const name = `upi-${note || 'payment'}.png`
			const file = new File([blob], name, { type: 'image/png' })
			if (onApple() && navigator.canShare?.({ files: [file] })) {
				await navigator.share({ files: [file], title: `Pay ${amount} by UPI` })
			} else {
				const a = document.createElement('a')
				a.href = URL.createObjectURL(blob)
				a.download = name
				document.body.append(a)
				a.click()
				a.remove()
				setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
			}
			saved = true
		} catch (err) {
			// Closing the share sheet is not a failure.
			if ((err as { name?: string })?.name !== 'AbortError') saveFailed = true
		} finally {
			saving = false
		}
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault()
		if (busy) return
		if (!/^\d{12}$/.test(digits)) {
			error = !digits
				? 'Enter the 12-digit UPI reference from your UPI app.'
				: /\D/.test(digits)
					? "A UPI reference has only digits. Copy the 12-digit number from the payment's details in your UPI app."
					: `A UPI reference is 12 digits; this has ${digits.length}. Check the payment's details in your UPI app.`
			return
		}
		busy = true
		error = ''
		try {
			const updated = await (orderService as any).submitUpiReference({ orderNo: order.orderNo, reference: digits })
			sent = updated?.paymentReference || digits
			reference = ''
		} catch (err) {
			error = (err as { message?: string })?.message || 'The reference could not be sent. Please try again.'
		} finally {
			busy = false
		}
	}

	const press = 'transition-transform duration-150 active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100'
</script>

{#snippet detail(label: string, value: string, testid: string, what?: Copyable)}
	<!-- Label over value on the left, the copy button on the right: it fits a 360 px screen in one row. -->
	<div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 p-3">
		<dt class="text-xs text-muted-foreground">{label}</dt>
		<dd id={testid} class="col-start-1 select-all text-sm font-semibold text-foreground [overflow-wrap:anywhere]" data-testid={testid}>
			<!-- A UPI ID too long for its row breaks after the @, not inside the bank's name. -->
			{#if what === 'vpa' && value.includes('@')}
				{@const at = value.indexOf('@') + 1}
				{value.slice(0, at)}<wbr />{value.slice(at)}
			{:else}
				{value}
			{/if}
		</dd>
		{#if what}
			<dd class="col-start-2 row-span-2 row-start-1">
				<Button
					type="button"
					variant="outline"
					class="h-11 min-w-24 gap-2 px-3 {press}"
					aria-label={what === 'vpa' ? 'Copy UPI ID' : 'Copy amount'}
					onclick={() => copy(what, what === 'amount' ? amountToPay : value, testid)}
					data-testid={what === 'vpa' ? 'upi-copy' : 'upi-copy-amount'}
				>
					{#if copied === what}
						<span class="flex items-center gap-2" in:fade><Check class="size-4 text-success" aria-hidden="true" />Copied</span>
					{:else}
						<span class="flex items-center gap-2" in:fade><Copy class="size-4" aria-hidden="true" />Copy</span>
					{/if}
				</Button>
			</dd>
		{/if}
	</div>
{/snippet}

{#if order?.upi}
	<!-- The panel lays itself out by its own width, not the screen's: on My orders it sits in the
	     narrow right column at desktop widths, where the QR beside the UPI ID left the ID's box a
	     few pixels wide and pushed its Copy buttons past the page's edge. -->
	<section class="upi-pay rounded-md border border-border bg-background p-3 text-left sm:p-6" aria-labelledby="upi-pay" data-testid="upi-pay">
		<h2 id="upi-pay" class="mb-1 text-lg font-semibold text-foreground">Pay {amount} by UPI</h2>
		<p class="mb-4 text-sm text-muted-foreground">
			Pay {amount} to {payee} from your UPI app: scan the QR code, or pay the UPI ID by hand. Then enter the 12-digit UPI reference below so the store can
			confirm your payment.
		</p>

		{#if link.oneTap}
			<!-- A merchant payment only (see readUpiLink). Where a pointer is a mouse, upi:// opens nothing, so it is hidden; a device that reports neither keeps it. -->
			<div class="mb-4 [@media(pointer:fine)]:hidden" data-testid="upi-one-tap">
				<Button href={order.upi.url} data-testid="upi-app-button" class="h-12 w-full gap-2 text-base font-semibold sm:w-auto {press}">
					<Smartphone class="size-5" aria-hidden="true" />
					Pay in UPI app
				</Button>
				<p class="mt-2 text-xs text-muted-foreground">If your app does not open the payment, scan or save the QR code, or pay the UPI ID below.</p>
			</div>
		{/if}

		<div class="upi-pay__split flex flex-col items-center gap-5">
			<!-- Absent only if the engine could not draw it; the UPI ID and amount still pay. -->
			{#if order.upi.qrSvg}
				<div class="flex shrink-0 flex-col items-center gap-2">
					<figure class="flex flex-col items-center gap-2">
						<div
							class="size-48 rounded-md border border-border bg-white p-2 sm:size-56 [&>svg]:h-full [&>svg]:w-full"
							role="img"
							aria-label="QR code to pay {amount} to {payee} by UPI, UPI ID {order.upi.vpa}"
							data-testid="upi-qr"
						>
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- drawn by the engine from the payment link -->
							{@html order.upi.qrSvg}
						</div>
						<figcaption class="max-w-56 text-center text-sm text-muted-foreground">
							<span class="[@media(pointer:fine)]:hidden"
								>Paying on this phone? Save the QR code, then choose it from your gallery in your UPI app's scanner.</span
							>
							<span class="hidden [@media(pointer:fine)]:inline" data-testid="upi-scan-hint">Scan this code with your phone's UPI app.</span>
						</figcaption>
					</figure>
					<Button
						type="button"
						variant="outline"
						class="h-11 gap-2 {press}"
						onclick={saveQr}
						disabled={saving}
						aria-busy={saving}
						data-testid="upi-save-qr"
					>
						{#if saving}
							<span class="flex items-center gap-2" in:fade><Spinner label="Saving" /> Saving…</span>
						{:else if saved}
							<span class="flex items-center gap-2" in:fade><Check class="size-4 text-success" aria-hidden="true" />QR code saved</span>
						{:else}
							<span class="flex items-center gap-2" in:fade><Download class="size-4" aria-hidden="true" />Save QR code</span>
						{/if}
					</Button>
					{#if saveFailed}
						<p class="max-w-56 text-center text-xs text-destructive" role="alert" in:fade>
							The QR code could not be saved here. Take a screenshot of it instead.
						</p>
					{/if}
				</div>
			{/if}

			<div class="w-full min-w-0 flex-1" data-testid="upi-manual">
				<h3 class="mb-2 text-sm font-semibold text-foreground">Or pay the UPI ID</h3>
				<dl class="divide-y divide-border rounded-md border border-border">
					{@render detail('UPI ID', order.upi.vpa, 'upi-vpa', 'vpa')}
					{@render detail('Amount', amount, 'upi-amount', 'amount')}
					{@render detail('Note', note, 'upi-note')}
				</dl>
				<span class="sr-only" role="status">{copied === 'vpa' ? 'UPI ID copied' : copied === 'amount' ? 'Amount copied' : ''}</span>
				<ol class="mt-3 list-decimal space-y-1 pl-5 text-sm text-muted-foreground" data-testid="upi-steps">
					<li>Open your UPI app and choose to pay a UPI ID.</li>
					<li>Pay to {order.upi.vpa}, exactly {amount}, with {note} as the note.</li>
					<li>When it is paid, find the 12-digit UPI reference in the payment's details and enter it below.</li>
				</ol>
			</div>
		</div>

		{#if canLink}
			<form class="mt-5 border-t border-border pt-4" onsubmit={submit} novalidate>
				{#if sent}
					<p class="mb-3 flex items-start gap-2 text-sm text-foreground" role="status" in:fade data-testid="upi-reference-sent">
						<CheckCircle2 class="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
						<span>We have your UPI reference {sent}. The store will confirm your payment once it checks it. You can correct it below.</span>
					</p>
				{/if}
				<Label for="upi-reference" class="mb-1.5 block">UPI reference (12 digits)</Label>
				<p id="upi-reference-help" class="mb-2 text-xs text-muted-foreground">
					Google Pay calls it the UPI transaction ID, PhonePe the UTR, and Paytm the UPI Ref. No.
				</p>
				<div class="upi-pay__reference flex flex-col gap-2">
					<Input
						id="upi-reference"
						name="upi-reference"
						bind:value={reference}
						inputmode="numeric"
						autocomplete="off"
						maxlength={16}
						placeholder="e.g. 412345678901"
						aria-invalid={!!error}
						aria-describedby={error ? 'upi-reference-help upi-reference-error' : 'upi-reference-help'}
						class="h-11 aria-[invalid=true]:border-destructive sm:flex-1"
						data-testid="upi-reference"
					/>
					<Button type="submit" variant="outline" disabled={busy} aria-busy={busy} class="h-11 shrink-0 {press}" data-testid="upi-reference-send">
						{#if busy}
							<span class="flex items-center gap-2" in:fade><Spinner label="Sending" /> Sending…</span>
						{:else}
							<span in:fade>{sent ? 'Update reference' : 'Send reference'}</span>
						{/if}
					</Button>
				</div>
				{#if error}
					<p id="upi-reference-error" class="mt-2 text-sm text-destructive" role="alert" in:fade data-testid="upi-reference-error">{error}</p>
				{/if}
			</form>
		{/if}
	</section>
{/if}

<style>
	.upi-pay {
		container-type: inline-size;
	}
	/* The QR (14rem) and the gap beside a UPI ID box of about 16rem, room for an ID and its Copy button. */
	@container (min-width: 31rem) {
		.upi-pay__split {
			flex-direction: row;
			align-items: flex-start;
		}
	}
	/* The reference and its button side by side once the field still shows its whole example. */
	@container (min-width: 24rem) {
		.upi-pay__reference {
			flex-direction: row;
			max-width: 28rem;
		}
	}
</style>
