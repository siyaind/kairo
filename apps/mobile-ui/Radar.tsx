import React,{useEffect,useState} from 'react'
import {Image,Linking,Pressable,ScrollView,TextInput,View} from 'react-native'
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
  const [amount,setAmount]=useState(held??'1'),[size,setSize]=useState(100),[now,setNow]=useState(Date.now)
  const raw=portion(amountUnits(amount,asset.decimals)??'',size)
  const quote=useQuery({queryKey:['estimate',asset.mint,raw],queryFn:({signal})=>api<Route>('/exit/'+asset.mint+'?amount='+raw,{signal}),enabled:false,retry:false,gcTime:30000})
  useEffect(()=>{if(!quote.data)return;const timer=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(timer)},[quote.data])
  const clock=Math.max(now,Date.now())
  const result=raw&&quote.data?compare(quote.data,asset,raw,usdc,clock):null
  const delta=result?.comparison
  return <Card>
    <View style={styles.between}><T kind="title">Exit Intelligence</T><T kind="caption" color={c.action}>Preview</T></View>
    <T kind="caption" color={c.muted}>{held&&held===amount?'Current position':'Hypothetical position'} · {asset.symbol}</T>
    <View style={styles.row}><TextInput value={amount} onChangeText={setAmount} accessibilityLabel="Position amount" inputMode="decimal" maxLength={38} style={{flex:1,minHeight:48,fontSize:24,color:c.text,borderBottomWidth:1,borderColor:c.line}}/>
    {held&&<Action onPress={()=>setAmount(held)}>Use balance</Action>}</View>
    <View style={styles.row}>{[10,25,50,100].map(n=><Pressable accessibilityRole="button" accessibilityState={{selected:size===n}} key={n} onPress={()=>setSize(n)} style={{flex:1,borderRadius:12,backgroundColor:n===size?c.action:c.surfaceRaised,minHeight:44,alignItems:'center',justifyContent:'center'}}><T kind="label" color={n===size?c.onAction:c.text}>{n}%</T></Pressable>)}</View>
    <Action primary disabled={!raw||quote.isFetching} onPress={()=>{setNow(Date.now());void quote.refetch()}}>{quote.isFetching?'Checking Jupiter…':raw?'Estimate '+units(raw,asset.decimals)+' '+asset.symbol:'Enter a valid size'}</Action>
    {quote.isError?<Status message={errorText(quote.error)}/>:result&&quote.data?<View style={{gap:8}}>
      <T kind="caption" color={c.muted}>Estimated output · {quote.data.router??'Jupiter'}</T>
      <T kind="title">{units(quote.data.outAmount,6)} USDC</T>
      {delta?<><View style={styles.between}><T>Market value</T><T kind="label">{money(String(delta.reference))}</T></View>
      <View style={styles.between}><T>Quote value</T><T kind="label">{money(String(delta.estimated))}</T></View>
      <Evidence text={'This quote is '+Math.abs(delta.pct).toFixed(2)+'% '+(delta.delta<0?'below':'above')+' the reference. Pricing time, spread, route and fees can all affect the difference. It does not isolate price impact.'}/></>:<T kind="caption">Fresh USD prices unavailable for comparison.</T>}
      <T kind="caption" color={c.muted}>Jupiter · {new Date(quote.data.observedAt).toLocaleTimeString()} · {Math.ceil((Date.parse(quote.data.expiresAt)-clock)/1000)}s left{quote.data.feeBps!=null?' · Reported fee '+quote.data.feeBps+' bps':''}</T>
      {delta&&<DataSource when={usdc?.asOf} name="USDC data provided by CoinGecko"/>}
    </View>:quote.data?<T color={c.warning}>Estimate expired. Check again for a fresh route.</T>:null}
    <T kind="caption" color={c.muted}>Only this size and mint go to Jupiter. Output may change. Network fees excluded. No order is sent.</T>
  </Card>
}

export function Radar({start,scan,shared,back,balances,usdc,practice}:{start:string;scan:boolean;shared:boolean;back:()=>void;balances?:Balance[];usdc?:Market;practice:()=>void}){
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
    <View style={styles.row}><Action onPress={()=>investigate(SOL)} primary={mint===SOL}>SOL</Action><Action onPress={()=>investigate(SKR)} primary={mint===SKR}>SKR</Action><Action onPress={()=>setCamera(true)} icon="scan-outline">Scan QR</Action></View>
    {problem&&<Status message={problem}/>}
    {mint&&query.isPending&&<Status message="Looking up this mint on Solana…"/>}
    {query.error&&<Status message={errorText(query.error)} retry={()=>void query.refetch()}/>}
    {asset&&<><View style={{gap:5}}>
      <T kind="label" color={c.action}>{asset.symbol}  /  {asset.name}</T><T kind="hero">{money(asset.price)}</T>
      <T kind="caption" color={c.muted}>{mint===SKR?'Solana Mobile SKR':mint===SOL?'Solana · Mint address':'Check the mint independently. Names can be copied.'}</T>
      <T kind="caption">{mint}</T>
      <DataSource when={asset.observedAt} name="On-chain data provided by GeckoTerminal" url={asset.sourceUrl} stale={now-Date.parse(asset.observedAt)>120000}/>
    </View>
    {pool?<Card><View style={styles.between}><T kind="label">Highest volume in sample</T><T kind="caption" color={c.muted}>24h</T></View><T kind="title">{pool.name}</T>
      <View style={styles.between}>{[['Pool reserves',money(pool.reserve,true)],['Volume',money(pool.volume,true)],['Base move',percent(pool.change)]].map(([key,value])=><View key={key}><T kind="caption" color={c.muted}>{key}</T><T kind="label">{value}</T></View>)}</View>
      <Evidence text={explain(pool)}/>
      <T kind="caption" color={c.muted}>{pool.dex}{pool.created?' · Since '+new Date(pool.created).toLocaleDateString():''}</T>
    </Card>:<Status message="No pools with reported reserves for this mint."/>}
    {mint!==USDC&&<Exit key={mint} asset={asset} usdc={usdc} balance={balances?.find(b=>b.mint===mint)}/>}
    {mint===SOL&&<Action onPress={practice} icon="swap-horizontal-outline">Practice SOL / USDC in Demo</Action>}
    {asset.pools.length>1&&<Card><T kind="title">Compare pools</T><T kind="caption" color={c.muted}>Venue and pair · reported reserves</T>{asset.pools.map(p=><Pressable accessibilityRole="link" onPress={()=>void Linking.openURL('https://www.geckoterminal.com/solana/pools/'+encodeURIComponent(p.address))} key={p.address} style={[styles.between,{minHeight:48}]}><View style={{flex:1}}><T kind="label">{p.name}</T><T kind="caption" color={c.muted}>{p.dex}</T></View><T kind="label" color={c.action}>{money(p.reserve,true)} ↗</T></Pressable>)}<DataSource name="Powered by GeckoTerminal" url={asset.sourceUrl} when={asset.observedAt}/></Card>}
    </>}
  </ScrollView>
}
