package com.mobilefixer

import android.annotation.SuppressLint
import android.graphics.Color
import android.net.Uri
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentDialog
import androidx.activity.addCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import com.facebook.react.bridge.*

// A web page over the app that the app can close by itself (DigiLocker: its last page has no way back to us).
// The app stays in front, so src/components/verify.tsx keeps checking the result and calls close() when it is in.
class WebPageModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private var dialog: ComponentDialog? = null

  override fun getName() = "WebPage"

  @ReactMethod
  fun open(url: String, promise: Promise) {
    UiThreadUtil.runOnUiThread { show(url, promise) } // braces, not "=": a @ReactMethod must return nothing
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun show(url: String, promise: Promise) {
    val activity = ctx.currentActivity
    if (activity == null || !url.startsWith("https://")) return promise.reject("OPEN_FAILED", "Could not open the page")
    try {
      dialog?.dismiss()
      val d = ComponentDialog(activity, android.R.style.Theme_DeviceDefault_Light_NoActionBar)
      val dp = activity.resources.displayMetrics.density
      val pad = (14 * dp).toInt()
      val host = TextView(activity).apply { setTextColor(Color.GRAY); setSingleLine() }
      val close = TextView(activity).apply {
        text = "✕  Close"
        textSize = 16f
        setTextColor(Color.BLACK)
        setPadding(pad, pad, pad, pad)
        setOnClickListener { d.dismiss() }
      }
      val web = WebView(activity)
      web.settings.javaScriptEnabled = true
      web.settings.domStorageEnabled = true
      web.settings.allowFileAccess = false
      web.webViewClient = object : WebViewClient() {
        // Web pages only: links to other apps are ignored.
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = request.url.scheme !in listOf("https", "http")
        override fun doUpdateVisitedHistory(view: WebView, u: String?, isReload: Boolean) { host.text = Uri.parse(u ?: "").host }
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean { d.dismiss(); return true }
      }
      val bar = LinearLayout(activity).apply { gravity = android.view.Gravity.CENTER_VERTICAL; addView(close); addView(host) }
      val root = LinearLayout(activity).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(Color.WHITE)
        addView(bar, LinearLayout.LayoutParams(MATCH_PARENT, WRAP_CONTENT))
        addView(web, LinearLayout.LayoutParams(MATCH_PARENT, 0, 1f))
      }
      d.setContentView(root)
      d.window?.let { w ->
        w.setLayout(MATCH_PARENT, MATCH_PARENT)
        @Suppress("DEPRECATION")
        w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        WindowCompat.setDecorFitsSystemWindows(w, false)
        WindowCompat.getInsetsController(w, root).isAppearanceLightStatusBars = true
      }
      ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
        val i = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
        v.setPadding(i.left, i.top, i.right, i.bottom)
        WindowInsetsCompat.CONSUMED
      }
      // Back on Digitap's own pages (the start and the last "Documents verified" page) returns to the app; inside DigiLocker it goes one page back.
      d.onBackPressedDispatcher.addCallback(d) {
        val ours = Uri.parse(web.url ?: "").host.orEmpty().endsWith("digitap.work")
        if (web.canGoBack() && !ours) web.goBack() else d.dismiss()
      }
      d.setOnDismissListener {
        web.destroy()
        forget {}
        if (dialog === d) dialog = null
      }
      dialog = d
      d.show()
      forget { if (dialog === d) web.loadUrl(url) }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("OPEN_FAILED", e.message ?: "Could not open the page", e)
    }
  }

  @ReactMethod
  fun close() {
    UiThreadUtil.runOnUiThread { dialog?.dismiss() }
  }

  override fun invalidate() {
    close()
    super.invalidate()
  }

  // One customer's DigiLocker login must never be there for the next one. (The app itself logs in with a token, not cookies.)
  private fun forget(then: () -> Unit) {
    WebStorage.getInstance().deleteAllData()
    CookieManager.getInstance().removeAllCookies { then() }
  }
}
