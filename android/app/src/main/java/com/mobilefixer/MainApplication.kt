package com.mobilefixer

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // Packages that cannot be autolinked yet can be added manually here, for example:
          add(ContactPickerPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    android.webkit.WebView.enableSlowWholeDocumentDraw() // lets PrinterModule draw whole pages into images
    loadReactNative(this)
    PushModule.createChannel(this)
  }
}
