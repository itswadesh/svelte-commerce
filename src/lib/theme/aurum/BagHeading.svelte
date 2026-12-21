<script lang="ts">
	let { count = 0 }: { count?: number } = $props()
</script>
<div class="au-steps">
	<a href="/products">← Continue shopping</a>
	<ol aria-label="Checkout progress">
		<li aria-current="step">01 Bag</li><li>02 Details</li><li>03 Payment</li>
	</ol>
</div>
<div class="au-bag-heading">
	<h1>Your bag</h1>
	{#if count}<span aria-live="polite">{count} {count === 1 ? 'piece' : 'pieces'}</span>{/if}
</div>
