import React,{useEffect,useState} from 'react'
import {Alert,NativeModules,PermissionsAndroid,Platform,ScrollView,TextInput,View} from 'react-native'
import {createMMKV} from 'react-native-mmkv'
import {useWatch} from './markets'
import {money,type Feed,type Market} from './api'
import {Action,Card,DataSource,T,styles,useColors} from './design'

const store=createMMKV({id:'kairo.alerts'})
type Rule={id:string;symbol:string;threshold:number;above:boolean;last:string;hit?:string;price?:string}
function read():Rule[]{return JSON.parse(store.getString('rules')??'[]')}
function save(rules:Rule[]){store.set('rules',JSON.stringify(rules))}
function fresh(row?:Market):row is Market&{priceUsd:string;asOf:string}{
  return !!row?.asOf&&Date.now()-Date.parse(row.asOf)<120000&&Number(row.priceUsd)>0
}
export function usePriceAlerts(feed?:Feed<Market>,extra?:Feed<Market>){
  const [rules,setRules]=useState(read)
  const remaining=useWatch(rules.filter(r=>!r.hit&&!feed?.items.some(m=>m.id===r.id)&&!extra?.items.some(m=>m.id===r.id)).map(r=>r.id))
  useEffect(()=>{
    const next=read().map(rule=>{
      const row=feed?.items.find(r=>r.id===rule.id)??extra?.items.find(r=>r.id===rule.id)??remaining.data?.items.find(r=>r.id===rule.id)
      if(!fresh(row)||rule.hit||Date.parse(row.asOf)<=Date.parse(rule.last))return rule
      const crossed=rule.above?Number(row.priceUsd)>=rule.threshold:Number(row.priceUsd)<=rule.threshold
      if(!crossed)return rule
      NativeModules.KairoWidgets?.alertPrice(rule.symbol,money(row.priceUsd))
      return {...rule,hit:row.asOf,price:row.priceUsd}
    })
    save(next);setRules(next)
  },[feed,extra,remaining.data])
  return {rules,update:(next:Rule[])=>{save(next);setRules(next)}}
}
export function DeviceAlerts({feed,back,alerts,initial}:{feed?:Feed<Market>;back:()=>void;alerts:ReturnType<typeof usePriceAlerts>;initial?:string}){
  const c=useColors()
  const [id,select]=useState(initial??'solana'),[text,type]=useState('')
  const row=feed?.items.find(m=>m.id===id)
  const threshold=Number(text)
  async function add(){
    if(!fresh(row)||!Number.isFinite(threshold)||threshold<=0||threshold===Number(row.priceUsd))return
    alerts.update([...read().filter(r=>r.id!==id),{id,symbol:row.symbol,threshold,above:threshold>Number(row.priceUsd),last:row.asOf}])
    type('')
    if(Platform.OS==='android'&&Platform.Version>=33){
      const status=await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
      if(status!=='granted')Alert.alert('In-app alerts only','You can still check crossings on this screen.')
    }
  }
  return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:18,gap:16}}>
    <View style={styles.between}><T kind="heading">Price alerts</T><Action onPress={back}>Close</Action></View>
    <T color={c.muted}>One alert per asset on this phone. Prices are checked while KAIRO is open. Crossings between checks can be missed.</T>
    <Card><View style={[styles.row,{flexWrap:'wrap'}]}>{(feed?.items??[]).filter(m=>['solana','usd-coin','bitcoin','ethereum',initial].includes(m.id)||alerts.rules.some(r=>r.id===m.id)).map(m=><Action key={m.id} primary={m.id===id} onPress={()=>select(m.id)}>{m.symbol}</Action>)}</View>
      <T kind="title">{row?.symbol}   {money(row?.priceUsd)}</T>
      <TextInput accessibilityLabel="Price threshold in USD" placeholder="Target in USD" placeholderTextColor={c.muted} inputMode="decimal" value={text} onChangeText={type} style={{color:c.text,minHeight:48,fontSize:20,borderBottomWidth:1,borderColor:c.line}}/>
      <Action primary disabled={!fresh(row)||!(threshold>0)||!Number.isFinite(threshold)||threshold===Number(row?.priceUsd)} onPress={()=>void add()}>{threshold>0?(threshold>Number(row?.priceUsd)?'Alert at or above ':'Alert at or below ')+money(text):'Set alert'}</Action>
      <DataSource when={row?.asOf} stale={!fresh(row)}/>
    </Card>
    {alerts.rules.map(r=><Card key={r.id}><T kind="label">{r.symbol} · {r.above?'Above':'Below'} {money(String(r.threshold))}</T>
      <T>{r.hit?'Observed '+money(r.price)+' · '+new Date(r.hit).toLocaleString():'Watching while open'}</T>
      <Action onPress={()=>alerts.update(read().filter(item=>item.id!==r.id))}>Remove</Action></Card>)}
  </ScrollView>
}
