<script lang="ts">
 // Its styles are in styles.css (the gnf hooks), so the server's first paint has them.
 import { page } from '$app/state'
 let { product = false }: { product?: boolean } = $props()
</script>

<section class="tnf gnf" aria-labelledby="garden-missing">
 <div class="gnf-panel">
  <a class="gnf-store" href="/">{page.data?.store?.name || 'Home'}</a>
  <svg aria-hidden="true" viewBox="0 0 160 130" fill="none" width="152" height="124">
   <ellipse cx="80" cy="116" rx="60" ry="7" fill="#dce9dd"/>
   <path d="M79 69Q82 38 49 22M80 62Q84 35 110 26" stroke="#176747" stroke-width="5"/>
   <path d="M76 49Q33 51 29 14Q76 12 76 49" fill="#176747"/>
   <path d="M85 43Q82 7 133 8Q127 43 85 43" fill="#81bf63"/>
   <path d="M45 71H115L105 114H55Z" fill="#c26742"/>
   <rect x="39" y="62" width="82" height="16" rx="5" fill="#ec996c"/>
  </svg>
  <p class="tnf__code gnf-code">404</p>
  <h1 id="garden-missing" class="tnf__title">{product ? 'Product not found' : 'Page not found'}</h1>
  <p class="tnf__lede">Try searching the store or browse the collection.</p>
  <form action="/products" method="get" role="search" aria-label="Find another product">
   <input type="search" aria-label="Search products" placeholder="Search products" name="search" required />
   <button type="submit">Search</button>
  </form>
  <nav aria-label="Recovery links"><a href="/products">All products →</a><a href="/">Return home</a></nav>
 </div>
</section>
