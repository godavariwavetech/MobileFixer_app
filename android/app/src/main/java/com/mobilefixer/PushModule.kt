package com.mobilefixer

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.firebase.messaging.FirebaseMessaging

// Chat push notifications (src/push.ts). Each chat group is an FCM topic; the server sends one message per topic and
// Android shows it while the app is in the background or closed (Firebase does that itself, no service needed).
class PushModule(ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  override fun getName() = "Push"

  private fun done(p: Promise) = { t: com.google.android.gms.tasks.Task<*> -> if (t.isSuccessful) p.resolve(null) else p.reject("push", t.exception?.message ?: "push failed") }

  @ReactMethod fun subscribe(topic: String, p: Promise) { FirebaseMessaging.getInstance().subscribeToTopic(topic).addOnCompleteListener(done(p)) }
  @ReactMethod fun unsubscribe(topic: String, p: Promise) { FirebaseMessaging.getInstance().unsubscribeFromTopic(topic).addOnCompleteListener(done(p)) }
  // Logout: a new token drops every topic this phone was in.
  @ReactMethod fun reset(p: Promise) { FirebaseMessaging.getInstance().deleteToken().addOnCompleteListener(done(p)) }

  companion object {
    const val CHANNEL = "chat_alert" // also in AndroidManifest.xml
    fun createChannel(c: Context) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val nm = c.getSystemService(NotificationManager::class.java)
      nm.deleteNotificationChannel("chat") // first channel (default sound); Android can't change a channel's sound, so it's replaced
      // Own chime (res/raw/chat_chime.wav) + vibration so a chat message is told apart from other apps.
      nm.createNotificationChannel(NotificationChannel(CHANNEL, "Chat messages", NotificationManager.IMPORTANCE_HIGH).apply {
        setSound(android.net.Uri.parse("android.resource://${c.packageName}/raw/chat_chime"),
          android.media.AudioAttributes.Builder().setUsage(android.media.AudioAttributes.USAGE_NOTIFICATION).build())
        enableVibration(true)
        vibrationPattern = longArrayOf(0, 250, 150, 250)
      })
    }
  }
}
