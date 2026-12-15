package com.mobilefixer

import android.app.Activity
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Rect
import android.graphics.pdf.PdfDocument
import android.os.Build
import android.os.Environment
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.content.FileProvider
import com.facebook.react.bridge.*
import java.io.File
import java.io.FileOutputStream

// Printing and "Download" for bills, slips and stickers, all from HTML:
// - printHtml / printSized: Android's print dialog (real printers or "Save as PDF").
// - shareHtml: draws the page to a JPG (or an A4 PDF), saves it in Pictures/Mobile Fixer and opens the share sheet.
class PrinterModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  private var page: WebView? = null // kept until the print job has read it

  override fun getName() = "Printer"

  @ReactMethod
  fun printHtml(html: String, jobName: String, promise: Promise) = print(html, jobName, PrintAttributes.MediaSize.ISO_A4, promise)

  // Paper in thousandths of an inch: 2x1 inch sticker = 2000 x 1000, 58 mm roll = 2283 x 11000.
  @ReactMethod
  fun printSized(html: String, jobName: String, widthMils: Int, heightMils: Int, promise: Promise) =
    print(html, jobName, PrintAttributes.MediaSize("mf_${widthMils}x$heightMils", "${widthMils}x$heightMils", widthMils, heightMils), promise)

  private fun print(html: String, jobName: String, size: PrintAttributes.MediaSize, promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    activity.runOnUiThread {
      try {
        val view = WebView(activity)
        view.webViewClient = object : WebViewClient() {
          override fun onPageFinished(v: WebView, url: String?) {
            val pm = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
            pm.print(jobName, v.createPrintDocumentAdapter(jobName), PrintAttributes.Builder().setMediaSize(size).build())
            promise.resolve(null)
          }
        }
        page = view
        view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
      } catch (e: Exception) {
        promise.reject("PRINT_FAILED", "Could not open printing", e)
      }
    }
  }

  // widthPx = image width (1 CSS px = 1 image px). pdf = true cuts the image into A4 pages.
  @ReactMethod
  fun shareHtml(html: String, widthPx: Int, fileName: String, pdf: Boolean, promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    activity.runOnUiThread {
      try {
        val root = activity.window.decorView as ViewGroup
        val view = WebView(activity)
        view.setLayerType(View.LAYER_TYPE_SOFTWARE, null) // so it can be drawn into a Bitmap
        view.setInitialScale(100)
        view.setBackgroundColor(Color.WHITE)
        view.isVerticalScrollBarEnabled = false
        // Needed for the scrollHeight read below: with JS off it came back "null" and every file was cut at 400 px.
        view.settings.javaScriptEnabled = true
        // Attached but off screen: detached WebViews often draw blank.
        root.addView(view, FrameLayout.LayoutParams(widthPx, 10).apply { leftMargin = -widthPx * 3 })
        view.webViewClient = object : WebViewClient() {
          override fun onPageFinished(v: WebView, url: String?) {
            v.evaluateJavascript("document.documentElement.scrollHeight") { h ->
              // A JPG is one bitmap, so it stays capped; a PDF is drawn a page at a time (long stock lists = many pages).
              val height = (h.toDoubleOrNull() ?: 400.0).toInt().coerceIn(10, if (pdf) 300000 else 20000)
              v.layoutParams = (v.layoutParams as FrameLayout.LayoutParams).apply { this.height = height }
              v.postDelayed({
                try {
                  v.measure(View.MeasureSpec.makeMeasureSpec(widthPx, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY))
                  v.layout(0, 0, widthPx, height)
                  val file = if (pdf) writePdf(v, widthPx, height, fileName) else {
                    val bmp = Bitmap.createBitmap(widthPx, height, Bitmap.Config.ARGB_8888)
                    Canvas(bmp).apply { drawColor(Color.WHITE); v.draw(this) }
                    writeJpg(bmp, fileName)
                  }
                  root.removeView(v)
                  saveCopy(activity, file, pdf)
                  share(activity, file, if (pdf) "application/pdf" else "image/jpeg")
                  promise.resolve(file.name)
                } catch (e: Exception) {
                  root.removeView(v)
                  promise.reject("SHARE_FAILED", "Could not make the file", e)
                }
              }, 400)
            }
          }
        }
        view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null)
      } catch (e: Exception) {
        promise.reject("SHARE_FAILED", "Could not make the file", e)
      }
    }
  }

  // Long lists (stock, sold phones) as an A4 PDF drawn directly, no WebView: no height limit and fast for thousands
  // of rows. widths = column fractions (sum 1). Column headings repeat on every page; long cells are cut with "…".
  @ReactMethod
  fun shareTablePdf(title: String, subtitle: String, headers: ReadableArray, widths: ReadableArray, rows: ReadableArray, fileName: String, promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    Thread {
      try {
        val doc = PdfDocument()
        val margin = 28f
        val usable = 595f - 2 * margin
        val cols = (0 until headers.size()).map { headers.getString(it) ?: "" }
        val xs = (0 until widths.size()).runningFold(margin) { x, i -> x + widths.getDouble(i).toFloat() * usable }
        val text = android.graphics.Paint().apply { textSize = 8.5f; isAntiAlias = true; color = Color.BLACK }
        val bold = android.graphics.Paint(text).apply { isFakeBoldText = true }
        val line = android.graphics.Paint().apply { color = Color.rgb(204, 204, 204); strokeWidth = 0.5f }
        val head = android.graphics.Paint().apply { color = Color.rgb(234, 242, 255) }
        val rowH = 15f
        fun fit(s: String, w: Float, p: android.graphics.Paint): String {
          if (p.measureText(s) <= w) return s
          var t = s
          while (t.isNotEmpty() && p.measureText("$t…") > w) t = t.dropLast(1)
          return "$t…"
        }
        var n = 0
        var page: PdfDocument.Page? = null
        var y = 0f
        fun newPage() {
          page?.let { doc.finishPage(it) }
          page = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, ++n).create())
          val c = page!!.canvas
          y = margin
          if (n == 1) {
            c.drawText(title, margin, y + 14, android.graphics.Paint(bold).apply { textSize = 16f; color = Color.rgb(47, 91, 211) })
            c.drawText(subtitle, margin, y + 30, android.graphics.Paint(text).apply { textSize = 10f; color = Color.DKGRAY })
            y += 42
          }
          c.drawRect(margin, y, 595 - margin, y + rowH, head)
          cols.forEachIndexed { i, h -> c.drawText(fit(h, xs[i + 1] - xs[i] - 6, bold), xs[i] + 3, y + 10.5f, bold) }
          c.drawLine(margin, y + rowH, 595 - margin, y + rowH, line)
          y += rowH
          c.drawText("Page $n", 595 - margin - 30, 842 - 14f, android.graphics.Paint(text).apply { color = Color.GRAY })
        }
        newPage()
        for (r in 0 until rows.size()) {
          if (y + rowH > 842 - margin - 10) newPage()
          val row = rows.getArray(r)!!
          val c = page!!.canvas
          for (i in 0 until row.size()) c.drawText(fit(row.getString(i) ?: "", xs[i + 1] - xs[i] - 6, text), xs[i] + 3, y + 10.5f, text)
          c.drawLine(margin, y + rowH, 595 - margin, y + rowH, line)
          y += rowH
        }
        doc.finishPage(page)
        val file = outFile("$fileName.pdf").also { f -> FileOutputStream(f).use { doc.writeTo(it) }; doc.close() }
        saveCopy(activity, file, true)
        activity.runOnUiThread { share(activity, file, "application/pdf") }
        promise.resolve(file.name)
      } catch (e: Exception) {
        promise.reject("SHARE_FAILED", "Could not make the PDF", e)
      }
    }.start()
  }

  // Shares a picture (base64, e.g. a stock phone photo) with a caption: WhatsApp sends both together.
  @ReactMethod
  fun shareImage(base64: String, fileName: String, text: String, promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    try {
      val file = outFile(fileName).also { it.writeBytes(android.util.Base64.decode(base64, android.util.Base64.DEFAULT)) }
      val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", file)
      val send = Intent(Intent.ACTION_SEND).setType("image/*").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      activity.startActivity(Intent.createChooser(send, "Share").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("SHARE_FAILED", "Could not share the photo", e)
    }
  }

  private fun outFile(name: String) = File(File(ctx.cacheDir, "share").apply { mkdirs() }, name.replace(Regex("[^A-Za-z0-9._-]"), "_"))

  private fun writeJpg(bmp: Bitmap, name: String) = outFile("$name.jpg").also { f -> FileOutputStream(f).use { bmp.compress(Bitmap.CompressFormat.JPEG, 95, it) } }

  // A4 at 72 pt/inch = 595 x 842; the page is scaled to the page width and cut into page-sized slices.
  // Every page needs its own bitmap: PdfDocument reads them only in writeTo, so a reused one put the last page on all pages.
  // ponytail: about 3.5 MB per page until saved; very long lists should use shareTablePdf.
  private fun writePdf(v: View, width: Int, height: Int, name: String): File {
    val doc = PdfDocument()
    val scale = 595f / width
    val pageHeightPx = (842 / scale).toInt()
    val slices = mutableListOf<Bitmap>()
    var top = 0
    var n = 1
    while (top < height) {
      val bottom = minOf(top + pageHeightPx, height)
      val slice = Bitmap.createBitmap(width, pageHeightPx, Bitmap.Config.ARGB_8888).also { slices += it }
      val c = Canvas(slice)
      c.drawColor(Color.WHITE)
      c.translate(0f, -top.toFloat())
      v.draw(c)
      val p = doc.startPage(PdfDocument.PageInfo.Builder(595, 842, n++).create())
      p.canvas.drawBitmap(slice, Rect(0, 0, width, bottom - top), Rect(0, 0, 595, ((bottom - top) * scale).toInt()), null)
      doc.finishPage(p)
      top = bottom
    }
    return outFile("$name.pdf").also { f -> FileOutputStream(f).use { doc.writeTo(it) }; doc.close(); slices.forEach { it.recycle() } }
  }

  // Keeps a copy in the phone's gallery / downloads (Android 10+ needs no permission for this).
  private fun saveCopy(activity: Activity, file: File, pdf: Boolean) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return // ponytail: older phones only get the share sheet (saving needs storage permission)
    val values = ContentValues().apply {
      put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
      put(MediaStore.MediaColumns.MIME_TYPE, if (pdf) "application/pdf" else "image/jpeg")
      put(MediaStore.MediaColumns.RELATIVE_PATH, (if (pdf) Environment.DIRECTORY_DOWNLOADS else Environment.DIRECTORY_PICTURES) + "/Mobile Fixer")
    }
    val collection = if (pdf) MediaStore.Downloads.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    activity.contentResolver.insert(collection, values)?.let { uri -> activity.contentResolver.openOutputStream(uri)?.use { out -> file.inputStream().use { it.copyTo(out) } } }
  }

  private fun share(activity: Activity, file: File, type: String) {
    val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", file)
    val send = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    activity.startActivity(Intent.createChooser(send, "Share ${file.name}").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
  }
}
