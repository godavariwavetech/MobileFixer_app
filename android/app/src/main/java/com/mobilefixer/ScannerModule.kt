package com.mobilefixer

import com.facebook.react.bridge.*
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning

// Google code scanner (Play services): its own full-screen camera UI, no CAMERA permission needed.
// Resolves the scanned text, or null when cancelled. IMEI barcodes on boxes are mostly Code 128.
class ScannerModule(private val ctx: ReactApplicationContext) : ReactContextBaseJavaModule(ctx) {
  override fun getName() = "Scanner"

  @ReactMethod
  fun scan(promise: Promise) {
    val activity = ctx.currentActivity ?: return promise.reject("NO_ACTIVITY", "App is not in front")
    val options = GmsBarcodeScannerOptions.Builder()
      .setBarcodeFormats(Barcode.FORMAT_CODE_128, Barcode.FORMAT_CODE_39, Barcode.FORMAT_EAN_13, Barcode.FORMAT_QR_CODE, Barcode.FORMAT_DATA_MATRIX)
      .build()
    GmsBarcodeScanning.getClient(activity, options).startScan()
      .addOnSuccessListener { promise.resolve(it.rawValue) }
      .addOnCanceledListener { promise.resolve(null) }
      .addOnFailureListener { promise.reject("SCAN_FAILED", it.message ?: "Scanner not available", it) }
  }
}
