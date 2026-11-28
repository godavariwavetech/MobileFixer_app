package com.mobilefixer

import android.app.Activity
import android.content.Intent
import android.provider.MediaStore
import androidx.core.content.FileProvider
import com.facebook.react.bridge.*
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri

// Opens the phone's camera app for one photo, saved to the app cache (shared through our FileProvider).
// No CAMERA permission: the camera app takes the picture. Resolves { uri, name, type } or null when cancelled.
class CameraModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx), ActivityEventListener {
  private var pending: Promise? = null
  private var file: File? = null

  init { ctx.addActivityEventListener(this) }

  override fun getName() = "Camera"

  @ReactMethod
  fun takePhoto(promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    pending?.resolve(null)
    try {
      val dir = File(ctx.cacheDir, "camera").apply { mkdirs() }
      val f = File(dir, "IMG_${System.currentTimeMillis()}.jpg")
      val uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.fileprovider", f)
      val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        .putExtra(MediaStore.EXTRA_OUTPUT, uri)
        .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      pending = promise
      file = f
      activity.startActivityForResult(intent, REQ)
    } catch (e: Exception) {
      pending = null
      promise.reject("NO_CAMERA", "Could not open the camera", e)
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQ) return
    val p = pending ?: return
    val f = file
    pending = null
    file = null
    if (resultCode != Activity.RESULT_OK || f == null || f.length() == 0L) {
      f?.delete()
      return p.resolve(null)
    }
    // Full camera photos are 3-8 MB: shrink before upload so saving is quick on mobile data.
    val out = try { shrink(f.inputStream(), f.inputStream(), File(f.parentFile, "S_${f.name}")).also { f.delete() } } catch (e: Exception) { f }
    p.resolve(attachment(out))
  }

  // Gallery photo (content:// or file://) -> a small JPEG copy, for the same reason.
  @ReactMethod
  fun shrinkImage(uri: String, promise: Promise) {
    try {
      val u = Uri.parse(uri)
      val cr = ctx.contentResolver
      val out = File(File(ctx.cacheDir, "camera").apply { mkdirs() }, "IMG_${System.currentTimeMillis()}.jpg")
      promise.resolve(attachment(shrink(cr.openInputStream(u)!!, cr.openInputStream(u)!!, out)))
    } catch (e: Exception) {
      promise.reject("SHRINK_FAILED", "Could not read the photo", e)
    }
  }

  private fun attachment(f: File) = Arguments.createMap().apply {
    putString("uri", "file://${f.absolutePath}")
    putString("name", f.name)
    putString("type", "image/jpeg")
  }

  // Longest side at most MAX px, JPEG 80%, turned upright (the camera's EXIF rotation is lost when re-encoding).
  // `data` and `exif` are two streams of the same image (each can be read once).
  private fun shrink(data: InputStream, exif: InputStream, out: File): File {
    val rotate = exif.use {
      when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
        ExifInterface.ORIENTATION_ROTATE_90 -> 90f
        ExifInterface.ORIENTATION_ROTATE_180 -> 180f
        ExifInterface.ORIENTATION_ROTATE_270 -> 270f
        else -> 0f
      }
    }
    val bytes = data.use { it.readBytes() }
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
    var sample = 1
    while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= MAX) sample *= 2
    var bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
      ?: throw IllegalArgumentException("not an image")
    val scale = MAX.toFloat() / maxOf(bmp.width, bmp.height)
    val m = Matrix().apply { if (scale < 1f) postScale(scale, scale); postRotate(rotate) }
    if (scale < 1f || rotate != 0f) bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
    FileOutputStream(out).use { bmp.compress(Bitmap.CompressFormat.JPEG, 80, it) }
    return out
  }

  override fun onNewIntent(intent: Intent) {}

  companion object {
    const val REQ = 4712
    const val MAX = 1600 // px, longest side: clear enough to read an Aadhaar or a bill
  }
}
