import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {test} from 'node:test'

// Exercise the phone path with its actual pricing model and an in-memory SecureStore.
const stub='data:text/javascript,'+encodeURIComponent(
  'let value; export const getItemAsync=async()=>value; export const setItemAsync=async(_,next)=>{value=next}'
)
const hooks=registerHooks({resolve(spec,ctx,next){
  if(spec==='expo-secure-store')return {url:stub,shortCircuit:true}
  if(spec==='react-native-quick-crypto')return next('node:crypto',ctx)
  if(spec.endsWith('/demo-engine/src/pricing'))return next(spec+'.ts',ctx)
  return next(spec,ctx)
}})
const {practice,deviceEve}=await import('../apps/mobile-ui/device.ts')
hooks.deregister()
const account=()=>practice('account')
const original=await account()
const [cash,sol]=original.balances
function feed(age=0){
  const asOf=new Date(Date.now()-age).toISOString()
  return {sourceUrl:'https://www.coingecko.com/',observedAt:asOf,items:[
    {id:'solana',symbol:'SOL',priceUsd:'100',change24hPct:'1',asOf},
    {id:'usd-coin',symbol:'USDC',priceUsd:'1',asOf}]}
}
const request={mode:'DEMO',expectedEpoch:original.epoch,inputMint:cash.mint,outputMint:sol.mint,amountBaseUnits:'100000000',slippageBps:50}
test('phone practice starts with virtual funds and rejects stale prices or Live input',async()=>{
  assert.equal(cash.amountBaseUnits,'10000000000')
  await assert.rejects(practice('quote',request,()=>feed(121000)))
  await assert.rejects(practice('quote',{...request,mode:'LIVE'},feed))
})
test('two confirmation taps debit once, EVE sees updated cash and reset invalidates old quotes',async()=>{
  const quote=await practice('quote',request,feed)
  const pending=await practice('quote',request,feed)
  const fill=q=>practice('fill',{...request,quoteId:q.quoteId,minOutputBaseUnits:q.minOutputBaseUnits})
  const [first,second]=await Promise.all([fill(quote),fill(quote)])
  assert.deepEqual(first,second)
  const after=await account()
  assert.equal(after.balances[0].amountBaseUnits,'9900000000')
  assert.equal(after.balances[1].amountBaseUnits,quote.outputBaseUnits)
  const answer=deviceEve({mode:'DEMO',text:'My portfolio'},after,feed())
  assert.match(answer.summary,/9900/)
  assert.doesNotMatch(deviceEve({mode:'LIVE',text:'My portfolio'},after,feed()).summary,/9900/)
  await practice('reset',request)
  await assert.rejects(fill(pending))
  assert.equal((await account()).balances[0].amountBaseUnits,'10000000000')
})
