import * as SecureStore from 'expo-secure-store'
import {randomUUID} from 'react-native-quick-crypto'
import {priceSpot,SOL_MINT,USDC_MINT,INITIAL_USDC,type QuoteRequest} from '../../packages/demo-engine/src/pricing'
import {answerEve,type EveQuery,type Scope} from '../../packages/eve/index.mjs'
import type {Account,Feed,Market,Receipt} from './api'

type GetFeed=()=>Promise<Feed<Market>>
type Saved=Account&{last?:Receipt&{quoteId:string}}
const key='kairo.practice.v2'
function create(epoch:number):Saved{
  return {mode:'DEMO',id:'device',epoch,balances:[
    {mint:USDC_MINT,decimals:6,amountBaseUnits:INITIAL_USDC},
    {mint:SOL_MINT,decimals:9,amountBaseUnits:'0'}]}
}
let queue=Promise.resolve()
const quotes=new Map<string,ReturnType<typeof priceSpot>&{epoch:number}>()
export function practice(path:string,body:unknown,getFeed:GetFeed){
  // Serialize secure-store writes. An expired quote or a duplicate tap cannot spend twice.
  const work=queue.then(async()=>{
    const raw=await SecureStore.getItemAsync(key)
    const account:Saved=raw?JSON.parse(raw):create(0)
    if(path==='account')return account
    const request=body as QuoteRequest&{quoteId:string;minOutputBaseUnits:string}
    if(request?.mode!=='DEMO'||request.expectedEpoch!==account.epoch)throw Error('Refresh your practice account.')
    if(path==='reset'){
      const next=create(account.epoch+1)
      await SecureStore.setItemAsync(key,JSON.stringify(next))
      quotes.clear()
      return next
    }
    if(path==='quote'){
      const feed=await getFeed()
      const price=(mint:string)=>{
        const row=feed.items.find(m=>m.id===(mint===SOL_MINT?'solana':'usd-coin'))
        if(!row?.priceUsd||!row.asOf)throw Error('Fresh SOL and USDC prices are required to practice.')
        return {mint,usdPrice:row.priceUsd,asOf:row.asOf}
      }
      const q=priceSpot(request,{kind:'reference',source:'CoinGecko',sourceUrl:'https://www.coingecko.com/',observedAt:feed.observedAt,input:price(request.inputMint),output:price(request.outputMint)},Date.now())
      const quoteId=randomUUID()
      for(const [id,value] of quotes)if(Date.parse(value.expiresAt)<=Date.now())quotes.delete(id)
      quotes.set(quoteId,{...q,epoch:account.epoch})
      return {...q,mode:'DEMO',epoch:account.epoch,quoteId}
    }
    if(path!=='fill')throw Error('Unknown practice operation.')
    if(account.last&&account.last.quoteId===request.quoteId)return account.last
    const quote=quotes.get(request.quoteId)
    if(!quote||quote.epoch!==account.epoch||Date.parse(quote.expiresAt)<=Date.now()||quote.minOutputBaseUnits!==request.minOutputBaseUnits)throw Error('Review a fresh quote before confirming.')
    const from=account.balances.find(b=>b.mint===quote.inputMint)!
    const to=account.balances.find(b=>b.mint===quote.outputMint)!
    if(BigInt(from.amountBaseUnits)<BigInt(quote.amountBaseUnits))throw Error('Insufficient virtual balance.')
    from.amountBaseUnits=String(BigInt(from.amountBaseUnits)-BigInt(quote.amountBaseUnits))
    to.amountBaseUnits=String(BigInt(to.amountBaseUnits)+BigInt(quote.outputBaseUnits))
    account.last={quoteId:request.quoteId,receiptId:randomUUID(),status:'SIMULATED',type:'SPOT',createdAt:new Date().toISOString()}
    await SecureStore.setItemAsync(key,JSON.stringify(account))
    quotes.delete(request.quoteId)
    return account.last
  })
  queue=work.then(()=>{},()=>{})
  return work
}
export function deviceEve(query:EveQuery,account?:Account,feed?:Feed<Market>){
  const a=query.mode==='DEMO'?account:null
  const scope:Scope=a?{access:'GUEST',accountId:a.id,subjectId:a.id+'/'+a.epoch,mode:a.mode}:{mode:query.mode,access:'PUBLIC',accountId:null,subjectId:null}
  const row=feed?.items.find(m=>m.id===(query.assetId??'solana'))
  const cash=(a?.balances.find(b=>b.mint===USDC_MINT)?.amountBaseUnits??'0').padStart(7,'0')
  return answerEve({query,scope,portfolio:a?{mode:a.mode,subjectId:scope.subjectId!,accountId:a.id,cashUsdc:cash.slice(0,-6)+'.'+cash.slice(-6),asOf:new Date().toISOString(),assetCount:a.balances.filter(b=>BigInt(b.amountBaseUnits)>0n).length}:null,
    market:row?.priceUsd&&row.asOf?{source:'CoinGecko',sourceUrl:feed!.sourceUrl,assetId:row.id,symbol:row.symbol,priceUsd:row.priceUsd,asOf:row.asOf,change24hPct:row.change24hPct}:null})
}
