import React,{useEffect,useState} from 'react'
import {ActivityIndicator,Alert,BackHandler,Pressable,RefreshControl,ScrollView,View} from 'react-native'
import {StatusBar} from 'expo-status-bar'
import {useRouter,useLocalSearchParams} from 'expo-router'
import {useMobileWallet} from '@wallet-ui/react-native-kit'
import {useQuery} from '@tanstack/react-query'
import {useFonts} from 'expo-font'
import {SafeAreaView} from 'react-native-safe-area-context'
import {createMMKV} from 'react-native-mmkv'
import {Radar} from '../../apps/mobile-ui/Radar'
import {Seeker,StressLab} from '../../apps/mobile-ui/Seeker'
import {SKR,parseMint} from '../../apps/mobile-ui/intelligence'
import {Home} from '../../apps/mobile-ui/Home'
import {Markets,AssetDetail,useMarkets,useWatch} from '../../apps/mobile-ui/markets'
import {DeviceAlerts,usePriceAlerts} from '../../apps/mobile-ui/DeviceAlerts'
import EveAssistant from '../../apps/eve-ui/EveAssistant'
import {api,errorText,SOL,USDC,units,money,type Tokens,type Market} from '../../apps/mobile-ui/api'
import {Action,Brand,Card,DataSource,Design,fonts,Icon,IconButton,Status,T,styles,useColors} from '../../apps/mobile-ui/design'
import {answerEve,type EveQuery} from '../../packages/eve/index.mjs'

const preferences=createMMKV({id:'kairo.preferences'})
const tabs=[['Home','home-outline'],['Markets','stats-chart-outline'],['Radar','pulse-outline'],['Seeker','phone-portrait-outline'],['Portfolio','pie-chart-outline']] as const
type Tab=typeof tabs[number][0]
type Live={address:string;coverage:{native:boolean;spl:boolean;token2022:boolean};assets:{mint:string|null;decimals:number;amountBaseUnits:string}[];observedAt:string;network:'mainnet-beta'}
type Panel={kind:'hub'|'scan'|'radar'|'share';mint:string}

export default function Kairo(){
 const [loaded]=useFonts(fonts)
 const [theme,setTheme]=useState<'dark'|'light'>('dark')
 if(!loaded)return <ActivityIndicator/>
 return <Design theme={theme}><Content theme={theme} toggle={()=>setTheme(theme==='dark'?'light':'dark')}/></Design>
}
function Content({theme,toggle}:{theme:'dark'|'light';toggle:()=>void}){
 const c=useColors(),router=useRouter(),wallet=useMobileWallet(),address=wallet.account?.address
 const [tab,setTab]=useState<Tab>('Home')
 const [panel,setPanel]=useState<Panel|null>(null)
 const [selected,select]=useState<Market|null>(null)
 const [eve,setEve]=useState(false),[alerts,setAlerts]=useState(false)
 const [watch,setWatch]=useState<string[]>(()=>preferences.getString('watch')?.split(',').filter(Boolean)??['solana','usd-coin'])
 useEffect(()=>{preferences.set('watch',watch.join(','))},[watch])
 const markets=useMarkets(),watched=useWatch(watch)
 const active=usePriceAlerts(markets.data,watched.data)
 const alertFeed=markets.data?{...markets.data,items:[...new Map([...markets.data.items,...(watched.data?.items??[]),...(selected?[selected]:[])].map(m=>[m.id,m])).values()]}:watched.data
 const live=useQuery({queryKey:['mainnet',address],enabled:!!address,retry:false,refetchInterval:45000,gcTime:0,
  queryFn:async({signal})=>{
    const result=await api<Live>('/public-wallets/'+address+'/overview',{signal})
    if(result.network!=='mainnet-beta'||result.address!==address)throw Error('Wallet or network mismatch')
    return result
  }})
 const data=address?live.data:undefined
 const coverage=data?.coverage
 const partial=coverage&&(!coverage.native||!coverage.spl||!coverage.token2022)
 const balances=data?.assets.map(a=>({...a,native:a.mint===null,mint:a.mint??SOL})).filter(a=>a.native||a.amountBaseUnits!=='0')
 const mints=[...new Set(balances?.map(b=>b.mint))].slice(0,30).join(',')
 const prices=useQuery({queryKey:['token-prices',mints],enabled:!!mints&&tab==='Portfolio',retry:false,refetchInterval:60000,queryFn:({signal})=>api<Tokens>('/tokens?mints='+mints,{signal})})
 const {jump,mint}=useLocalSearchParams<{jump?:string;mint?:string}>()
 function close(){setAlerts(false);setEve(false);select(null);setPanel(null)}
 function navigate(next:Tab){close();setTab(next)}
 function show(kind:Panel['kind'],value=''){close();setPanel({kind,mint:value})}
 function research(value:string){show('radar',value)}
 function back(){if(panel)setPanel(null);else navigate('Home')}
 useEffect(()=>{
   if(!jump)return
   const frame=requestAnimationFrame(()=>{
     close()
     if(jump==='alerts')setAlerts(true)
     else if(jump==='trade'||jump==='portfolio')setTab(jump==='trade'?'Radar':'Portfolio')
     else if(jump==='scan'||jump==='share'||jump==='radar')setPanel({kind:jump,mint:typeof mint==='string'?parseMint(mint)??'':''})
     router.setParams({jump:'',mint:''})
   })
   return ()=>cancelAnimationFrame(frame)
 },[jump,mint,router])
 useEffect(()=>{
   const sub=BackHandler.addEventListener('hardwareBackPress',()=>{
    if(eve)setEve(false)
    else if(alerts)setAlerts(false)
    else if(panel)setPanel(null)
    else if(selected)select(null)
    else if(tab!=='Home')setTab('Home')
    else return false
    return true
   })
   return ()=>sub.remove()
 },[alerts,eve,panel,selected,tab])
 const usdc=markets.data?.items.find(m=>m.id==='usd-coin')
 async function ask(query:EveQuery){
   const row=selected??markets.data?.items.find(m=>m.id===(query.assetId??'solana'))
   const cash=balances?.find(b=>b.mint===USDC)
   const owned=address&&data&&!partial?{mode:'LIVE' as const,accountId:String(address),subjectId:String(address)}:null
   return answerEve({query:{...query,mode:'LIVE'},scope:owned?{...owned,access:'WATCH_ONLY'}:{mode:'LIVE',accountId:null,subjectId:null,access:'PUBLIC'},
    portfolio:owned&&data?{...owned,cashUsdc:cash?units(cash.amountBaseUnits,cash.decimals):'0',assetCount:balances?.length??0,asOf:data.observedAt}:null,
    market:row?.priceUsd&&row.asOf?{source:'CoinGecko',sourceUrl:'https://www.coingecko.com/',assetId:row.id,symbol:row.symbol,priceUsd:row.priceUsd,asOf:row.asOf,change24hPct:row.change24hPct}:null})
 }
 function refresh(){if(address)void live.refetch();void markets.refetch();if(watch.length)void watched.refetch();if(mints&&tab==='Portfolio')void prices.refetch()}
 function connect(){void (address?wallet.disconnect():wallet.connect()).catch(()=>Alert.alert('Wallet request closed','Open a compatible Solana wallet and retry.'))}
 const rows=balances?.map(b=>{
   const info=prices.data?.items.find(t=>t.mint===b.mint)
   const global=markets.data?.items.find(m=>m.id===(b.mint===SOL?'solana':b.mint===USDC?'usd-coin':''))
   const price=info?.price??global?.priceUsd
   const amount=units(b.amountBaseUnits,b.decimals)
   const symbol=b.native?'SOL':b.mint===SOL?'wSOL':b.mint===USDC?'USDC':b.mint===SKR?'SKR':info?.symbol??'Token'
   return {...b,amount,symbol,value:price&&Number.isFinite(Number(amount)*Number(price))?Number(price)*Number(amount):null}
 })
 const valued=rows?.flatMap(r=>r.value===null?[]:[r.value])??[]
 const currentMint=panel?.mint??SOL
 return <SafeAreaView style={{flex:1,backgroundColor:c.background}} edges={['top','bottom']}>
   <StatusBar style={theme==='dark'?'light':'dark'}/>
   <View style={[styles.between,{paddingHorizontal:14,minHeight:56,borderBottomWidth:1,borderBottomColor:c.line}]}>
     <Brand/><View style={[styles.row,{gap:0}]}><T kind="caption" color={c.positive}>● Mainnet</T>
     <IconButton label="Price alerts" name="notifications-outline" onPress={()=>{setEve(false);setAlerts(true)}}/>
     <IconButton label="Ask EVE" name="sparkles-outline" onPress={()=>setEve(true)}/></View>
   </View>
   <View style={{flex:1}}>
    {eve?<EveAssistant mode="LIVE" theme={theme} contextId={address??null} assetId={selected?.id} assetSymbol={selected?.symbol} ask={ask} onClose={()=>setEve(false)}/>:
     alerts?<DeviceAlerts feed={alertFeed} alerts={active} initial={selected?.id} back={()=>setAlerts(false)}/>:
     panel?.kind==='hub'||(!panel&&tab==='Seeker')?<Seeker open={research} back={back}/>:
     panel||tab==='Radar'?<Radar key={currentMint+panel?.kind} start={currentMint} scan={panel?.kind==='scan'} shared={panel?.kind==='share'} balances={balances} usdc={usdc} back={back} browse={()=>navigate('Markets')}/>:
     selected?<AssetDetail market={selected} watched={watch.includes(selected.id)} onWatch={()=>setWatch(items=>items.includes(selected.id)?items.filter(id=>id!==selected.id):[...items,selected.id])}
      onBack={()=>select(null)} onEve={()=>setEve(true)} research={research}/>:
     tab==='Home'?<Home address={address} onWallet={()=>address?navigate('Portfolio'):connect()} refreshed={live.isRefetching||markets.isRefetching} refresh={refresh}
       scan={()=>show('scan')} hub={()=>navigate('Seeker')} browse={()=>navigate('Markets')} research={research} watch={watched.data} onOpen={select}/>:
     tab==='Markets'?<Markets onOpen={select} watch={watch} research={research}/>:
     <ScrollView contentContainerStyle={{padding:18,gap:16,paddingBottom:42}} refreshControl={<RefreshControl refreshing={live.isRefetching} onRefresh={refresh}/>}>
       <T kind="heading">Portfolio</T>
       {!address?<Card><T kind="title">Your mainnet wallet</T><T color={c.muted}>Connect to view SOL, SPL and Token-2022 balances. Your public address is sent to the RPC service.</T><Action primary onPress={connect}>Connect wallet</Action></Card>:<>
        <T kind="caption">{address}</T>
        {live.isPending&&<Status message="Reading mainnet balances…"/>}
        {live.error&&<Status message={errorText(live.error)} retry={refresh}/>}
        {partial&&<Status message="Partial wallet coverage. Pull down to retry."/>}
        {rows&&<Card><T color={c.muted}>Priced holdings</T><T kind="hero">{valued.length?money(String(valued.reduce((a,b)=>a+b,0))):'—'}</T>
          <T kind="caption">{valued.length} of {rows.length} holdings priced · estimates exclude assets with no price</T>
          <DataSource name="CoinGecko · GeckoTerminal" when={prices.data?.observedAt??markets.data?.observedAt} stale={!!prices.error}/>
        </Card>}
        {data&&<T kind="caption" color={c.muted}>Solana RPC · {new Date(data.observedAt).toLocaleString()}</T>}
        {rows?.map((b,i)=><Pressable key={b.mint+i} onPress={()=>research(b.mint)} style={[styles.between,{paddingVertical:10,borderBottomWidth:1,borderBottomColor:c.line}]}>
         <View style={{flex:1}}><T kind="label">{b.symbol}</T><T kind="caption" color={c.muted}>{b.native?'Native SOL':b.mint.slice(0,6)+'…'+b.mint.slice(-5)}</T></View>
         <View style={{maxWidth:'65%',alignItems:'flex-end'}}><T kind="label">{money(b.value===null?null:String(b.value))}</T><T kind="caption">{b.amount}</T></View><Icon name="chevron-forward-outline"/></Pressable>)}
        {balances&&markets.data&&!partial&&<StressLab balances={balances} markets={markets.data.items}/>}
        <Action onPress={connect}>Disconnect wallet</Action></>}
        <Action onPress={toggle}>{theme==='dark'?'Use light theme':'Use dark theme'}</Action>
     </ScrollView>}
   </View>
   {!eve&&!alerts&&<View style={{flexDirection:'row',borderTopWidth:1,borderTopColor:c.line,backgroundColor:c.surface}}>
     {tabs.map(([name,icon])=><Pressable key={name} accessibilityRole="tab" accessibilityState={{selected:tab===name}} onPress={()=>navigate(name)} style={{flex:1,minHeight:62,alignItems:'center',justifyContent:'center',gap:3}}>
       <Icon name={icon} color={tab===name?c.action:c.muted}/><T kind="caption" color={tab===name?c.action:c.muted} style={{fontSize:11}}>{name}</T>
     </Pressable>)}
   </View>}
 </SafeAreaView>
}
