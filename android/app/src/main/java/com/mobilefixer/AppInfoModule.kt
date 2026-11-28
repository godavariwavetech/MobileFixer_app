package com.mobilefixer

import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule

// This build's versionCode (build.gradle), for the force-update check in src/update.tsx.
class AppInfoModule(ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  override fun getName() = "AppInfo"
  override fun getConstants(): Map<String, Any> {
    val p = reactApplicationContext.packageManager.getPackageInfo(reactApplicationContext.packageName, 0)
    @Suppress("DEPRECATION")
    val code = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) p.longVersionCode.toInt() else p.versionCode
    return mapOf("versionCode" to code, "packageName" to reactApplicationContext.packageName)
  }
}
