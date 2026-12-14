import {isAddress} from '@solana/kit'
export const SKR='SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
export type Pool={address:string;name:string;dex:string;reserve:string;volume:string|null;created:string|null;change:string|null;buys:string|null;sells:string|null;base:boolean}
export type Research={mint:string;name:string;symbol:string;price:string|null;decimals:number;pools:Pool[];sourceUrl:string;observedAt:string}
export type Route={mint:string;amount:string;outAmount:string;router:string|null;feeBps:string|null;expiresAt:string;observedAt:string}

export function parseMint(text:string){
  const matches=text.slice(0,4096).split(/[^a-zA-Z0-9]/).filter(value=>value.length>=32&&value.length<=44&&isAddress(value))
  const distinct=[...new Set(matches)]
  return distinct.length===1?distinct[0]:null
}
export function portion(raw:string,percentage:number){
  if(!/^[1-9]\d{0,19}$/.test(raw)||!Number.isInteger(percentage)||percentage<1||percentage>100)return null
  const scaled=BigInt(raw)*BigInt(percentage)/100n
  return scaled>0n&&scaled<=18446744073709551615n?String(scaled):null
}
export function compare(route:Route,asset:Research,amount:string,usdc:{priceUsd:string|null;asOf:string|null}|undefined,now:number){
  const recent=(time:string|null|undefined,ms:number)=>!!time&&now-Date.parse(time)>=-5000&&now-Date.parse(time)<ms
  if(route.mint!==asset.mint||route.amount!==amount||!recent(route.observedAt,25000)||!(Date.parse(route.expiresAt)>now))return null
  const proceeds=Number(route.outAmount)/1e6
  if(!Number.isFinite(proceeds)||proceeds<=0)return null
  if(!recent(asset.observedAt,120000)||!recent(usdc?.asOf,120000)||!(Number(usdc?.priceUsd)>0)||!(Number(asset.price)>0))return {proceeds,comparison:null}
  const reference=Number(amount)/10**asset.decimals*Number(asset.price)
  const estimated=proceeds*Number(usdc?.priceUsd)
  return {proceeds,comparison:{reference,estimated,delta:estimated-reference,pct:(estimated/reference-1)*100}}
}
export function explain(pool:Pool){
  if(pool.buys===null||pool.sells===null)return 'Trade direction is unavailable for this side of the pair. Pool reserves alone cannot tell you what a sale would return.'
  const trades=Number(pool.buys)+Number(pool.sells)
  if(!trades)return 'No trades recorded here in the past hour. Check another pool before relying on this price.'
  return pool.sells+' sells and '+pool.buys+' buys in the last hour. Sells made up '+(100*Number(pool.sells)/trades).toFixed(0)+'% of swaps by count. Trade sizes may differ.'
}

// Jupiter resolves both legs by mint. Symbol paths can silently open a default pair.
export function swapUrl(sell:string,buy:string){
  if(!isAddress(sell)||!isAddress(buy)||sell===buy)throw Error('Invalid Solana pair')
  return 'https://jup.ag/swap?buy='+buy+'&sell='+sell
}
