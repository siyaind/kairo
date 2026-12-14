import {parseMint} from './intelligence'
import React, {useRef,useEffect,useState} from 'react'
import { FlatList, Image, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native'
import { useQuery } from '@tanstack/react-query'
import Svg, { Line, Polyline } from 'react-native-svg'
import { api, errorText, money, percent, SOL, USDC, type Token,type Tokens,type Candle, type Feed, type Market } from './api'
import { Action, Card, DataSource, Icon, IconButton, Status, T, styles, useColors } from './design'

export function useMarkets(page=1) {
  return useQuery({queryKey:['public-markets',page],queryFn:({signal})=>api<Feed<Market>>('/markets?page='+page,{signal}),staleTime:30000,refetchInterval:60000,retry:false})
}
function sourceName(feed:Feed<unknown>){return typeof feed.attribution==='string'?feed.attribution:'Data by CoinGecko'}
export function MarketRow({market,onPress}:{market:Market;onPress:()=>void}) {
  const c=useColors()
  const change=market.change24hPct
  return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[styles.between,{paddingVertical:13,borderBottomWidth:1,borderBottomColor:c.line,opacity:pressed?0.7:1}]}>
    <View style={[styles.row,{flex:1,gap:12}]}>
      <View style={{width:38,height:38,borderRadius:19,backgroundColor:c.surfaceRaised,alignItems:'center',justifyContent:'center'}}><T kind="label" color={c.action}>{market.symbol.slice(0,2)}</T></View>
      <View style={{flex:1}}><T kind="label" numberOfLines={2}>{market.name}</T><T kind="caption" color={c.muted}>{market.symbol.toUpperCase()}</T></View>
    </View>
    <View style={{alignItems:'flex-end'}}><T kind="label">{money(market.priceUsd)}</T><T kind="caption" color={change===null?c.muted:Number(change)<0?c.negative:c.positive}>{percent(change)}</T></View>
  </Pressable>
}
export function useTokens(q:string,page:number,enabled=true){
 return useQuery({queryKey:['pools',q,page],enabled,queryFn:({signal})=>api<Tokens>('/discover?page='+page+'&q='+encodeURIComponent(q),{signal}),retry:false,staleTime:30000,refetchInterval:60000})
}
export function useWatch(ids:string[]){
 const key=ids.join(',')
 return useQuery({queryKey:['watch',key],enabled:!!key,queryFn:async({signal})=>{
  const feeds:Feed<Market>[]=[]
  for(let i=0;i<ids.length;i+=40)feeds.push(await api<Feed<Market>>('/watch?ids='+encodeURIComponent(ids.slice(i,i+40).join(',')),{signal}))
  return {...feeds[0],items:feeds.flatMap(f=>f.items)}
 },retry:false,refetchInterval:60000,staleTime:30000})
}
export function TokenRow({token:t,open}:{token:Token;open:(mint:string)=>void}){
 const c=useColors()
 return <Pressable accessibilityRole="button" onPress={()=>open(t.mint)} style={[styles.between,{paddingVertical:13,borderBottomColor:c.line,borderBottomWidth:1}]}>
  <View style={[styles.row,{flex:1}]}><View style={{width:38,height:38,borderRadius:19,backgroundColor:c.surfaceRaised,alignItems:'center',justifyContent:'center'}}>{t.image?<Image source={{uri:t.image}} style={{width:38,height:38,borderRadius:19}}/>:<T kind="label" color={c.action}>{t.symbol.slice(0,2)}</T>}</View>
   <View style={{flex:1}}><T kind="label" numberOfLines={1}>{t.symbol}  ·  {t.name}</T><T kind="caption" color={c.muted}>{t.mint.slice(0,5)}…{t.mint.slice(-5)}</T></View></View>
  <View style={{alignItems:'flex-end'}}><T kind="label">{money(t.price)}</T><T kind="caption" color={t.change===null?c.muted:Number(t.change)<0?c.negative:c.positive}>{percent(t.change)}</T></View>
 </Pressable>
}
export function Markets({onOpen,watch,research}:{onOpen:(m:Market)=>void;watch:string[];research:(mint:string)=>void}){
 const [page,setPage]=useState(1),[search,setSearch]=useState(''),[section,sectionTo]=useState(0),[q,setQ]=useState('')
 const c=useColors(),mint=parseMint(search.trim())
 const list=useRef<FlatList<Market|Token>>(null)
 useEffect(()=>{const timer=setTimeout(()=>setQ(search.trim()),440);return()=>clearTimeout(timer)},[search])
 const waiting=q!==search.trim(),short=q.length===1
 const pools=useTokens(q,page,section===0&&!mint&&!waiting&&!short)
 const coins=useQuery({queryKey:['catalog',q,page],enabled:section===1&&!mint&&!waiting&&!short,queryFn:({signal})=>api<Feed<Market>>(q?'/search?q='+encodeURIComponent(q)+'&page='+page:'/markets?page='+page,{signal}),staleTime:30000,refetchInterval:60000,retry:false})
 const starred=useWatch(watch)
 const result=section===0?pools:section===1?coins:starred
 const rows:(Token|Market)[]=waiting||mint||short?[]:section===0?pools.data?.items??[]:section===1?coins.data?.items??[]:(starred.data?.items??[]).filter(m=>(m.symbol+' '+m.name).toLowerCase().includes(q.toLowerCase()))
 function changePage(n:number){setPage(n);list.current?.scrollToOffset({offset:0,animated:false})}
 const empty=mint?<Action primary onPress={()=>research(mint)}>Research this Solana mint</Action>:short?<Status message="Type at least two characters."/>:section===2&&!watch.length?<Status message="Star a coin in Global to follow it."/>:waiting||result.isPending?<Status message="Searching CoinGecko…"/>:result.error?<Status message={errorText(result.error)} retry={()=>void result.refetch()}/>:<Status message="No matches. Try another name or paste a Solana mint."/>
 return <FlatList ref={list} data={rows} keyExtractor={m=>'mint' in m?m.mint:m.id} renderItem={({item})=>'mint' in item?<TokenRow token={item} open={research}/>:<MarketRow market={item} onPress={()=>onOpen(item)}/>} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:18,paddingBottom:42}}
  refreshControl={<RefreshControl refreshing={result.isRefetching} onRefresh={()=>{if(!mint&&!short&&!waiting&&(section!==2||watch.length))void result.refetch()}} tintColor={c.action}/>}
  ListHeaderComponent={<View style={{gap:14,marginBottom:12}}>
   <T kind="heading">Markets</T>
   <View style={[styles.row,{borderRadius:14,paddingHorizontal:12,backgroundColor:c.surfaceRaised}]}><Icon name="search-outline" color={c.muted}/>
   <TextInput value={search} onChangeText={v=>{setSearch(v);setPage(1)}} onSubmitEditing={()=>mint&&research(mint)} placeholder="Name, symbol or Solana mint" placeholderTextColor={c.muted} accessibilityLabel="Search tokens" style={{flex:1,minHeight:50,color:c.text,fontSize:15}} autoCapitalize="none" maxLength={96} autoCorrect={false}/>{!!search&&<IconButton label="Clear" name="close-outline" onPress={()=>{setSearch('');setPage(1)}}/>}</View>
   <View style={styles.row}>{['Solana','Global','Watchlist'].map((name,i)=><Pressable key={name} onPress={()=>{sectionTo(i);setPage(1)}} style={{flex:1,alignItems:'center',justifyContent:'center',minHeight:44,borderRadius:13,backgroundColor:section===i?c.action:c.surfaceRaised}}><T kind="label" color={section===i?c.onAction:c.text}>{name}</T></Pressable>)}</View>
   <T kind="caption" color={c.muted}>{section===0?(q?'Solana pool matches':'Trending Solana pools')+' · GeckoTerminal':'Market price · CoinGecko'}   /   24h</T>
  </View>}
  ListEmptyComponent={empty}
  ListFooterComponent={<View>{result.data&&rows.length>0&&<DataSource name={section===0?'Powered by GeckoTerminal':'Data provided by CoinGecko'} url={result.data.sourceUrl} when={result.data.observedAt} stale={!!result.error}/>}
  {!mint&&!waiting&&section!==2&&(page>1||!!result.data?.nextPage)&&<View style={styles.between}><Action disabled={page===1} onPress={()=>changePage(page-1)}>Previous</Action><T>Page {page}</T><Action disabled={!result.data?.nextPage} onPress={()=>changePage(page+1)}>Next</Action></View>}</View>}/>
}
function Chart({items}:{items:Candle[]}) {
  const c=useColors()
  const values=items.filter(c=>c.close!=null&&Number.isFinite(+c.close)&&Number.isFinite(Date.parse(c.time))).map(c=>({price:+c.close,time:Date.parse(c.time)})).sort((a,b)=>a.time-b.time)
  if(values.length<2||values[values.length-1].time===values[0].time) return <Status message="This period needs at least two observed prices."/>
  const low=Math.min(...values.map(v=>v.price)),high=Math.max(...values.map(v=>v.price))
  const start=values[0].time,end=values[values.length-1].time
  const points=values.map(v=>((v.time-start)/(end-start)*308+4).toFixed(2)+','+(high===low?65:120-(v.price-low)/(high-low)*108).toFixed(2)).join(' ')
  return <View accessible accessibilityLabel={'Closing price chart. Range '+money(String(low))+' to '+money(String(high))+'. '+values.length+' observations.'}><Svg width="100%" height={144} viewBox="0 0 316 140" preserveAspectRatio="none">
    {[16,65,118].map(y=><Line key={y} x1={0} x2={316} y1={y} y2={y} stroke={c.line} strokeWidth={0.8}/>)}<Polyline points={points} fill="none" stroke={c.action} strokeWidth={2.5} strokeLinejoin="round"/>
    </Svg><View style={styles.between}><T kind="caption" color={c.muted}>{new Date(start).toLocaleDateString()}</T><T kind="caption" color={c.muted}>{new Date(end).toLocaleDateString()}</T></View></View>
}
export function AssetDetail({market,watched,onWatch,onBack,research,onEve}:{market:Market;watched:boolean;onWatch:()=>void;onBack:()=>void;research:(mint:string)=>void;onEve:()=>void}) {
  const [days,setDays]=useState(7),c=useColors()
  const series=useQuery({queryKey:['candles',market.id,days],queryFn:({signal})=>api<Feed<Candle>>('/markets/'+encodeURIComponent(market.id)+'/candles?days='+days,{signal}),staleTime:60000,retry:false})
  return <ScrollView contentContainerStyle={{paddingHorizontal:20,paddingBottom:32,gap:18}}>
    <View style={styles.between}><IconButton label="Back to markets" name="arrow-back-outline" onPress={onBack}/><IconButton label={watched?'Remove from watchlist':'Add to watchlist'} name={watched?'star':'star-outline'} active={watched} onPress={onWatch}/></View>
    <View><T kind="caption" color={c.action}>{market.symbol.toUpperCase()}</T><T kind="heading">{market.name}</T><T kind="hero">{money(market.priceUsd)}</T><T color={market.change24hPct==null?c.muted:Number(market.change24hPct)>=0?c.positive:c.negative}>{percent(market.change24hPct)} over 24h</T></View>
    <Card><View style={styles.between}><T kind="title">Price history</T><T kind="caption" color={c.muted}>USD</T></View>
      <View style={styles.row}>{[1,7,30,90].map(d=><Pressable key={d} accessibilityRole="button" accessibilityState={{selected:days===d}} onPress={()=>setDays(d)} style={{minHeight:48,flex:1,alignItems:'center',justifyContent:'center',backgroundColor:days===d?c.surfaceRaised:'transparent',borderRadius:12}}><T kind="label" color={days===d?c.action:c.muted}>{d}D</T></Pressable>)}</View>
      {series.isPending?<T color={c.muted}>Loading chart…</T>:series.data?<Chart items={series.data.items}/>:<Status message={errorText(series.error)} retry={()=>void series.refetch()}/>}
      {series.data&&<DataSource url={series.data.sourceUrl} when={series.data.observedAt} name={sourceName(series.data)} stale={series.data.freshness==='stale'}/>}</Card>
    <Card>{[['Market cap',market.marketCapUsd],['24h volume',market.volume24hUsd]].map(([key,value])=><View key={key} style={styles.between}><T color={c.muted}>{key}</T><T kind="label">{money(value,true)}</T></View>)}<DataSource when={market.asOf}/></Card>
    {['solana','usd-coin'].includes(market.id)&&<Action primary onPress={()=>research(market.id==='solana'?SOL:USDC)}>Open Solana pools</Action>}<Action icon="sparkles-outline" onPress={onEve}>Ask EVE about this asset</Action>
  </ScrollView>
}
