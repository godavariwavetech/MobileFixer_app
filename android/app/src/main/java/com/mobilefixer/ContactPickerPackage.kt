package com.mobilefixer

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.ReactApplicationContext

// Our own small native modules: contact picker, printing, camera, barcode scanner and app lock (fingerprint / face).
class ContactPickerPackage : ReactPackage {
  override fun createNativeModules(ctx: ReactApplicationContext) = listOf(ContactPickerModule(ctx), PrinterModule(ctx), CameraModule(ctx), ScannerModule(ctx), BiometricModule(ctx), AppInfoModule(ctx), PushModule(ctx), WebPageModule(ctx))
  override fun createViewManagers(ctx: ReactApplicationContext) = emptyList<com.facebook.react.uimanager.ViewManager<*, *>>()
}
