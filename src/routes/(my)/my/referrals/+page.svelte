<script lang="ts">
	import { onMount } from 'svelte'
	import { page } from '$app/state'
	import { services } from 'kitcommerce.config'
	import { Button } from '$lib/components/ui/button'
	import { Check, Copy, Gift, LoaderCircle, Share2 } from '@lucide/svelte'
	import { fade } from '$lib/motion'

	/**
	 * Refer a friend (GoCommerce D468): the shopper's own code and link, how many friends have
	 * ordered with it, and the reward codes those orders earned once delivered.
	 */
	type Reward = { status: 'pending' | 'rewarded' | 'capped' | 'void'; code: string; used: boolean; createdAt: string }
	type Mine = { on: boolean; code: string; link: string; invites: number; monthlyCap: number; rewards: Reward[] }

	let mine = $state<Mine | null>(null)
	let failed = $state('')
	let copied = $state('')

	const svc = () => Reflect.get(services as object, 'referralService') as { mine?: () => Promise<Mine> } | undefined
	const link = $derived(mine?.link || (mine?.code ? `${page.url.origin}/?refer=${encodeURIComponent(mine.code)}` : ''))
	const canShare = $derived(typeof navigator !== 'undefined' && typeof navigator.share === 'function')

	const STATUS: Record<Reward['status'], string> = {
		pending: 'Waiting for their order to arrive',
		rewarded: 'Reward earned',
		capped: 'Order arrived after this month’s rewards',
		void: 'Order cancelled or returned'
	}

	onMount(async () => {
		try {
			mine = (await svc()?.mine?.()) ?? { on: false, code: '', link: '', invites: 0, monthlyCap: 0, rewards: [] }
		} catch (err: any) {
			failed = err?.message || 'Your referral code could not be loaded. Please try again.'
		}
	})

	async function copy(text: string, what: string) {
		try {
			await navigator.clipboard.writeText(text)
			copied = what
			setTimeout(() => (copied = ''), 2000)
		} catch {
			// The text stays on screen to copy by hand.
		}
	}

	async function share() {
		try {
			await navigator.share({ title: page.data?.store?.name || 'Shop', text: `Use my code ${mine?.code} on your first order`, url: link })
		} catch {
			// Closing the share sheet is not an error.
		}
	}
</script>

<svelte:head>
	<title>Refer a friend</title>
</svelte:head>

<section class="mx-auto flex max-w-2xl flex-col gap-6" aria-labelledby="refer-title">
	<h1 id="refer-title" class="flex items-center gap-2 text-2xl font-semibold"><Gift class="size-6 text-primary" aria-hidden="true" /> Refer a friend</h1>

	{#if failed}
		<p class="text-sm text-destructive" role="alert">{failed}</p>
	{:else if !mine}
		<p class="flex items-center gap-2 text-sm text-muted-foreground" role="status">
			<LoaderCircle class="size-4 motion-safe:animate-spin" aria-hidden="true" /> Loading your code…
		</p>
	{:else if !mine.on}
		<p class="text-sm text-muted-foreground" in:fade>This shop is not running a referral offer right now.</p>
	{:else}
		<div class="space-y-4 rounded-xl border bg-card p-4 sm:p-6" in:fade>
			<p class="text-sm text-muted-foreground">
				Share your code. A friend gets a discount on their first order, and you get a reward code once their order arrives.
			</p>
			<div class="flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-2 pl-3">
				<span class="text-xs text-muted-foreground">Your code</span>
				<code class="flex-1 whitespace-nowrap font-mono text-lg font-semibold tracking-wide" data-testid="referral-code">{mine.code}</code>
				<Button
					variant="outline"
					class="h-11 shrink-0 transition-transform duration-fast ease-standard motion-safe:active:scale-95"
					onclick={() => copy(mine!.code, 'code')}
					aria-label={copied === 'code' ? 'Code copied' : `Copy the code ${mine.code}`}
				>
					{#if copied === 'code'}<Check aria-hidden="true" /> Copied{:else}<Copy aria-hidden="true" /> Copy{/if}
				</Button>
			</div>
			{#if link}
				<div class="flex flex-col gap-2 sm:flex-row">
					<Button
						class="h-11 flex-1 transition-transform duration-fast ease-standard motion-safe:active:scale-[0.98]"
						onclick={() => copy(link, 'link')}
					>
						{#if copied === 'link'}<Check aria-hidden="true" /> Link copied{:else}<Copy aria-hidden="true" /> Copy your link{/if}
					</Button>
					{#if canShare}
						<Button variant="outline" class="h-11 flex-1 transition-transform duration-fast ease-standard motion-safe:active:scale-[0.98]" onclick={share}>
							<Share2 aria-hidden="true" /> Share
						</Button>
					{/if}
				</div>
			{/if}
			<p class="text-xs text-muted-foreground">
				It works on a friend’s first order only, not on your own. {#if mine.monthlyCap}You can earn up to {mine.monthlyCap}
					{mine.monthlyCap === 1 ? 'reward' : 'rewards'} a month.{/if}
			</p>
		</div>

		<div class="space-y-3">
			<h2 class="text-lg font-semibold">
				{mine.invites}
				{mine.invites === 1 ? 'friend has' : 'friends have'} ordered with your code
			</h2>
			{#if mine.rewards.length}
				<ul class="divide-y rounded-xl border">
					{#each mine.rewards as r (r.createdAt + r.code)}
						<li class="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
							<span class={r.status === 'rewarded' ? 'font-medium text-success' : 'text-muted-foreground'}>{STATUS[r.status] ?? r.status}</span>
							{#if r.code}
								<span class="flex items-center gap-2">
									<code class="font-mono font-semibold {r.used ? 'text-muted-foreground line-through' : ''}">{r.code}</code>
									{#if r.used}<span class="text-xs text-muted-foreground">used</span>{/if}
								</span>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
		</div>
	{/if}
</section>
