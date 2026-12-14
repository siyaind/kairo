import {createSolanaReader,isAddress} from '../lib/routes.mjs'
import links from '../lib/assetlinks.json' with {type:'json'}
import {research,exitQuote,markets,candles,discover,search,watch,tokens} from '../lib/market.mjs'

// Per-instance burst protection. CDN only caches public market observations.
const counts=new Map()
let windowStart=0
function allow(key, limit){
  if(Date.now()-windowStart>=60000){windowStart=Date.now();counts.clear()}
  const next=(counts.get(key)??0)+1
  counts.set(key,next)
  return next<=limit
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const fail=(status,message)=>res.status(status).json({error:{message,code:'KAIRO_'+status}})
  if(req.method!=='GET')return fail(405,'Use GET.')
  const u=new URL(req.url,'https://localhost')
  const path=u.searchParams.get("route")??u.pathname.replace(/^\/v1\//,'')
  // The Android verifier expects the exact application/json type, without a charset.
  if(path==='assetlinks'){
    res.setHeader('Content-Type','application/json')
    res.setHeader('Cache-Control','public, max-age=300, s-maxage=86400')
    return res.end(Buffer.from(JSON.stringify(links)))
  }
  if(path==='ready')return res.json({data:{status:'ok',mode:'live',network:'mainnet-beta',jupiter:process.env.JUPITER_API_KEY?.trim()?'configured':'keyless',coinGecko:process.env.COINGECKO_PRO_API_KEY?'pro':'public',rpc:process.env.SOLANA_RPC_URL?'configured':'public'}})
  if(!allow(req.headers['x-real-ip']||req.socket.remoteAddress,60)||!allow('*',160))return fail(429,'Please wait a minute and try again.')
  const [,id]=/^markets\/([a-z0-9._-]{1,96})\/candles$/.exec(path)??[]
  const [,address]=/^public-wallets\/(\w+)\/overview$/.exec(path)??[]
  const [,mint]=/^(?:radar|exit)\/(\w+)$/.exec(path)??[]
  const page=Number(u.searchParams.get('page')??1),days=Number(u.searchParams.get('days'))
  const amount=u.searchParams.get('amount')??''
  let data, ttl=0
  try{
    const query=(u.searchParams.get('q')??'').trim()
    const validQuery=query.length>=2&&query.length<=64&&!/[\u0000-\u001f]/.test(query)
    const ids=[...new Set((u.searchParams.get('ids')??'').split(','))]
    const mints=[...new Set((u.searchParams.get('mints')??'').split(','))]
    if(path==='discover'&&(!query||validQuery)&&Number.isInteger(page)&&page>=1&&page<=10){
      data=await discover(query,page);ttl=45
    }else if(path==='search'&&validQuery&&Number.isInteger(page)&&page>=1&&page<=100){
      data=await search(query,page);ttl=30
    }else if(path==='watch'&&ids.length<=40&&ids.every(value=>/^[a-z0-9._-]{1,96}$/.test(value))){
      data=await watch(ids);ttl=30
    }else if(path==='tokens'&&mints.length<=30&&mints.every(isAddress)){
      data=await tokens(mints)
    }else if(path==='markets'&&Number.isInteger(page)&&page>=1&&page<=250){
      data=await markets(page);ttl=page===1?15:30
    }else if(id&&[1,7,30,90].includes(days)){
      data=await candles(id,days);ttl=120
    }else if(isAddress(mint)&&path.startsWith('radar/')){
      data=await research(mint);ttl=30
    }else if(isAddress(mint)&&path.startsWith('exit/')&&/^[1-9]\d{0,19}$/.test(amount)&&BigInt(amount)<=18446744073709551615n){
      data=await exitQuote(mint,amount)
    }else if(isAddress(address)){
      const read=createSolanaReader(process.env.SOLANA_RPC_URL||'https://api.mainnet-beta.solana.com')
      data=await read(address)
    }else return fail(400,'Check the address, size or market selection.')
    if(ttl)res.setHeader('Cache-Control','public, max-age=0, s-maxage='+ttl)
    return res.json({data})
  }catch(e){
    if(e.status===429)return fail(429,'Market provider is busy. Retry shortly.')
    if(path.startsWith('exit/'))return fail(503,'No current Jupiter estimate for this size.')
    if(mint)return fail(503,'No Solana pool data for this mint right now.')
    if(address)return fail(503,'Mainnet balances unavailable. Reconnect or retry shortly.')
    return fail(503,'CoinGecko data unavailable. Pull down to retry.')
  }
}
