<script lang="ts">
	import { ChevronRight } from '@lucide/svelte'
	import type { WithoutChildren } from 'bits-ui'
	import { getEmblaContext } from './context.js'
	import { cn } from '$lib/core/utils/index.js'
	import { Button, type Props } from '$lib/components/ui/button/index.js'

	let { ref = $bindable(null), class: className, variant = 'outline', size = 'icon', ...restProps }: WithoutChildren<Props> = $props()

	const emblaCtx = getEmblaContext('<Carousel.Next/>')
</script>

<Button
	{variant}
	{size}
	class={cn(
		// Phones swipe: the arrows are for a pointer, from the md breakpoint up.
		'absolute size-8 bg-background border-muted touch-manipulation !rounded-full max-md:hidden',
		emblaCtx.orientation === 'horizontal' ? '-right-12 top-1/2 -translate-y-1/2' : '-bottom-12 left-1/2 -translate-x-1/2 rotate-90',
		className
	)}
	disabled={!emblaCtx.canScrollNext}
	onclick={emblaCtx.scrollNext}
	onkeydown={emblaCtx.handleKeyDown}
	bind:ref
	{...restProps}
>
	<ChevronRight class="size-4" />
	<span class="sr-only">Next slide</span>
</Button>
