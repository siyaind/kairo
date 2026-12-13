package kairo.nativeapp

import android.app.*
import android.appwidget.*
import android.content.*
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.json.JSONObject
import java.net.URL
import java.text.SimpleDateFormat
import java.util.*
import kotlin.concurrent.thread

private const val SOL = "So11111111111111111111111111111111111111112"
private const val SKR = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3"
private const val API = "https://kairo-seeker-api.vercel.app/v1/"
private val providers = mapOf("Radar" to RadarWidget::class.java, "Pulse" to PulseWidget::class.java,
    "Brief" to BriefWidget::class.java, "Quick" to QuickWidget::class.java, "Skr" to SkrWidget::class.java)

private fun open(context: Context, page: String, mint: String = ""): Intent {
    val uri = Uri.parse("kairo:///?jump=" + page + "&mint=" + Uri.encode(mint))
    return Intent(context, MainActivity::class.java).setAction(Intent.ACTION_VIEW).setData(uri)
        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
}

class KairoShare : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(4096).orEmpty()
        val mints = Regex("(?<![a-zA-Z0-9])[1-9A-HJ-NP-Za-km-z]{32,44}(?![a-zA-Z0-9])")
            .findAll(text).map { it.value }.distinct().toList()
        // Never forward a URL, transaction, or the original shared message.
        startActivity(open(this, "share", mints.singleOrNull().orEmpty()))
        finish()
    }
}

private fun render(context: Context, kind: String, manager: AppWidgetManager, ids: IntArray) {
    val prefs = context.getSharedPreferences("kairo_widgets",Context.MODE_PRIVATE)
    val v = RemoteViews(context.packageName,R.layout.kairo_widget)
    fun tap(id: Int, page: String, mint: String = "") {
        v.setOnClickPendingIntent(id,PendingIntent.getActivity(context,0,open(context,page,mint),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }
    val quick = kind=="Quick"
    for(id in intArrayOf(R.id.k_header,R.id.k_value,R.id.k_detail,R.id.k_time))
        v.setViewVisibility(id,if(quick) View.GONE else View.VISIBLE)
    v.setViewVisibility(R.id.k_actions,if(quick) View.VISIBLE else View.GONE)
    tap(R.id.k_scan,"scan")
    tap(R.id.k_radar,"radar",SOL)
    tap(R.id.k_trade,"trade")
    val isSkr=kind=="Skr"
    val mint=if(isSkr) SKR else SOL
    val market=runCatching { JSONObject(prefs.getString(mint,"{}")!!) }.getOrDefault(JSONObject())
    val age=System.currentTimeMillis()-market.optLong("time",0)
    val label=when(kind){"Pulse"->"Portfolio";"Skr"->"SKR";"Brief"->"EVE  /  Brief";else->"Market Radar"}
    v.setTextViewText(R.id.k_label,label)
    var title=market.optString("price","Open KAIRO")
    var detail=market.optString("detail","Tap for market data")
    var stamp=if(market.has("time")) SimpleDateFormat("MMM d HH:mm",Locale.US).format(Date(market.getLong("time"))) else ""
    if(age>3600000 && stamp.isNotEmpty()) {stamp="Old · "+stamp; title="Refresh prices"}
    if(kind=="Radar" && market.has("brief")) {
        detail=market.optString("pair")+"  ·  "+market.optString("brief")
    }
    if(kind=="Brief") {
        title=market.optString("pair","SOL market")
        detail=market.optString("brief","Tap for pool activity")
    }
    if(kind=="Pulse") {
        title="••••••"
        detail="Tap to view holdings"
        stamp="Private"
    }
    if(kind!="Pulse")stamp="Powered by GeckoTerminal · "+stamp

    v.setTextViewText(R.id.k_value,title)
    v.setTextViewText(R.id.k_detail,detail)
    v.setTextViewText(R.id.k_time,stamp)
    v.setViewVisibility(R.id.k_cta,if(kind=="Radar"||kind=="Brief") View.VISIBLE else View.GONE)
    tap(R.id.k_root,if(kind=="Pulse")"portfolio" else "radar",mint)
    manager.updateAppWidget(ids,v)
}

private fun updateMarket(context: Context,mint: String) {
    val prefs=context.getSharedPreferences("kairo_widgets",Context.MODE_PRIVATE)
    val old=JSONObject(prefs.getString(mint,"{}")!!)
    if(System.currentTimeMillis()-old.optLong("time") in 0..60000L)return
    val conn=URL(API+"radar/"+mint).openConnection()
    conn.connectTimeout=2300
    conn.readTimeout=4000
    val data=conn.getInputStream().bufferedReader().use { JSONObject(it.readText()).getJSONObject("data") }
    require(data.getString("mint")==mint)
    val price=data.getDouble("price")
    require(price.isFinite() && price>0)
    val pool=data.getJSONArray("pools").optJSONObject(0)
    val row=JSONObject()
    val symbol=if(mint==SKR)"SKR" else "SOL"
    row.put("price",symbol+"  $"+String.format(Locale.US,if(price<1)"%.5f" else "%.2f",price))
    row.put("time",java.time.Instant.parse(data.getString("observedAt")).toEpochMilli())
    if(pool!=null){
        row.put("pair",pool.getString("name"))
        val change=pool.optDouble("change")
        val text=if(change.isFinite())String.format(Locale.US,"%+.2f%% · 24h",change) else pool.getString("dex")
        row.put("detail",text)
        val reserve=String.format(Locale.US,"$%,.0f",pool.getDouble("reserve"))
        row.put("brief",text+"  ·  "+reserve+" in pool")
    }
    prefs.edit().putString(mint,row.toString()).apply()
}

abstract class MarketWidget(private val kind: String): AppWidgetProvider() {
    override fun onUpdate(context: Context,manager: AppWidgetManager,ids: IntArray) {
        render(context,kind,manager,ids)
        if(kind=="Quick"||kind=="Pulse")return
        val result=goAsync()
        thread {
            try{
                runCatching { updateMarket(context,if(kind=="Skr") SKR else SOL) }
                render(context,kind,manager,ids)
            }finally{ result.finish() }
        }
    }
}
class RadarWidget: MarketWidget("Radar")
class PulseWidget: MarketWidget("Pulse")
class BriefWidget: MarketWidget("Brief")
class QuickWidget: MarketWidget("Quick")
class SkrWidget: MarketWidget("Skr")

class KairoBridge(private val context: ReactApplicationContext): ReactContextBaseJavaModule(context) {
    override fun getName()="KairoWidgets"
    @ReactMethod fun alertPrice(symbol:String,price:String) {
        if(android.os.Build.VERSION.SDK_INT<26)return
        if(android.os.Build.VERSION.SDK_INT>=33 && context.checkSelfPermission("android.permission.POST_NOTIFICATIONS")!=android.content.pm.PackageManager.PERMISSION_GRANTED)return
        val manager=context.getSystemService(NotificationManager::class.java)
        val channel="price-alerts"
        manager.createNotificationChannel(NotificationChannel(channel,"Price alerts",NotificationManager.IMPORTANCE_DEFAULT))
        val dest=when(symbol){"SOL"->open(context,"radar",SOL);"SKR"->open(context,"radar",SKR);else->open(context,"alerts")}
        val tap=PendingIntent.getActivity(context,0,dest,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val alert=Notification.Builder(context,channel).setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle("KAIRO · "+symbol+" crossed your target").setContentText(price+" · Data provided by CoinGecko")
            .setContentIntent(tap).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build()
        manager.notify(symbol.hashCode(),alert)
    }
    @ReactMethod fun pin(name:String,promise:Promise) {
        try {
            val manager=AppWidgetManager.getInstance(context)
            val widget=providers[name] ?: return promise.resolve(false)
            promise.resolve(manager.isRequestPinAppWidgetSupported &&
                manager.requestPinAppWidget(ComponentName(context,widget),null,null))
        }catch(e:Exception){ promise.resolve(false) }
    }
}
class KairoPackage: ReactPackage {
    override fun createNativeModules(context:ReactApplicationContext):List<NativeModule> = listOf(KairoBridge(context))
    override fun createViewManagers(context:ReactApplicationContext):List<ViewManager<in Nothing,in Nothing>> = emptyList()
}
