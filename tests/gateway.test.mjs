import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

// Resolve the same shared RPC file as the gateway staging script.
const hooks=registerHooks({resolve(spec,ctx,next){
  if(spec==='../lib/routes.mjs')return next(new URL('../packages/solana-read/routes.mjs',import.meta.url).href,ctx)
  return next(spec,ctx)
}})
const {default:handler}=await import('../apps/gateway/api/kairo.mjs')
hooks.deregister()
const mint='So11111111111111111111111111111111111111112'
const timestamp=()=>Math.floor(Date.now()/1000)
function providers(t){
  for(const key of ['COINGECKO_PRO_API_KEY','SOLANA_RPC_URL','JUPITER_API_KEY']){
    const before=process.env[key]
    delete process.env[key]
    t.after(()=>{if(before===undefined)delete process.env[key];else process.env[key]=before})
  }
}
async function request(path,method='GET'){
  const res={code:200,headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(body){this.body=body}}
  await handler({method,url:'/v1/'+path,headers:{},socket:{remoteAddress:'127.0.0.1'}},res)
  return res
}
test('wallet identity gets an exact JSON media type and the preview certificate',async ()=>{
  const r={headers:{},setHeader(k,v){this.headers[k]=v},end(data){this.body=JSON.parse(data)}}
  await handler({method:'GET',url:'/api/kairo?route=assetlinks'},r)
  assert.equal(r.headers['Content-Type'],'application/json')
  const [entry]=r.body
  assert.deepEqual(entry.relation,['delegate_permission/common.handle_all_urls'])
  assert.equal(entry.target.package_name,'app.kairo.seeker')
  assert.match(entry.target.sha256_cert_fingerprints[0],/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
})
test('readiness only exposes configuration status, never provider credentials',async t=>{
  providers(t)
  process.env.COINGECKO_PRO_API_KEY='mock-cg-secret'
  process.env.SOLANA_RPC_URL='https://rpc.example/?key=mock-rpc-secret'
  const r=await request('ready')
  assert.deepEqual(r.body.data,{status:'ok',mode:'portable',coinGecko:'pro',rpc:'configured'})
  assert.equal(r.headers['Cache-Control'],'private, no-store')
})
test('concurrent public reads share requests, failed requests can be retried',async t=>{
  providers(t)
  let calls=0
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls++
    assert.equal(new URL(url).hostname,'api.coingecko.com')
    assert.equal(init.headers['x-cg-pro-api-key'],undefined)
    if(calls===1)throw Error('private provider detail')
    return Response.json([[Date.now(),1,2,1,2]])
  })
  const read=()=>request('markets/solana/candles?days=7')
  const results=await Promise.all([read(),read()])
  assert.equal(calls,1)
  for(const r of results){
    assert.equal(r.code,503)
    assert.doesNotMatch(JSON.stringify(r.body),/private provider detail/)
    assert.equal(r.headers['Cache-Control'],'private, no-store')
  }
  const retry=await read()
  assert.equal(calls,2)
  assert.equal(retry.code,200)
  assert.equal(retry.body.data.items[0].close,'2')
})
test('Pro can serve just spot prices when listings fail and flags incomplete coverage',async t=>{
  providers(t)
  process.env.COINGECKO_PRO_API_KEY='mock-secret'
  let age=200
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(new URL(url).hostname,'pro-api.coingecko.com')
    assert.equal(init.headers['x-cg-pro-api-key'],'mock-secret')
    if(!url.includes('/simple/price'))return new Response(null,{status:429})
    return Response.json({solana:{usd:60,last_updated_at:timestamp()},'usd-coin':{usd:0.99,last_updated_at:timestamp()-age}})
  })
  const limited=await request('markets')
  assert.equal(limited.body.data.items[1].priceUsd,null)
  assert.equal(limited.body.data.freshness,'stale')
  age=10
  const good=await request('markets')
  assert.equal(good.body.data.freshness,'fresh')
  assert.equal(good.body.data.items[1].priceUsd,'0.99')
  assert.doesNotMatch(JSON.stringify(good.body),/mock-secret/)
})
test('only valid read-only requests reach Jupiter, estimates are never shared or cached',async t=>{
  providers(t)
  let calls=0
  t.mock.method(globalThis,'fetch',async url=>{
    assert.equal(new URL(url).hostname,'api.jup.ag')
    calls++
    return Response.json({inputMint:mint,outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',inAmount:'1',outAmount:calls===1?'18446744073709551616':'2'})
  })
  const path='exit/'+mint+'?amount='
  for(const value of ['-1','0','1e3','18446744073709551616']){
    assert.equal((await request(path+value)).code,400)
  }
  assert.equal((await request(path+'1','POST')).code,405)
  assert.equal(calls,0)
  const [invalid,valid]=await Promise.all([request(path+'1'),request(path+'1')])
  assert.equal(invalid.code,503)
  assert.equal(valid.body.data.outAmount,'2')
  assert.equal(valid.headers['Cache-Control'],'private, no-store')
  assert.equal(calls,2)
})
