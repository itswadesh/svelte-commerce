<script lang="ts">
	import { fade } from '$lib/motion'
	import { Camera, KeyRound } from '@lucide/svelte'

	/**
	 * Proof of delivery (GoCommerce D472). While the order is on its way, in a store that asks for
	 * one, the engine sends the 4-digit code the shopper gives the rider at the door; once the rider
	 * has taken a photo of the parcel handed over, its address too. Renders nothing otherwise.
	 */
	type Proof = { otp?: string | null; photoUrl?: string | null } | null | undefined
	let { proof, class: className = '' }: { proof: Proof; class?: string } = $props()
</script>

{#if proof?.otp || proof?.photoUrl}
	<div class="grid gap-3 {className}" data-testid="delivery-proof" in:fade>
		{#if proof?.otp}
			<div class="flex items-center gap-3 rounded-md border border-border bg-muted/20 px-3 py-2">
				<KeyRound class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
				<div>
					<p class="text-xs text-muted-foreground">Delivery code</p>
					<p class="font-mono text-2xl font-semibold tracking-[0.3em] text-foreground" aria-label="Delivery code {proof.otp.split('').join(' ')}">
						{proof.otp}
					</p>
					<p class="text-xs text-muted-foreground">Give this code to the delivery person when your order arrives.</p>
				</div>
			</div>
		{/if}
		{#if proof?.photoUrl}
			<div>
				<p class="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
					<Camera class="size-4" aria-hidden="true" /> Photo taken at delivery
				</p>
				<a
					href={proof.photoUrl}
					target="_blank"
					rel="noopener noreferrer"
					class="block w-40 overflow-hidden rounded-md border border-border transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
				>
					<img src={proof.photoUrl} alt="Your parcel at the door" loading="lazy" width="160" height="160" class="aspect-square w-full object-cover" />
				</a>
			</div>
		{/if}
	</div>
{/if}
