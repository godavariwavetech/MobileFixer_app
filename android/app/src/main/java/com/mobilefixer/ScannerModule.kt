package com.mobilefixer

import android.net.Uri
import com.facebook.react.bridge.*
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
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

  // Text in a photo (file:// or content://), read on the phone by Google's text reader (Play services; nothing uploaded).
  // Damage Care: "Scan invoice to auto-fill" (src/invoiceOcr.ts picks the fields out of it).
  @ReactMethod
  fun readText(uri: String, promise: Promise) {
    try {
      TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS).process(InputImage.fromFilePath(ctx, Uri.parse(uri)))
        .addOnSuccessListener { promise.resolve(it.text) }
        .addOnFailureListener { promise.reject("OCR_FAILED", it.message ?: "Could not read the photo", it) }
    } catch (e: Exception) {
      promise.reject("OCR_FAILED", e.message ?: "Could not open the photo", e)
    }
  }
}
