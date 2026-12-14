<script lang="ts">
	// The order's steps (GoCommerce D577): a green tick on each one done, the time it happened in
	// the store's own time zone, and the step the order is at now picked out. The engine decides
	// every step; nothing here guesses. Renders nothing from a backend that sends no steps.
	import { Check, X } from '@lucide/svelte'

	type Step = { key: string; label: string; done: boolean; current: boolean; at: string | null }
	let { order, class: klass = '' }: { order: any; class?: string } = $props()

	const steps: Step[] = $derived(order?.progress?.steps ?? [])
	const zone: string | undefined = $derived(order?.progress?.timeZone || undefined)
	const ENDINGS = new Set(['cancelled', 'returned', 'refunded'])

	function when(at: string | null) {
		if (!at) return ''
		const d = new Date(at)
		try {
			return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: zone }).format(d)
		} catch {
			return d.toLocaleString()
		}
	}
</script>

{#if steps.length}
	<ol class="order-steps {klass}" aria-label="Order progress">
		{#each steps as step, i (step.key)}
			{@const ending = ENDINGS.has(step.key)}
			<li class="relative flex gap-3 pb-6 last:pb-0" aria-current={step.current ? 'step' : undefined}>
				{#if i < steps.length - 1}
					<span
						class="absolute bottom-0 left-[13px] top-7 w-0.5 transition-colors duration-300 motion-reduce:transition-none {step.done
							? 'bg-success'
							: 'bg-muted'}"
						aria-hidden="true"
					></span>
				{/if}
				<span
					class="relative z-[1] flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 transition-[transform,background-color,border-color] duration-200 motion-reduce:transition-colors
						{step.done
						? ending
							? 'border-muted-foreground bg-muted-foreground text-background'
							: 'border-success bg-success text-white'
						: 'border-muted bg-background'}
						{step.current ? 'scale-110 ring-4 motion-reduce:scale-100 ' + (ending ? 'ring-muted' : 'ring-success/20') : ''}"
					aria-hidden="true"
				>
					{#if step.done}
						{#if ending}
							<X class="h-4 w-4" strokeWidth={3} />
						{:else}
							<Check class="h-4 w-4" strokeWidth={3} />
						{/if}
					{/if}
				</span>
				<div class="min-w-0 flex-1 pt-0.5">
					<p class="text-sm {step.done ? 'text-foreground' : 'text-muted-foreground'} {step.current ? 'font-semibold' : ''}">
						{step.label}
						<span class="sr-only">{step.done ? '(done)' : '(not yet)'}</span>
					</p>
					{#if step.at}
						<time class="text-xs text-muted-foreground" datetime={step.at}>{when(step.at)}</time>
					{/if}
				</div>
			</li>
		{/each}
	</ol>
{/if}
