<script lang="ts">
 import { goto } from '$app/navigation'
 import { getCartState } from '$lib/core/stores/index.js'
 import { formatPrice } from '$lib/utils/price'
 import { page } from '$app/state'
 import { cardVariant } from '$lib/product/stock'
 import { available,choiceLabel,withoutStoreName,type Choice } from '$lib/theme/store-kit/identity.js'
 type Pack = Choice & {image?:string}
 let {product,caption='',preview=false,currency='INR'}:{product:any;caption?:string;preview?:boolean;currency?:string}=$props()
 const cart=getCartState()
 const variants:Pack[]=$derived(product.variants ?? [])
 let picked=$state('')
 let pending=$state(false)
 let message=$state('')
 // The listing cards' rule (src/lib/product/stock.ts): nothing left to buy says so, not two dead buttons.
 const soldOut=$derived(cardVariant(product).outOfStock)
 const selected=$derived(variants.find(v=>v.id===picked) ?? variants.find(available) ?? variants[0])
 const cover=$derived(!picked && variants.find(v=>choiceLabel(v)==='Pack of 6')?.image)
 const name=$derived(withoutStoreName(product.title || product.name || '',page.data?.store?.name ?? '').split('|')[0].trim())
 const colour=$derived(name.split(',')[0].match(/\b(multicolou?r|terracotta(?: brown)?|brown|white|black|red|green|blue|yellow|pink|purple|orange|grey|gray|beige)\b/i)?.[0])
 const href=$derived('/products/'+product.slug+(selected?'?variant_id='+encodeURIComponent(selected.id):''))
 async function purchase(buy:boolean){
  if(preview){message='Preview only';return}
  if(pending||!selected||!available(selected))return
  pending=true
  try {
   if(!cart)throw new Error('The cart is not available')
   const ok=await cart.add({productId:product.id,variantId:selected.id,qty:1})
   message=ok?'Added to cart':'Could not add this pack'
   if(ok&&buy)await goto('/checkout/cart')
  }catch{message='Check your cart before retrying'}finally{pending=false}
 }
</script>
<article class="productCard liveProduct">
 <div class="cardPackThumbnail">
  <a {href} tabindex="-1" aria-hidden="true"><img src={cover || selected?.image || product.thumbnail || product.image_url} loading="lazy" alt="" data-vt-product-media={product.slug}/></a>
  {#if cover && selected && choiceLabel(selected)!=='Pack of 6'}<span class="cardPackLabel">Pack of 6 shown</span>{/if}
 </div>
 <div class="productBody">
  <h3><a {href}>{caption || name}</a></h3>
  <p class="productPrice" aria-live="polite">{formatPrice(selected?.price ?? product.price,currency)}</p>
  <div class="liveOptions">
   {#if variants.length>1}
    <fieldset class="packOptions" disabled={pending}><legend class="variantLegend">Pack of</legend><div class="chips">
     {#each variants as v (v.id)}
      <button type="button" aria-label={choiceLabel(v)} disabled={!available(v)} aria-pressed={selected?.id===v.id} onclick={()=>{picked=v.id;message=''}}>{choiceLabel(v).replace(/^Pack of /i,'')}</button>
     {/each}
    </div></fieldset>
   {/if}
   {#if colour}<fieldset class="colourOptions"><legend class="variantLegend">Colour</legend><div class="chips"><span>{colour}</span></div></fieldset>{/if}
  </div>
  {#if soldOut && !product.designable}
   <p class="productSoldOut" data-testid="product-card-out-of-stock">Out of stock</p>
  {:else if selected && !product.designable}
   <div class="purchaseBox"><div class="purchaseActions">
    <button type="button" disabled={pending||!available(selected)} onclick={()=>purchase(false)}>Add to Cart</button>
    <button type="button" disabled={pending||!available(selected)} onclick={()=>purchase(true)}>Buy Now</button>
   </div><p class="purchaseFeedback" role="status">{message}</p></div>
  {:else}<a class="productAction" {href}>View product →</a>{/if}
 </div>
</article>
