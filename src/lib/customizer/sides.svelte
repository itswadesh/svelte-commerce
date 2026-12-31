<script lang="ts">
	// Front | Back above the canvas: a radiogroup the arrow keys move through. Each side says what
	// it adds to the price once anything is on it, and shows a dot when it has a design.
	import { formatPrice } from '$lib/utils/price'
	import { isEmpty } from './document'
	import type { Designer } from './designer.svelte'
	import { radioTab, roveRadios } from './radio'

	let { designer, currency, announce }: { designer: Designer; currency: string; announce: (message: string) => void } = $props()

	const sides = $derived(designer.setup.sides)

	function pick(key: string, label: string) {
		if (key === designer.side) return
		designer.showSide(key)
		announce(`${label} shown`)
	}
</script>

{#if sides.length > 1}
	<div class="flex shrink-0 justify-center border-b bg-background px-3 py-2">
		<div class="cz-sides inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-muted p-1" role="radiogroup" aria-label="Side to design" tabindex="-1" onkeydown={roveRadios} data-testid="customizer-sides">
			{#each sides as side, i (side.key)}
				{@const on = designer.side === side.key}
				{@const used = !isEmpty(designer.draft.sides[side.key] ?? { version: 1, layers: [] })}
				<button
					type="button"
					role="radio"
					aria-checked={on}
					tabindex={radioTab(on, i, true)}
					class="cz-side motion-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-medium {on
						? 'cz-side--on bg-background text-foreground shadow-z-1'
						: 'text-muted-foreground hover:text-foreground'}"
					data-side={side.key}
					onclick={() => pick(side.key, side.label)}
				>
					{side.label}
					{#if side.charge && side.charge.amount > 0}
						<span class="text-xs tabular-nums {used ? 'text-foreground' : 'text-muted-foreground'}">+{formatPrice(side.charge.amount, currency)}</span>
					{/if}
					{#if used}
						<span class="cz-side-dot size-1.5 rounded-full bg-primary" aria-hidden="true"></span>
						<span class="sr-only">, has your design</span>
					{/if}
				</button>
			{/each}
		</div>
	</div>
{/if}

<style>
	.cz-side {
		transition:
			background-color var(--motion-fast) var(--motion-ease),
			color var(--motion-fast) var(--motion-ease),
			transform var(--motion-fast) var(--motion-ease);
	}
	.cz-side-dot {
		animation: motion-pop-in var(--motion-emphasis) var(--motion-ease) both;
	}
	@media (prefers-reduced-motion: reduce) {
		.cz-side-dot {
			animation: none;
		}
	}
</style>
