import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseResearch,exitQuote,mergeSpot} from '../apps/gateway/lib/market.mjs'
import {swapUrl,compare,parseMint,portion,explain,SKR} from '../apps/mobile-ui/intelligence.ts'

const sol='So11111111111111111111111111111111111111112'
const usdc='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
test('a fresher spot price supersedes a slow listing without inventing an as-of time',()=>{
  const now=1800000000000
  const market={items:[{id:'solana',priceUsd:'60',asOf:new Date(now-110000).toISOString()}]}
  for(const delta of [-125,-115,10]){
    assert.deepEqual(mergeSpot(market,{solana:{usd:61,last_updated_at:now/1000+delta}},now),market)
  }
  const fresh=mergeSpot(market,{solana:{usd:62,last_updated_at:now/1000-10}},now)
  assert.equal(fresh.items[0].priceUsd,'62')
  assert.equal(Date.parse(fresh.items[0].asOf),now-10000)
})
test('share, QR and paste isolate one address without opening a link',()=>{
  assert.equal(parseMint('https://solscan.io/token/'+SKR+'?tab=markets'),SKR)
  assert.equal(parseMint('solana:'+sol+'?amount=1'),sol)
  assert.equal(parseMint(SKR+' or '+sol),null)
  assert.equal(parseMint('0'.repeat(44)),null)
  assert.equal(parseMint('https://example.org'),null)
})
test('integer sizing floors once, preserves large balances and rejects dust',()=>{
  assert.equal(portion('10000000000000000001',25),'2500000000000000000')
  assert.equal(portion('1',10),null)
  assert.equal(portion('100',101),null)
  assert.equal(portion('18446744073709551616',100),null)
})
const token={data:{attributes:{address:sol,symbol:'SOL',name:'SOL',decimals:9,price_usd:'100'}}}
function pool(base,quote,reserve,volume){
  return {attributes:{address:base,name:'sample',reserve_in_usd:reserve,volume_usd:{h24:volume},transactions:{h1:{buys:6,sells:4}},price_change_percentage:{h24:'3'}},
    relationships:{base_token:{data:{id:'solana_'+base}},quote_token:{data:{id:'solana_'+quote}}}}
}
test('foreign pools and empty reserves excluded; quote side cannot inherit base changes',()=>{
  const data=parseResearch(sol,token,{data:[pool(SKR,usdc,5,9),pool(SKR,sol,10,20),pool(sol,usdc,100,15),pool(sol,SKR,0,60)]})
  assert.equal(data.pools.length,2)
  assert.equal(data.pools[0].change,null)
  assert.equal(data.pools[0].sells,null)
  assert.match(explain(data.pools[1]),/40%/)
  assert.throws(()=>parseResearch(SKR,token,{data:[]}))
})
test('USD comparison prices USDC independently and expires both inputs',()=>{
  const now=Date.now()
  const iso=delta=>new Date(now+delta).toISOString()
  const route={mint:sol,amount:'1000000000',outAmount:'99000000',observedAt:iso(0),expiresAt:iso(25000)}
  const asset={mint:sol,decimals:9,price:'100',observedAt:iso(0)}
  const stable={priceUsd:'0.95',asOf:iso(0)}
  const result=compare(route,asset,route.amount,stable,now)
  assert.equal(result.proceeds,99)
  assert.equal(result.comparison.estimated,94.05)
  assert.equal(compare(route,asset,'123',stable,now),null)
  assert.equal(compare(route,asset,route.amount,stable,now+25000),null)
  assert.equal(compare(route,asset,route.amount,{...stable,asOf:iso(-120000)},now).comparison,null)
  assert.equal(compare(route,{...asset,observedAt:iso(-120001)},route.amount,stable,now).comparison,null)
})
test('quote requests never include a taker or return an executable payload',async t=>{
  let amount='50'
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).searchParams.has('taker'),false)
    return Response.json({inputMint:sol,outputMint:usdc,inAmount:amount,outAmount:'3',transaction:'do-not-return'})
  })
  const quote=await exitQuote(sol,'50')
  assert.equal(quote.outAmount,'3')
  assert.equal(quote.transaction,undefined)
  amount='51'
  await assert.rejects(exitQuote(sol,'50'))
  await assert.rejects(exitQuote(usdc,'50'))
})

test('Jupiter links preserve exact mint direction for buys and sells',()=>{
  for(const [sell,buy] of [[SKR,usdc],[usdc,SKR],[sol,usdc]]){
    const link=new URL(swapUrl(sell,buy))
    assert.equal(link.origin,'https://jup.ag')
    assert.equal(link.pathname,'/swap')
    assert.equal(link.searchParams.get('sell'),sell)
    assert.equal(link.searchParams.get('buy'),buy)
    assert.equal(link.searchParams.size,2)
  }
  assert.throws(()=>swapUrl(sol,sol))
  assert.throws(()=>swapUrl('SOL',usdc))
})
