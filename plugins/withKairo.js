const fs = require('node:fs/promises')
const path = require('node:path')
const {withAndroidManifest,withDangerousMod,withMainApplication}=require('expo/config-plugins')

const widgets=[
  ['Radar','Market Radar',4,2],['Pulse','Portfolio Pulse',2,2],['Skr','SKR Tracker',2,2],
  ['Brief','EVE Insights',4,2],['Quick','Quick Actions',4,1]
]
module.exports=function withKairo(config){
  withAndroidManifest(config,mod=>{
    const app=mod.modResults.manifest.application[0]
    const list=app.receiver??=[]
    for(const [id,label] of widgets){
      const name='.'+id+'Widget'
      if(!list.some(r=>r.$['android:name']===name))list.push({
        $:{'android:name':name,'android:label':'KAIRO · '+label,'android:exported':'false'},
        'intent-filter':[{action:[{$:{'android:name':'android.appwidget.action.APPWIDGET_UPDATE'}}]}],
        'meta-data':[{$:{'android:name':'android.appwidget.provider','android:resource':'@xml/kairo_'+id.toLowerCase()}}]
      })
    }
    if(!app.activity.some(a=>a.$['android:name']==='.KairoShare'))app.activity.push({
      $:{'android:name':'.KairoShare','android:label':'KAIRO','android:exported':'true','android:excludeFromRecents':'true','android:theme':'@android:style/Theme.NoDisplay'},
      'intent-filter':[{action:[{$:{'android:name':'android.intent.action.SEND'}}],category:[{$:{'android:name':'android.intent.category.DEFAULT'}}],data:[{$:{'android:mimeType':'text/plain'}}]}]
    })
    return mod
  })
  withMainApplication(config,mod=>{
    const marker='PackageList(this).packages.apply {'
    const code=mod.modResults.contents
    if(!code.includes(marker))throw Error('KAIRO native package insertion point missing')
    if(!code.includes('add(KairoPackage())'))mod.modResults.contents=code.replace(marker,marker+'\n          add(KairoPackage())')
    return mod
  })
  return withDangerousMod(config,['android',async mod=>{
    const main=path.join(mod.modRequest.platformProjectRoot,'app/src/main')
    const pkg=mod.android.package
    async function write(file,source){
      const to=path.join(main,file)
      await fs.mkdir(path.dirname(to),{recursive:true})
      await fs.writeFile(to,source)
    }
    await write('java/'+pkg.replaceAll('.','/')+'/KairoNative.kt',(await fs.readFile(path.join(__dirname,'KairoNative.kt'),'utf8')).replace('package kairo.nativeapp','package '+pkg))
    for(const file of ['layout/kairo_widget.xml','drawable/kairo_surface.xml','drawable/kairo_pill.xml']){
      await write('res/'+file,await fs.readFile(path.join(__dirname,file.split('/')[1])))
    }
    for(const [id,,w,h] of widgets){
      await write('res/xml/kairo_'+id.toLowerCase()+'.xml','<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android" android:targetCellWidth="'+w+'" android:targetCellHeight="'+h+'" android:minWidth="'+(w===4?245:110)+'dp" android:minHeight="'+(h===1?44:110)+'dp" android:resizeMode="horizontal|vertical" android:initialLayout="@layout/kairo_widget" android:previewLayout="@layout/kairo_widget" android:updatePeriodMillis="'+(id==='Quick'?0:1800000)+'" android:widgetCategory="home_screen"/>')
    }
    return mod
  }])
}
