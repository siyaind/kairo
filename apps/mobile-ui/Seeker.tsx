import React,{useState} from 'react'
import {Alert,Image,NativeModules,Pressable,ScrollView,View} from 'react-native'
import {useMobileWallet} from '@wallet-ui/react-native-kit'
import {useHasSeekerGenesisToken} from '../../src/features/wallet/data-access/use-has-seeker-genesis-token'
import {useGetPrimarySkrDomain} from '../../src/features/wallet/data-access/use-get-primary-skr-domain'
import {useAppCluster} from '../../src/features/cluster/data-access/cluster-provider'
import {executeWalletSignMessage} from '../../src/features/wallet/util/execute-wallet-sign-message'
import type {Address} from '@solana/kit'
import {Action,Card,DataSource,Icon,IconButton,images,T,styles,useColors} from './design'
import {money,units,SOL,USDC,type Balance,type Market} from './api'
import {SKR} from './intelligence'
import {useRadar} from './Radar'

function Identity({address}:{address:Address}){
  const c=useColors(),genesis=useHasSeekerGenesisToken(address),domain=useGetPrimarySkrDomain(address)
  return <View style={{gap:6}}>
    <T kind="label">{domain.data||address.slice(0,6)+'…'+address.slice(-6)}</T>
    <T kind="caption" color={c.muted}>Genesis Token · {genesis.isPending?'Checking mainnet…':genesis.isError?'Check unavailable':genesis.data?'Found in wallet':'None found'}</T>
    <T kind="caption" color={c.muted}>Token ownership does not verify this device.</T>
  </View>
}

const widgets=[['Radar','Market Radar','4 × 2','SOL price and pool move'],['Skr','SKR Tracker','2 × 2','SKR price and market research'],['Brief','EVE Insights','4 × 2','Top pool and available reserves'],['Pulse','Portfolio Pulse','2 × 2','Private shortcut · amounts hidden'],['Quick','Quick Actions','4 × 1','Scan   /   Radar   /   Trade']] as const

export function Seeker({back,tools,open}:{back:()=>void;tools:()=>void;open:(mint:string)=>void}){
  const c=useColors(),wallet=useMobileWallet(),{cluster}=useAppCluster()
  const [busy,setBusy]=useState(false),[proof,setProof]=useState(''),[choice,choose]=useState(0)
  const [kind,label,size,detail]=widgets[choice]
  const quote=useRadar(kind==='Skr'?SKR:SOL)
  const asset=quote.data
  const message='KAIRO · Confirm wallet access on this device. No transaction or spending approval.'
  async function action(task:()=>Promise<unknown>){
    if(busy)return
    setBusy(true);setProof('')
    try{await task()}catch{setProof('Wallet request cancelled or unavailable. Check your wallet app and retry.')}finally{setBusy(false)}
  }
  async function pin(){
    try{if(await NativeModules.KairoWidgets?.pin(kind))return}catch{}
    Alert.alert('Add a widget','Long press your home screen, choose Widgets, then KAIRO · '+label+'.')
  }
  return <ScrollView contentContainerStyle={{padding:18,gap:16,paddingBottom:42}}>
    <View style={styles.row}><IconButton name="arrow-back-outline" label="Back" onPress={back}/><T kind="heading">Seeker Hub</T></View>
    <Card><View style={styles.between}><T kind="title">Wallet</T><T kind="caption" color={c.action}>{cluster.label} · MWA</T></View>
      {wallet.account?<><Identity address={wallet.account.address}/>
        <T kind="caption" color={c.muted}>Message for your wallet</T><T>{message}</T>
        <Action primary disabled={busy} onPress={()=>void action(async()=>{await executeWalletSignMessage({text:message,signMessages:wallet.signMessages});setProof('Signed message returned by wallet. Nothing was broadcast.')})}>Review and sign message</Action>
        <Action disabled={busy} onPress={()=>void action(wallet.disconnect)}>Disconnect wallet</Action>
      </>:<><T>Connect a compatible Android wallet to check your Seeker identity and sign a message.</T>
      <Action primary disabled={busy} onPress={()=>void action(wallet.connect)}>Connect wallet</Action></>}
      {proof&&<T kind="caption" color={c.action}>{proof}</T>}
      <Action onPress={tools}>Sign-in and transaction checks</Action>
    </Card>
    <View style={styles.between}><T kind="title">Launcher widgets</T><T kind="caption" color={c.muted}>{size}</T></View>
    <View style={{backgroundColor:'#24203F',padding:18,gap:7,borderRadius:22,borderWidth:1,borderColor:'#51486F',width:size==='2 × 2'?'65%':'100%',alignSelf:'center'}}>
      <View style={styles.row}><Image source={images.symbol} style={{width:23,height:23}} resizeMode="contain"/><T color="#C6B4FF" kind="label">{label}</T></View>
      <T color="#FFFFFF" kind="title">{kind==='Pulse'?'••••••':kind==='Quick'?'Scan   /   Radar   /   Trade':kind==='Brief'?asset?.pools[0]?.name??'Pool activity':(kind==='Skr'?'SKR':'SOL')+'  '+money(asset?.price)}</T>
      {kind!=='Quick'&&<T color="#DCD8EE" kind="caption">{(kind==='Radar'||kind==='Brief')&&asset?.pools[0]?asset.pools[0].name+' · '+money(asset.pools[0].reserve,true)+' in pool':detail}</T>}
    </View>
    {kind!=='Quick'&&kind!=='Pulse'&&<DataSource name="Powered by GeckoTerminal" url={asset?.sourceUrl} when={asset?.observedAt}/>}
    <View>{widgets.map(([id,title,dimension],i)=><Pressable key={id} accessibilityRole="radio" accessibilityState={{checked:i===choice}} onPress={()=>choose(i)} style={[styles.between,{minHeight:48,borderBottomColor:c.line,borderBottomWidth:1}]}><View style={styles.row}><Icon color={i===choice?c.action:c.muted} name={i===choice?'radio-button-on':'radio-button-off'}/><T kind="label">{title}</T></View><T kind="caption" color={c.muted}>{dimension}</T></Pressable>)}</View>
    <Action primary icon="add-circle-outline" onPress={()=>void pin()}>{'Add '+label}</Action>
    <T kind="caption" color={c.muted}>Android schedules market updates about every 30 minutes. Tap for current data. Widgets never store wallet balances.</T>
    <Action onPress={()=>open(SKR)}>Research SKR</Action>
  </ScrollView>
}

export function StressLab({balances,markets}:{balances:Balance[];markets:Market[]}){
  const c=useColors(),[shock,setShock]=useState(-20)
  const sol=markets.find(m=>m.id==='solana'),usd=markets.find(m=>m.id==='usd-coin')
  const [now,setNow]=useState(Date.now)
  React.useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),10000);return()=>clearInterval(t)},[])
  const value=(mint:string,m:Market|undefined)=>{
    const amount=balances.filter(b=>b.mint===mint).reduce((sum,b)=>sum+Number(units(b.amountBaseUnits,b.decimals)),0)
    if(!amount)return 0
    return m?.asOf&&now-Date.parse(m.asOf)<120000&&Number(m.priceUsd)>0?amount*Number(m.priceUsd):NaN
  }
  const a=value(SOL,sol),b=value(USDC,usd)
  const diff=shock===0?value(USDC,{...usd!,priceUsd:'0.95'})-b:a*shock/100
  return <Card><T kind="title">Portfolio Stress Lab</T><T kind="caption" color={c.muted}>Scenario · SOL and USDC only. Other assets and fees excluded.</T>
    <View style={{flexDirection:'row',gap:6,flexWrap:'wrap'}}>{[-10,-20,-40,0].map(n=><Pressable accessibilityRole="button" key={n} onPress={()=>setShock(n)} style={{minHeight:44,borderRadius:12,paddingHorizontal:10,justifyContent:'center',backgroundColor:shock===n?c.action:c.surfaceRaised}}><T kind="label" color={shock===n?c.onAction:c.text}>{n?'SOL '+n+'%':'USDC $0.95'}</T></Pressable>)}</View>
    {Number.isFinite(a+b+diff)?<><T kind="heading">{money(String(a+b+diff))}</T><T color={diff<0?c.negative:c.muted}>{money(String(diff))} vs {money(String(a+b))} today</T>
    <T kind="caption">{shock&&a===0?'No SOL exposure in these balances.':!shock&&b===0?'No USDC exposure in these balances.':'Only the selected price changes. This is a scenario, not a forecast.'}</T></>:<T>Refresh to load current prices.</T>}
    <DataSource when={sol?.asOf}/>
  </Card>
}
