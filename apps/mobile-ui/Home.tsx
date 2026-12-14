import React from 'react'
import {Pressable,RefreshControl,ScrollView,View} from 'react-native'
import {type Feed,type Market,money,percent} from './api'
import {Card,DataSource,Icon,T,styles,useColors} from './design'
import {MarketRow,TokenRow,useTokens} from './markets'
import {useRadar} from './Radar'
import {SKR} from './intelligence'

export function Home({address,onWallet,refreshed,refresh,scan,hub,browse,research,watch,onOpen}:{
 address?:string;onWallet:()=>void;refreshed:boolean;refresh:()=>void;scan:()=>void;hub:()=>void;browse:()=>void;
 research:(mint:string)=>void;watch?:Feed<Market>;onOpen:(market:Market)=>void}){
 const c=useColors(),query=useRadar(SKR),tokens=useTokens('',1)
 const asset=query.data,pool=asset?.pools[0]
 return <ScrollView contentContainerStyle={{padding:18,gap:16,paddingBottom:40}} refreshControl={<RefreshControl refreshing={refreshed} tintColor={c.action} onRefresh={()=>{refresh();void query.refetch();void tokens.refetch()}}/>}>
   <View style={styles.between}><T kind="heading">Market pulse</T><Pressable onPress={onWallet} style={[styles.row,{minHeight:44}]}><Icon name="wallet-outline" color={c.action} size={18}/><T kind="label" color={c.action}>{address?address.slice(0,4)+'…'+address.slice(-4):'Connect'}</T></Pressable></View>
   <Pressable accessibilityRole="button" onPress={()=>research(SKR)}>
    <Card style={{backgroundColor:'#211B3D',borderColor:'#5B5089',borderRadius:24,padding:20,gap:15}}>
     <View style={styles.between}><T kind="label" color="#D0BBFF">SKR   /   SEEKER</T><T kind="label" color={pool?.change&&+pool.change>=0?'#7EF3CB':'#FFC4CC'}>{percent(pool?.change)} · 24h</T></View>
     <T kind="hero" color="#FFFFFF">{money(asset?.price)}</T>
     <View style={styles.between}>{[['Pool reserves',money(pool?.reserve,true)],['24h volume',money(pool?.volume,true)]].map(([label,v])=><View key={label}><T kind="caption" color="#C4BDD9">{label}</T><T kind="amount" color="white">{v}</T></View>)}</View>
     <View style={[styles.between,{borderTopWidth:1,borderTopColor:'#514770',paddingTop:14}]}><T kind="label" color="#DDD0FF">{asset?'Compare exit sizes':'Open SKR research'}</T><Icon name="arrow-forward" color="#DDCAFF"/></View>
    </Card>
   </Pressable>
   <View style={[styles.between,{marginVertical:-8}]}><DataSource name="Powered by GeckoTerminal" when={asset?.observedAt} url={asset?.sourceUrl} stale={!!query.error}/></View>
   <View style={styles.row}>{([['Find token','search-outline',browse],['Scan QR','scan-outline',scan],['Widgets','grid-outline',hub]] as const).map(([title,icon,tap])=><Pressable key={title} accessibilityRole="button" onPress={tap} style={{flex:1,alignItems:'center',paddingVertical:12,borderRadius:16,backgroundColor:c.surfaceRaised,gap:6}}><Icon name={icon} color={c.action}/><T kind="caption">{title}</T></Pressable>)}</View>
   <View><Pressable onPress={browse} style={[styles.between,{minHeight:44}]}><T kind="title">Trending on Solana</T><T kind="label" color={c.action}>See all →</T></Pressable>
    {tokens.data?.items.slice(0,5).map(t=><TokenRow key={t.mint} token={t} open={research}/>)}
    {tokens.data?<DataSource name="Powered by GeckoTerminal" url={tokens.data.sourceUrl} when={tokens.data.observedAt} stale={!!tokens.error}/>:<T color={c.muted}>{tokens.error?'Pools unavailable. Pull down to retry.':'Loading pools…'}</T>}
   </View>
   <View><T kind="title">Watchlist</T>{watch?.items.map(m=><MarketRow key={m.id} market={m} onPress={()=>onOpen(m)}/>)}{watch?<DataSource name={watch.attribution} url={watch.sourceUrl} when={watch.observedAt}/>:<T color={c.muted}>Star coins in Global markets to track them here.</T>}</View>
 </ScrollView>
}
