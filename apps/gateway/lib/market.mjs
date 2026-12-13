const sol='So11111111111111111111111111111111111111112'
const usdc='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
const skr='SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
const supported=new Map([[sol,'solana'],[usdc,'usd-coin'],[skr,'seeker']])
const sourceUrl='https://www.coingecko.com/'
const stamp=()=>new Date().toISOString()
function numeric(n,positive=false){
  if(n==null||n===''||!['string','number'].includes(typeof n)||!Number.isFinite(+n)||(positive&&+n<=0))return null
  return String(n)
}
async function get(url,headers={}){
  const r=await fetch(url,{headers:{accept:'application/json',...headers},redirect:'error',signal:AbortSignal.timeout(7500)})
  if(!r.ok)throw Object.assign(Error('Data unavailable'),{status:r.status})
  return r.json()
}
// Many widgets can wake at the same time. Share only in-flight public reads.
// A subsequent request retries failures and cannot reuse a previous quote.
const pending=new Map()
function cg(path,onchain=false){
  const key=process.env.COINGECKO_PRO_API_KEY
  const url=key?'https://pro-api.coingecko.com/api/v3/'+(onchain?'onchain/':'')+path:
    (onchain?'https://api.geckoterminal.com/api/v2/':'https://api.coingecko.com/api/v3/')+path
  if(!pending.has(url)){
    const request=get(url,key?{'x-cg-pro-api-key':key}:{}).finally(()=>pending.delete(url))
    pending.set(url,request)
  }
  return pending.get(url)
}
function feed(items,source='CoinGecko'){
  return {source,attribution:'Data provided by CoinGecko',sourceUrl,items,observedAt:stamp(),freshness:'fresh'}
}
async function listings(page){
  try{
    const rows=await cg('coins/markets?vs_currency=usd&per_page=30&page='+page+'&order=market_cap_desc')
    if(!Array.isArray(rows)||page===1&&(!rows.some(r=>r.id==='solana')||!rows.some(r=>r.id==='usd-coin')))throw Error()
    const items=rows.map(r=>({id:r.id,name:r.name,symbol:r.symbol.toUpperCase(),priceUsd:numeric(r.current_price,true),
      marketCapUsd:numeric(r.market_cap),volume24hUsd:numeric(r.total_volume),change24hPct:numeric(r.price_change_percentage_24h),
      asOf:r.last_updated??null}))
    return {...feed(items),nextPage:rows.length===30&&page<100?page+1:null}
  }catch(e){
    if(page!==1)throw e
    const {data}=await cg('networks/solana/tokens/multi/'+[sol,usdc,skr].join(','),true)
    const items=data.map(({attributes:a})=>({id:supported.get(a.address),symbol:a.symbol,name:a.name,
      priceUsd:numeric(a.price_usd,true),marketCapUsd:numeric(a.market_cap_usd),volume24hUsd:numeric(a.volume_usd?.h24),
      change24hPct:null,asOf:null})).filter(i=>i.id)
    if(!items.length)throw e
    return {...feed(items,'CoinGecko Onchain'),freshness:'stale',nextPage:null}
  }
}
export function mergeSpot(snapshot,spot,now=Date.now()){
  const items=snapshot.items.map(row=>{
    if(row.id!=='solana'&&row.id!=='usd-coin')return row
    const observation=spot?.[row.id]
    const time=Number(observation?.last_updated_at)*1000
    const price=numeric(observation?.usd,true)
    if(!price||!Number.isSafeInteger(time)||time>now+5000||time<=now-120000||
      (row.asOf&&time<=Date.parse(row.asOf)))return row
    return {...row,priceUsd:price,change24hPct:numeric(observation.usd_24h_change),asOf:new Date(time).toISOString()}
  })
  return {...snapshot,items}
}
export async function markets(page){
  if(page!==1)return listings(page)
  const [catalog,spot]=await Promise.allSettled([
    listings(page),
    cg('simple/price?ids=solana,usd-coin&vs_currencies=usd&include_last_updated_at=true&include_24hr_change=true')
  ])
  if(catalog.status==='rejected'&&spot.status==='rejected')throw catalog.reason
  const fallback=()=>feed([{id:'solana',symbol:'SOL',name:'Solana'},{id:'usd-coin',symbol:'USDC',name:'USDC'}].map(row=>({
    ...row,asOf:null,change24hPct:null,volume24hUsd:null,marketCapUsd:null,priceUsd:null
  })))
  const snapshot=catalog.status==='fulfilled'?catalog.value:fallback()
  const result=mergeSpot(snapshot,spot.status==='fulfilled'?spot.value:null)
  if(!result.items.some(r=>r.priceUsd))throw Error('Missing markets')
  const now=Date.now()
  const complete=['solana','usd-coin'].every(id=>result.items.some(row=>{
    const age=now-Date.parse(row.asOf)
    return row.id===id&&row.priceUsd&&age>=-5000&&age<120000
  }))
  result.freshness=complete?'fresh':'stale'
  return result
}
export async function candles(id,days){
  const rows=await cg('coins/'+id+'/ohlc?vs_currency=usd&days='+days)
  return feed(rows.map(([t,o,h,l,c])=>({time:new Date(t).toISOString(),open:numeric(o,true),high:numeric(h,true),low:numeric(l,true),close:numeric(c,true)})).filter(r=>r.close))
}
export function parseResearch(mint,token,pools){
  const a=token?.data?.attributes
  if(!a||a.address!==mint||!Number.isInteger(a.decimals)||a.decimals<0||a.decimals>30)throw Error('Unknown token')
  const rows=(pools?.data??[]).flatMap(({attributes:p,relationships:r})=>{
    const base=r?.base_token?.data?.id==='solana_'+mint
    if(!base&&r?.quote_token?.data?.id!=='solana_'+mint)return []
    if(!p?.address||!numeric(p.reserve_in_usd,true))return []
    // Price changes and trade direction refer to the base asset only.
    return [{address:p.address,name:p.name,dex:r.dex?.data?.id,reserve:numeric(p.reserve_in_usd,true),
      volume:numeric(p.volume_usd?.h24),created:p.pool_created_at,change:base?numeric(p.price_change_percentage?.h24):null,
      buys:base?numeric(p.transactions?.h1?.buys):null,sells:base?numeric(p.transactions?.h1?.sells):null,base}]
  }).sort((x,y)=>Number(y.volume)-Number(x.volume))
  return {mint,symbol:String(a.symbol).slice(0,14),name:String(a.name).slice(0,72),decimals:a.decimals,
    price:numeric(a.price_usd,true),pools:rows.slice(0,4),observedAt:stamp(),sourceUrl:'https://www.geckoterminal.com/solana/tokens/'+mint}
}
export async function research(mint){
  const path='networks/solana/tokens/'+mint
  const [token,pools]=await Promise.all([cg(path,true),cg(path+'/pools',true)])
  return parseResearch(mint,token,pools)
}
export async function exitQuote(mint,amount){
  if(mint===usdc)throw Error('Choose a different token')
  const params=new URLSearchParams({inputMint:mint,outputMint:usdc,amount})
  const start=Date.now()
  const key=process.env.JUPITER_API_KEY
  const r=await get('https://api.jup.ag/swap/v2/order?'+params,key?{'x-api-key':key}:{})
  if(r.error||r.inputMint!==mint||r.outputMint!==usdc||r.inAmount!==amount||
    typeof r.outAmount!=='string'||!/^[1-9]\d{0,19}$/.test(r.outAmount)||BigInt(r.outAmount)>18446744073709551615n)throw Error('No matching quote')
  return {mint,amount,outAmount:r.outAmount,router:r.router??null,feeBps:numeric(r.feeBps),observedAt:stamp(),expiresAt:new Date(start+25000).toISOString()}
}
