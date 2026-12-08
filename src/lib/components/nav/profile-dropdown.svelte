<script lang="ts">
	import { getUserState } from '@misiki/kitcommerce-core/stores'

	import { X, UserCircle, ShoppingBag, MapPin, Heart, ArrowRightCircleIcon, Link2, ListPlus } from '@lucide/svelte'
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu'
	import LazyImg from '$lib/core/components/image/lazy-img.svelte'
	import { Button } from '$lib/components/ui/button'
	import { page } from '$app/state'
	const userState = getUserState()
	const { onSignOut } = $props()
  const wishlistPlugin = $derived(page.data?.store?.plugins?.isWishlist)

	// The store's own links under the built-in ones (D397): the menu it picked under Themes › Header ›
	// Account menu, read once per handle. Reflect.get for the reason the home page's load gives:
	// another connector has no menuService. A menu that cannot be read adds nothing.
	const handle = $derived(accountMenuHandle(page.data?.chrome))
	let extra = $state<AccountLink[]>([])
	$effect(() => {
		const h = handle
		if (!h) return void (extra = [])
		let menu = accountMenus.get(h)
		if (!menu) {
			const menus = Reflect.get(services as object, 'menuService') as { getMenu?: (h: string) => Promise<ChromeMenu> } | undefined
			menu = menus?.getMenu ? menus.getMenu(h).catch(() => null) : Promise.resolve(null)
			accountMenus.set(h, menu)
		}
		menu.then((m) => {
			if (h === handle) extra = accountLinks(m)
		})
	})
</script>

<script module lang="ts">
	import { services } from 'kitcommerce.config'
	import { accountLinks, accountMenuHandle, type AccountLink } from '$lib/composer/account-menu'
	import type { ChromeMenu } from '$lib/composer/site-chrome'

	/** One read per menu for the page's life: the dropdown mounts once per header. */
	const accountMenus = new Map<string, Promise<ChromeMenu | null>>()
</script>

<!-- Editorial account dropdown for the default theme only (scoped via [data-theme='default']).
     The dropdown content renders in-place (bits-ui, no portal), so it stays under the app
     shell's [data-theme] ancestor and these rules never touch wine/organic. -->
<style>
	:global([data-theme='default'] .ed-pd-trigger) {
		color: var(--ed-ink);
		transition: color var(--motion-fast) var(--motion-ease);
	}

	:global([data-theme='default'] .ed-pd-trigger:hover) {
		color: hsl(var(--primary-ink));
	}

	:global([data-theme='default'] .ed-pd-menu) {
		background: var(--ed-surface);
		border: 1px solid var(--ed-line);
		border-radius: var(--ed-radius);
		box-shadow: 0 24px 48px -24px rgba(27, 26, 23, 0.28);
	}

	:global([data-theme='default'] .ed-pd-head) {
		border-color: var(--ed-line);
	}

	:global([data-theme='default'] .ed-pd-item) {
		color: var(--ed-soft);
		font-family: var(--ed-body);
		border-radius: var(--ed-radius);
	}

	:global([data-theme='default'] .ed-pd-ico) {
		background: var(--ed-canvas);
		border-radius: var(--ed-radius);
	}

	:global([data-theme='default'] .ed-pd-sep) {
		background: var(--ed-line);
	}
</style>

<DropdownMenu.Root>
	<!-- The same box as the signed-out account button: a 44px target on phones, 36px from md up. -->
	<DropdownMenu.Trigger aria-label="User profile" class="ed-pd-trigger flex h-9 w-9 items-center justify-center rounded-full max-md:h-11 max-md:w-11">
		{#if userState.user?.avatar}
			<div class="h-5 w-5 overflow-hidden rounded-full">
				<LazyImg
					width="20"
					height="20"
					src={userState.user?.avatar}
					alt="{userState.user?.firstName || userState.user?.name || 'User'}'s avatar"
					class="h-full w-full object-cover object-top"
				/>
			</div>
		{:else}
			<UserCircle class="h-5 w-5" />
		{/if}
	</DropdownMenu.Trigger>

	<DropdownMenu.Content class="ed-pd-menu min-w-[240px] border-border bg-card p-2">
		<!-- User Header -->
		<div class="ed-pd-head mb-2 flex items-center gap-3 border-b border-border px-4 py-4">
			<div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/5 text-primary">
				{#if userState.user?.avatar}
					<img src={userState.user.avatar} alt="" class="h-full w-full rounded-full object-cover" />
				{:else}
					<UserCircle class="h-6 w-6" />
				{/if}
			</div>
			<div class="overflow-hidden">
				<p class="truncate text-sm font-semibold text-foreground">
					{userState.user?.firstName || userState.user?.name || 'My account'}
				</p>
				<p class="truncate text-[10px] font-bold text-muted-foreground">
					{userState.user?.email || 'Logged in'}
				</p>
			</div>
		</div>

		<DropdownMenu.Group>
			<a href="/my/profile" class="block w-full">
				<DropdownMenu.Item
					class="ed-pd-item flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-primary"
				>
					<div class="ed-pd-ico flex h-8 w-8 items-center justify-center bg-muted transition-colors group-hover:bg-card">
						<UserCircle class="h-4 w-4" />
					</div>
					Profile settings
				</DropdownMenu.Item>
			</a>
			<a href="/my/orders" class="block w-full">
				<DropdownMenu.Item
					class="ed-pd-item flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-primary"
				>
					<div class="ed-pd-ico flex h-8 w-8 items-center justify-center bg-muted">
						<ShoppingBag class="h-4 w-4" />
					</div>
					Order history
				</DropdownMenu.Item>
			</a>
			<a href="/my/addresses" class="block w-full">
				<DropdownMenu.Item
					class="ed-pd-item flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-primary"
				>
					<div class="ed-pd-ico flex h-8 w-8 items-center justify-center bg-muted">
						<MapPin class="h-4 w-4" />
					</div>
					My addresses
				</DropdownMenu.Item>
			</a>
      {#if wishlistPlugin?.active}
			 <a href="/my/wishlist" class="block w-full">
			 	<DropdownMenu.Item
			 		class="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-primary"
			 	>
			 		<div class="flex h-8 w-8 items-center justify-center bg-muted">
			 			<Heart class="h-4 w-4" />
			 		</div>
			 		My wishlist
			 	</DropdownMenu.Item>
			  </a>
      {/if}
			{#if page.data?.store?.plugins?.quickOrder?.active}
				<!-- GoCommerce D484: the quick-order page, while the store has it on. -->
				<a href="/quick-order" class="block w-full">
					<DropdownMenu.Item
						class="flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-primary"
					>
						<div class="flex h-8 w-8 items-center justify-center bg-muted">
							<ListPlus class="h-4 w-4" />
						</div>
						Quick order
					</DropdownMenu.Item>
				</a>
			{/if}
			{#each extra as l (l.link + l.name)}
				<a href={l.link} class="block w-full">
					<DropdownMenu.Item
						class="ed-pd-item flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-primary"
					>
						<div class="ed-pd-ico flex h-8 w-8 items-center justify-center bg-muted">
							<Link2 class="h-4 w-4" />
						</div>
						{l.name}
					</DropdownMenu.Item>
				</a>
			{/each}
		</DropdownMenu.Group>

		<div class="ed-pd-sep my-2 h-px bg-muted"></div>

		<DropdownMenu.Item>
			<Button
				variant="ghost"
				class="flex h-auto w-full items-center justify-start gap-3 px-3 py-2.5 text-destructive"
				onclick={onSignOut}
			>
				<div class="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/10">
					<ArrowRightCircleIcon class="h-4 w-4" />
				</div>
				Sign out
			</Button>
		</DropdownMenu.Item>
	</DropdownMenu.Content>
</DropdownMenu.Root>
