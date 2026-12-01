<script lang="ts">
	import { page } from '$app/state'
	import { Award, BadgeCheck, RotateCcw, ShieldCheck } from '@lucide/svelte'
	import { storeTrustBadges } from './trust-badges'

	// storeOnly: the product page shows badges only where the store wrote its own.
	let { storeOnly = false }: { storeOnly?: boolean } = $props()

	const icons = [ShieldCheck, RotateCcw, Award]
	const own = $derived(storeTrustBadges(page.data?.store?.plugins?.trustBadges))
	const badges = $derived(
		own
			? own.map((text, i) => ({ icon: icons[i] ?? BadgeCheck, top: text, bottom: '' }))
			: storeOnly
				? []
				: [
						{ icon: ShieldCheck, top: '100% Secure', bottom: 'Payments' },
						{ icon: RotateCcw, top: 'Easy', bottom: 'Returns' },
						{ icon: Award, top: 'Quality', bottom: 'Assurance' }
					]
	)
</script>

<!-- One short strip: three 110px tiles of 40px icons pushed the cart's total a screen down on phones. -->
{#if badges.length}
	<div class="grid gap-2" style:grid-template-columns="repeat({Math.min(badges.length, 3)}, minmax(0, 1fr))" data-testid="trust-badges">
		{#each badges as badge, i (i)}
			<!-- A store's own one-line badge stacks under its icon on phones too, so a long word has the tile's width. -->
			<div
				class="flex items-center justify-center gap-1.5 rounded-md border border-border bg-muted/40 px-1 py-2 sm:flex-col sm:gap-2 sm:py-3 sm:text-center"
				class:flex-col={!badge.bottom}
				class:text-center={!badge.bottom}
			>
				<badge.icon class="size-5 shrink-0 text-muted-foreground sm:size-7" strokeWidth={1.5} aria-hidden="true" />
				<div class="flex min-w-0 flex-col gap-0.5">
					<span class="break-words text-[11px] font-bold uppercase leading-tight tracking-tight text-foreground sm:text-xs">{badge.top}</span>
					{#if badge.bottom}
						<span class="text-[11px] font-medium uppercase leading-none tracking-tighter text-muted-foreground sm:text-xs">{badge.bottom}</span>
					{/if}
				</div>
			</div>
		{/each}
	</div>
{/if}
