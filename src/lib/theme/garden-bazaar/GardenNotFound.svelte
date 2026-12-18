<script lang="ts">
 import { page } from '$app/state'
 let { product = false }: { product?: boolean } = $props()
</script>

<section class="recovery" aria-labelledby="garden-missing">
 <div class="panel">
  <a class="store" href="/">{page.data?.store?.name || 'Home'}</a>
  <svg aria-hidden="true" viewBox="0 0 160 130" fill="none" width="152" height="124">
   <ellipse cx="80" cy="116" rx="60" ry="7" fill="#dce9dd"/>
   <path d="M79 69Q82 38 49 22M80 62Q84 35 110 26" stroke="#176747" stroke-width="5"/>
   <path d="M76 49Q33 51 29 14Q76 12 76 49" fill="#176747"/>
   <path d="M85 43Q82 7 133 8Q127 43 85 43" fill="#81bf63"/>
   <path d="M45 71H115L105 114H55Z" fill="#c26742"/>
   <rect x="39" y="62" width="82" height="16" rx="5" fill="#ec996c"/>
  </svg>
  <p class="code">404</p>
  <h1 id="garden-missing">{product ? 'Product not found' : 'Page not found'}</h1>
  <p>Try searching the store or browse the collection.</p>
  <form action="/products" method="get" role="search" aria-label="Find another product">
   <input type="search" aria-label="Search products" placeholder="Search products" name="search" required />
   <button type="submit">Search</button>
  </form>
  <nav aria-label="Recovery links"><a href="/products">All products →</a><a href="/">Return home</a></nav>
 </div>
</section>

<style>
 .recovery{display:grid;place-items:center;min-height:65vh;padding:clamp(16px,4vw,64px);background:#f4fbf0;color:#123f30}
 .panel{text-align:center;background:white;border:1px solid #dce9dd;border-radius:21px;width:min(100%,38rem);padding:clamp(20px,4vw,50px);min-width:0}
 svg{margin:14px auto 0;display:block}
 .store{font-size:1.25rem;font-weight:800;overflow-wrap:anywhere}
 .code{font-weight:800;letter-spacing:.15em;color:#176747}
 h1{font-size:clamp(1.65rem,4vw,2.6rem);font-weight:800;letter-spacing:-.04em;line-height:1.15;margin:8px 0 12px}
 form,nav{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:20px}
 input,button{min-height:46px;border-radius:12px;padding:10px 14px}
 input{min-width:0;flex:1 1 10rem;border:1px solid #759884}
 button{background:#176747;color:white;font-weight:700}
 nav a{display:inline-flex;align-items:center;min-height:44px;padding:0 10px;color:#176747;font-weight:700}
 a:hover{text-decoration:underline}
</style>
