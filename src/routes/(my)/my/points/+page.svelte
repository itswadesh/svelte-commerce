<script lang="ts">
	import RewardPoints from '$lib/components/account/reward-points.svelte'
	import { Coins } from '@lucide/svelte'
</script>

<svelte:head>
	<title>Reward points</title>
</svelte:head>

<!-- Reward points (GoCommerce D454): the balance, what is on its way, when it lapses, and every change. -->
<section class="mx-auto flex max-w-2xl flex-col gap-6" aria-labelledby="points-title">
	<h1 id="points-title" class="flex items-center gap-2 text-2xl font-semibold">
		<Coins class="size-6 text-primary" aria-hidden="true" /> Your points
	</h1>
	<RewardPoints full />
</section>
