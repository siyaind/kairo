import React,{useEffect,useRef,useState} from 'react'
import {Alert,Image,Linking,Pressable,ScrollView,TextInput,View} from 'react-native'
import {CameraView,useCameraPermissions} from 'expo-camera'
import * as Haptics from 'expo-haptics'
import {useQuery} from '@tanstack/react-query'
import {api,amountUnits,errorText,money,percent,SOL,USDC,units,type Market,type Balance} from './api'
import {Action,Card,DataSource,IconButton,images,Status,T,styles,useColors} from './design'
import {compare,explain,parseMint,portion,SKR,type Research,type Route} from './intelligence'

export function useRadar(mint:string){
  return useQuery({queryKey:['radar',mint],queryFn:({signal})=>api<Research>('/radar/'+mint,{signal}),enabled:!!mint,staleTime:30000,refetchInterval:60000,retry:false})
}
function Evidence({text}:{text:string}){
  const c=useColors()
  return <View style={[styles.row,{alignItems:'flex-start',paddingTop:4}]}>
    <Image source={images.avatar} style={{width:42,height:48}} resizeMode="contain"/>
    <View style={{flex:1,gap:4}}><T kind="label" color={c.action}>EVE · What this means</T><T kind="caption">{text}</T></View>
  </View>
}
function Exit({asset,usdc,balance}:{asset:Research;usdc?:Market;balance?:Balance}){
 const c=useColors()
 const held=balance&&balance.decimals===asset.decimals&&BigInt(balance.amountBaseUnits)>0n?units(balance.amountBaseUnits,balance.decimals):null
 const [amount,setAmount]=useState(held??'')
 const [size,setSize]=useState(100)
 const [now,setNow]=useState(Date.now)
 const [quotes,setQuotes]=useState<Record<number,Route|null>>({})
 const [busy,setBusy]=useState(false)
 const run=useRef<AbortController|null>(null)
 const base=amountUnits(amount,asset.decimals)??''
 const raw=portion(base,size)
 useEffect(()=>()=>run.current?.abort(),[])
 useEffect(()=>{if(!Object.keys(quotes).length)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[quotes])
 const clock=Math.max(now,Date.now())
 const quote=quotes[size]
 const result=raw&&quote?compare(quote,asset,raw,usdc,clock):null
 const delta=result?.comparison
 function change(input:string){setAmount(input);setQuotes({})}
 async function estimate(all:boolean){
   if(!raw||run.current)return
   const controller=new AbortController()
   run.current=controller
   setBusy(true);setQuotes({})
   try{
     const steps=all?[100,50,25]:[size]
     if(all)setSize(100)
     for(const [i,n] of steps.entries()){
       const amountRaw=portion(base,n)
       if(!amountRaw)continue
       if(i)await new Promise(resolve=>setTimeout(resolve,2150))
       if(controller.signal.aborted)return
       const answer=await api<Route>('/exit/'+asset.mint+'?amount='+amountRaw,{signal:controller.signal}).catch(()=>null)
       if(controller.signal.aborted)return
       setNow(Date.now());setQuotes(old=>({...old,[n]:answer}))
     }
   }finally{if(!controller.signal.aborted)setBusy(false);run.current=null}
 }
 return <Card>
   <View style={styles.between}><T kind="title">Exit Intelligence</T><T kind="caption" color={c.action}>USDC</T></View>
   <T kind="caption" color={c.muted}>Position size · {asset.symbol}</T>
   <View style={styles.row}><TextInput value={amount} editable={!busy} placeholder="0.00" placeholderTextColor={c.muted} onChangeText={change} accessibilityLabel="Position amount" inputMode="decimal" maxLength={38} style={{flex:1,minHeight:48,fontSize:24,color:c.text,borderBottomWidth:1,borderColor:c.line}}/>
   {held&&<Action disabled={busy} onPress={()=>change(held)}>Use balance</Action>}</View>
   <View style={styles.row}>{[10,25,50,100].map(n=><Pressable key={n} accessibilityRole="button" onPress={()=>setSize(n)} style={{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:n===size?c.action:c.surfaceRaised}}><T kind="label" color={n===size?c.onAction:c.text}>{n}%</T></Pressable>)}</View>
   <Action primary disabled={!raw||busy} onPress={()=>void estimate(false)}>{busy?'Checking Jupiter…':'Quote '+size+'% in USDC'}</Action>
   <Action disabled={!portion(base,25)||!portion(base,100)||busy} onPress={()=>void estimate(true)}>Compare 25% · 50% · 100%</Action>
   {!!Object.keys(quotes).length&&<><View style={styles.between}><T kind="caption" color={c.muted}>Size</T><T kind="caption" color={c.muted}>USDC out</T><T kind="caption" color={c.muted}>vs market</T></View>
    {[10,25,50,100].filter(n=>n in quotes).map(n=>{
      const q=quotes[n],v=q?compare(q,asset,portion(base,n)??'',usdc,clock):null
      return <Pressable key={n} onPress={()=>setSize(n)} style={[styles.between,{minHeight:44,borderBottomWidth:1,borderBottomColor:c.line}]}>
        <T kind="label" color={n===size?c.action:c.text}>{n}%</T><T kind="label">{v?v.proceeds.toLocaleString('en-US',{maximumFractionDigits:6}):q?'Expired':'Unavailable'}</T>
        <T kind="label" color={v?.comparison?(v.comparison.pct<0?c.negative:c.positive):c.muted}>{v?.comparison?percent(String(v.comparison.pct)):'—'}</T>
      </Pressable>
    })}</>}
   {result&&quote&&<><T kind="caption">Jupiter · {quote.router} · {Math.ceil((Date.parse(quote.expiresAt)-clock)/1000)}s left</T>
     {delta?<><View style={styles.between}><T>Market value</T><T kind="label">{money(String(delta.reference))}</T></View>
      <View style={styles.between}><T>Quote value</T><T kind="label">{money(String(delta.estimated))}</T></View>
      <Evidence text={'The '+size+'% quote is '+money(String(Math.abs(delta.delta)))+(delta.delta<0?' below':' above')+' the market reference. Timing, routing, fees and spread can all affect this gap.'}/>
      <DataSource when={usdc?.asOf} name="USDC data provided by CoinGecko"/></>:<T kind="caption">Fresh USD prices unavailable for comparison.</T>}</>}
   {quote===null&&<T kind="caption" color={c.warning}>No quote returned. Try a smaller size or retry shortly.</T>}
   <T kind="caption" color={c.muted}>Only the mint and size go to Jupiter. Quotes are sampled seconds apart and exclude network costs.</T>
 </Card>
}
function Swap({mint,symbol}:{mint:string;symbol:string}){
 const c=useColors()
 const other=mint===USDC?SOL:USDC
 function open(sell:boolean){
  const pair=sell?[mint,other]:[other,mint]
  const labels=sell?[symbol,mint===USDC?'SOL':'USDC']:[mint===USDC?'SOL':'USDC',symbol]
  Alert.alert('Open Jupiter on mainnet?',labels.join(' → ')+'\n\n'+pair.join('\n→ ')+
   '\n\nVerify both mints, enter the amount and review a fresh quote on jup.ag. Only a wallet approval can move funds.',[
    {text:'Cancel',style:'cancel'},{text:'Open Jupiter',onPress:()=>void Linking.openURL('https://jup.ag/swap/'+pair.join('-')).catch(()=>Alert.alert('Unable to open Jupiter'))}
   ])
 }
 return <View style={styles.stack}><View style={styles.row}>
  <View style={{flex:1}}><Action primary icon="arrow-down-outline" onPress={()=>open(false)}>Buy</Action></View>
  <View style={{flex:1}}><Action icon="arrow-up-outline" onPress={()=>open(true)}>Sell</Action></View>
 </View><T kind="caption" color={c.muted}>Swap on Jupiter ↗  ·  Confirm in your wallet</T></View>
}

export function Radar({start,scan,shared,back,balances,usdc,browse}:{start:string;scan:boolean;shared:boolean;back:()=>void;balances?:Balance[];usdc?:Market;browse:()=>void}){
  const c=useColors()
  const [mint,setMint]=useState(parseMint(start)??''),[input,setInput]=useState(start),[camera,setCamera]=useState(scan)
  const [problem,setProblem]=useState(shared&&!parseMint(start)?'Share one Solana mint, or paste it below.':'')
  const [permission,request]=useCameraPermissions()
  const query=useRadar(mint)
  const asset=query.data
  const pool=asset?.pools[0]
  const [now,setNow]=useState(Date.now)
  useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(t)},[])
  function investigate(value:string){
    setCamera(false)
    const next=parseMint(value)
    if(!next){setMint('');setInput('');setProblem('Provide exactly one Solana mint. Payment links and ambiguous codes are never executed.');return}
    setInput(next);setMint(next);setProblem('')
    if(next===mint)void query.refetch()
    void Haptics.selectionAsync()
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:18,gap:14,paddingBottom:44}}>
    <View style={styles.between}><View style={styles.row}><IconButton label="Back" name="arrow-back-outline" onPress={back}/><T kind="heading">Market Radar</T></View>
    <IconButton label="Scan token QR" name="qr-code-outline" onPress={()=>setCamera(!camera)}/></View>
    {camera&&<Card>{permission?.granted?<CameraView style={{height:230,borderRadius:16}} barcodeScannerSettings={{barcodeTypes:['qr']}} onBarcodeScanned={e=>investigate(e.data)}/>:<Action onPress={()=>void (permission?.canAskAgain===false?Linking.openSettings():request())}>Allow camera for QR codes</Action>}
      <T kind="caption" color={c.muted}>Scan a token mint. KAIRO never opens payment links.</T><Action onPress={()=>setCamera(false)}>Close scanner</Action></Card>}
    <View style={[styles.row,{backgroundColor:c.surfaceRaised,borderRadius:14,paddingLeft:14}]}>
      <TextInput accessibilityLabel="Solana mint or token URL" autoCapitalize="none" autoCorrect={false} placeholderTextColor={c.muted} placeholder="Paste a Solana mint or link" style={{flex:1,color:c.text,minHeight:50}} maxLength={4096} onChangeText={v=>{setInput(v);setMint('');setProblem('')}} value={input===mint&&mint?'':input} onSubmitEditing={()=>investigate(input)}/>
      <IconButton name="arrow-forward-circle" label="Research mint" onPress={()=>investigate(input)}/>
    </View>
    <View style={[styles.row,{flexWrap:"wrap"}]}><Action onPress={browse}>Find</Action><Action onPress={()=>investigate(SOL)} primary={mint===SOL}>SOL</Action><Action onPress={()=>investigate(SKR)} primary={mint===SKR}>SKR</Action><Action onPress={()=>setCamera(true)} icon="scan-outline">Scan QR</Action></View>
    {problem&&<Status message={problem}/>}
    {!!mint&&query.isPending&&<Status message="Looking up this mint on Solana…"/>}
    {query.error&&<Status message={errorText(query.error)} retry={()=>void query.refetch()}/>}
    {asset&&<><View style={{gap:5}}>
      <T kind="label" color={c.action}>{asset.symbol}  /  {asset.name}</T><T kind="hero">{money(asset.price)}</T>
      <T kind="caption" color={c.muted}>{mint===SKR?'Solana Mobile SKR':mint===SOL?'Solana · Mint address':'Check the mint independently. Names can be copied.'}</T>
      <T kind="caption">{mint}</T>
      <DataSource when={asset.observedAt} name="On-chain data provided by GeckoTerminal" url={asset.sourceUrl} stale={now-Date.parse(asset.observedAt)>120000}/>
    </View>
    <Swap mint={asset.mint} symbol={asset.symbol}/>
    {pool?<Card><View style={styles.between}><T kind="label">Highest volume in sample</T><T kind="caption" color={c.muted}>24h</T></View><T kind="title">{pool.name}</T>
      <View style={styles.between}>{[['Pool reserves',money(pool.reserve,true)],['Volume',money(pool.volume,true)],['Base move',percent(pool.change)]].map(([key,value])=><View key={key}><T kind="caption" color={c.muted}>{key}</T><T kind="label">{value}</T></View>)}</View>
      <Evidence text={explain(pool)}/>
      <T kind="caption" color={c.muted}>{pool.dex}{pool.created?' · Since '+new Date(pool.created).toLocaleDateString():''}</T>
    </Card>:<Status message="No pools with reported reserves for this mint."/>}
    {mint!==USDC&&<Exit key={mint} asset={asset} usdc={usdc} balance={balances?.find(b=>b.mint===mint)}/>}
    {asset.pools.length>1&&<Card><T kind="title">Compare pools</T><T kind="caption" color={c.muted}>Venue and pair · reported reserves</T>{asset.pools.map(p=><Pressable accessibilityRole="link" onPress={()=>void Linking.openURL('https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(p.address))} key={p.address} style={[styles.between,{minHeight:48}]}><View style={{flex:1}}><T kind="label">{p.name}</T><T kind="caption" color={c.muted}>{p.dex}</T></View><T kind="label" color={c.action}>{money(p.reserve,true)} ↗</T></Pressable>)}<DataSource name="Powered by GeckoTerminal" url={asset.sourceUrl} when={asset.observedAt}/></Card>}
    </>}
  </ScrollView>
}
