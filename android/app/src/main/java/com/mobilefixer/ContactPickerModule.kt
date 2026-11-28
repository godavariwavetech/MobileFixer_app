package com.mobilefixer

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.ContactsContract.PhoneLookup
import com.facebook.react.bridge.*

// Opens Android's own contact picker for one phone number. The picker grants access to just the chosen
// contact, so no READ_CONTACTS permission. Resolves { name, phone } or null when cancelled.
// nameForPhone: name saved in the phone's contacts for a typed number (needs READ_CONTACTS; null without it).
class ContactPickerModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx), ActivityEventListener {
  private var pending: Promise? = null

  init { ctx.addActivityEventListener(this) }

  override fun getName() = "ContactPicker"

  @ReactMethod
  fun pickPhone(promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    pending?.resolve(null)
    pending = promise
    try {
      activity.startActivityForResult(Intent(Intent.ACTION_PICK, Phone.CONTENT_URI), REQ)
    } catch (e: Exception) {
      pending = null
      promise.reject("NO_PICKER", "No contacts app found", e)
    }
  }

  @ReactMethod
  fun nameForPhone(phone: String, promise: Promise) {
    try {
      ctx.contentResolver.query(Uri.withAppendedPath(PhoneLookup.CONTENT_FILTER_URI, Uri.encode(phone)), arrayOf(PhoneLookup.DISPLAY_NAME), null, null, null)?.use { c ->
        return promise.resolve(if (c.moveToFirst()) c.getString(0) else null)
      }
      promise.resolve(null)
    } catch (e: SecurityException) {
      promise.resolve(null)
    }
  }

  override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
    if (requestCode != REQ) return
    val p = pending ?: return
    pending = null
    val uri = data?.data
    if (resultCode != Activity.RESULT_OK || uri == null) return p.resolve(null)
    try {
      ctx.contentResolver.query(uri, arrayOf(Phone.DISPLAY_NAME, Phone.NUMBER), null, null, null)?.use { c ->
        if (!c.moveToFirst()) return p.resolve(null)
        p.resolve(Arguments.createMap().apply {
          putString("name", c.getString(0) ?: "")
          putString("phone", c.getString(1) ?: "")
        })
      } ?: p.resolve(null)
    } catch (e: Exception) {
      p.reject("READ_FAILED", "Could not read that contact", e)
    }
  }

  override fun onNewIntent(intent: Intent) {}

  companion object { const val REQ = 4711 }
}
