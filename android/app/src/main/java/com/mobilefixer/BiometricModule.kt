package com.mobilefixer

import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import com.facebook.react.bridge.*
import java.security.MessageDigest

// App lock: Android's own fingerprint / face popup (framework BiometricPrompt, Android 9+, no extra library)
// and SHA-256 for the PIN (the JS engine has no crypto). WEAK = face unlock is allowed where the phone offers it.
class BiometricModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  override fun getName() = "Biometric"

  // true when this phone has fingerprint / face set up and apps may use it.
  @ReactMethod
  fun available(promise: Promise) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return promise.resolve(false)
    val ok = when {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ->
        ctx.getSystemService(BiometricManager::class.java).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q ->
        @Suppress("DEPRECATION") (ctx.getSystemService(BiometricManager::class.java).canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS)
      else -> ctx.packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT) // Android 9: the popup itself says if none is enrolled
    }
    promise.resolve(ok)
  }

  // Resolves true on a match, false when cancelled / "Use PIN" / too many tries.
  @ReactMethod
  fun authenticate(title: String, promise: Promise) {
    val activity = ctx.currentActivity
    if (activity == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return promise.resolve(false)
    val executor = activity.mainExecutor
    activity.runOnUiThread {
      val b = BiometricPrompt.Builder(activity)
        .setTitle(title)
        .setSubtitle("Mobile Fixer")
        .setNegativeButton("Use PIN", executor) { _, _ -> promise.resolve(false) }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
      var done = false
      b.build().authenticate(CancellationSignal(), executor, object : BiometricPrompt.AuthenticationCallback() {
        override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) { if (!done) { done = true; promise.resolve(true) } }
        override fun onAuthenticationError(code: Int, msg: CharSequence) { if (!done) { done = true; promise.resolve(false) } }
        // onAuthenticationFailed = one wrong finger; the popup stays open for another try.
      })
    }
  }

  @ReactMethod
  fun sha256(text: String, promise: Promise) =
    promise.resolve(MessageDigest.getInstance("SHA-256").digest(text.toByteArray()).joinToString("") { "%02x".format(it) })
}
