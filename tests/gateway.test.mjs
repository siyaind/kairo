import {test} from 'node:test'
import assert from 'node:assert/strict'
import handler from '../apps/gateway/api/kairo.mjs'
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
  assert.deepEqual(r.body.data,{status:'ok',mode:'live',network:'mainnet-beta',jupiter:'keyless',coinGecko:'pro',rpc:'configured'})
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

test('Jupiter receives its own key only as a header and returns no signing data',async t=>{
  providers(t)
  process.env.JUPITER_API_KEY='mock-jupiter-only'
  process.env.COINGECKO_PRO_API_KEY='mock-cg-only'
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(new URL(url).host,'api.jup.ag')
    assert.equal(init.headers['x-api-key'],'mock-jupiter-only')
    assert.equal(init.headers['x-cg-pro-api-key'],undefined)
    assert.doesNotMatch(url,/mock-|taker|api-key/)
    return Response.json({inputMint:mint,outputMint:'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',inAmount:'42',outAmount:'1234',transaction:'secret-response'})
  })
  const readiness=await request('ready')
  assert.equal(readiness.body.data.jupiter,'configured')
  assert.doesNotMatch(JSON.stringify(readiness.body),/mock-/)
  const result=await request('exit/'+mint+'?amount=42')
  assert.equal(result.body.data.outAmount,'1234')
  assert.doesNotMatch(JSON.stringify(result.body),/mock-|secret-response|transaction/)
})

test('search retrieves remote IDs beyond the displayed page and preserves their order',async t=>{
  providers(t)
  const queries=[]
  t.mock.method(globalThis,'fetch',async url=>{
    const u=new URL(url)
    queries.push(u.pathname)
    if(u.pathname.endsWith('/search')){
      assert.equal(u.searchParams.get('query'),'coin + test')
      return Response.json({coins:Array.from({length:32},(_,i)=>({id:'coin-'+i}))})
    }
    assert.equal(u.searchParams.get('ids'),'coin-30,coin-31')
    return Response.json(['coin-31','coin-30'].map(id=>({id,name:id,symbol:id,current_price:2})))
  })
  const r=await request('search?q=coin%20%2B%20test&page=2')
  assert.deepEqual(r.body.data.items.map(m=>m.id),['coin-30','coin-31'])
  assert.equal(r.body.data.nextPage,null)
  assert.equal(queries.length,2)
})

test('Solana pool search verifies each mint, separates duplicate names and omits quote-side changes',async t=>{
  providers(t)
  process.env.COINGECKO_PRO_API_KEY='mock-gecko'
  const second='SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
  const token=(address,id='solana_'+address)=>({type:'token',id,attributes:{address,symbol:'TWIN',name:'Twin',image_url:'https://example.org/tracker'}})
  const pool=(base,quote,reserve)=>({attributes:{reserve_in_usd:String(reserve),price_change_percentage:{h24:'20'},base_token_price_usd:'2',quote_token_price_usd:'5'},
    relationships:{base_token:{data:{id:'solana_'+base}},quote_token:{data:{id:'solana_'+quote}}}})
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const u=new URL(url)
    assert.equal(u.hostname,'pro-api.coingecko.com')
    assert.equal(u.searchParams.get('network'),'solana')
    assert.equal(init.headers['x-cg-pro-api-key'],'mock-gecko')
    return Response.json({included:[token(mint),token(second),token('wrong','solana_'+mint)],
      data:[pool(mint,second,10),pool(mint,second,50),pool(second,mint,0)]})
  })
  const result=await request('discover?q=twin')
  const rows=result.body.data.items
  assert.equal(rows.length,2)
  assert.equal(rows[0].reserve,'50')
  assert.equal(rows[0].image,undefined)
  assert.equal(rows[0].change,'20')
  assert.equal(rows[1].change,null)
  assert.equal(rows[1].price,'5')
})

test('malformed mint or search batches fail before using paid endpoints',async t=>{
  providers(t)
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected network call')})
  for(const path of ['tokens?mints=invalid','watch?ids=solana,../path','search?q=b','discover?page=99','discover?q='+('X'.repeat(65))]){
    assert.equal((await request(path)).code,400)
  }
  assert.equal(network.mock.callCount(),0)
})

test('browsing pages can reach coins beyond the old first 3000 listings',async t=>{
  providers(t)
  t.mock.method(globalThis,'fetch',async url=>{
    const params=new URL(url).searchParams
    assert.equal(params.get('page'),'32')
    assert.equal(params.get('per_page'),'100')
    return Response.json(Array.from({length:100},(_,i)=>({id:'m'+i,name:'coin',symbol:'unit',current_price:1})))
  })
  const more=await request('markets?page=32')
  assert.equal(more.body.data.items.length,100)
  assert.equal(more.body.data.nextPage,33)
  assert.equal((await request('markets?page=251')).code,400)
})
