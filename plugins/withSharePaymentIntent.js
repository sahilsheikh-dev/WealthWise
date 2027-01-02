const { withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PACKAGE_NAME = 'com.begawo.WealthWise';
const MODULE_CLASS = 'WealthWiseSharePaymentModule';
const PACKAGE_CLASS = 'WealthWiseSharePaymentPackage';

const MODULE_KT = `package ${PACKAGE_NAME}

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.webkit.MimeTypeMap
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.FileOutputStream

class ${MODULE_CLASS}(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext), ActivityEventListener {

  private data class SharedPayload(
    val text: String,
    val subject: String?,
    val imageOnly: Boolean = false,
    val imageUri: String? = null,
    val imageError: Boolean = false,
  )

  private var pendingPayload: SharedPayload? = null

  init {
    reactContext.addActivityEventListener(this)
  }

  override fun getName(): String = "WealthWiseSharePayment"

  override fun onActivityResult(
    activity: Activity,
    requestCode: Int,
    resultCode: Int,
    data: Intent?,
  ) = Unit

  override fun onNewIntent(intent: Intent) {
    val payload = extractAndConsumeIntent(intent) ?: return
    if (reactContext.hasActiveReactInstance()) {
      reactContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("WealthWiseSharePaymentReceived", toWritableMap(payload))
    } else {
      pendingPayload = payload
    }
  }

  @ReactMethod
  fun getPendingSharedPayment(promise: Promise) {
    val queued = pendingPayload
    if (queued != null) {
      pendingPayload = null
      promise.resolve(toWritableMap(queued))
      return
    }
    val intent = reactContext.currentActivity?.intent
    val fromIntent = if (intent != null) extractAndConsumeIntent(intent) else null
    promise.resolve(fromIntent?.let { toWritableMap(it) })
  }

  @ReactMethod
  fun addListener(eventName: String) = Unit

  @ReactMethod
  fun removeListeners(count: Int) = Unit

  private fun extractStreamUri(intent: Intent): Uri? {
    val extraStream = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      @Suppress("DEPRECATION")
      intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
    }
    if (extraStream != null) return extraStream

    val clip = intent.clipData ?: return null
    for (index in 0 until clip.itemCount) {
      val itemUri = clip.getItemAt(index).uri
      if (itemUri != null) return itemUri
    }
    return null
  }

  private fun copySharedImageToCache(uri: Uri, mimeType: String?): String? {
    val scheme = uri.scheme?.lowercase()
    if (scheme != "content" && scheme != "file") return null

    val resolvedMime = try {
      reactContext.contentResolver.getType(uri)
    } catch (_: SecurityException) {
      null
    } ?: mimeType
    val ext = MimeTypeMap.getSingleton()
      .getExtensionFromMimeType(resolvedMime?.lowercase())
      ?.takeIf { it.isNotBlank() && it.all(Char::isLetterOrDigit) }
      ?: "jpg"

    val cacheRoot = File(reactContext.cacheDir, "shared-receipts").apply { mkdirs() }
    val cutoff = System.currentTimeMillis() - 24L * 60L * 60L * 1000L
    cacheRoot.listFiles()?.forEach { existing ->
      if (existing.isFile && existing.lastModified() < cutoff) {
        existing.delete()
      }
    }

    val target = File(cacheRoot, "receipt-" + System.currentTimeMillis() + "." + ext)
    val maxBytes = 20L * 1024L * 1024L
    return try {
      reactContext.contentResolver.openInputStream(uri)?.use { input ->
        FileOutputStream(target).use { output ->
          val buffer = ByteArray(16 * 1024)
          var total = 0L
          while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            total += read
            if (total > maxBytes) {
              target.delete()
              return null
            }
            output.write(buffer, 0, read)
          }
          if (total <= 0L) {
            target.delete()
            return null
          }
        }
      } ?: return null
      Uri.fromFile(target).toString()
    } catch (_: Exception) {
      target.delete()
      null
    }
  }

  private fun extractAndConsumeIntent(intent: Intent): SharedPayload? {
    if (intent.action != Intent.ACTION_SEND) return null
    val mimeType = intent.type?.lowercase() ?: return null
    val isTextShare = mimeType.startsWith("text/") || mimeType == "*/*"
    val streamUri = extractStreamUri(intent)
    val isImageShare = mimeType.startsWith("image/") || streamUri != null
    if (!isTextShare && !isImageShare) return null

    val extraText = intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
    val extraHtml = intent.getCharSequenceExtra(Intent.EXTRA_HTML_TEXT)
      ?.toString()
      ?.replace(Regex("<[^>]+>"), " ")
      ?.replace(Regex("\\\\s+"), " ")
      ?.trim()
      ?.takeIf { it.isNotEmpty() }
    val clipText = if (extraText == null && extraHtml == null) {
      val clip = intent.clipData
      if (clip != null && clip.itemCount > 0) {
        (0 until clip.itemCount)
          .mapNotNull { index ->
            val item = clip.getItemAt(index)
            if (item.uri != null && isImageShare) null
            else item.coerceToText(reactContext)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
          }
          .joinToString(" ")
          .trim()
          .takeIf { it.isNotEmpty() }
      } else {
        null
      }
    } else {
      null
    }

    val text = extraText ?: extraHtml ?: clipText ?: ""
    val subject = intent.getCharSequenceExtra(Intent.EXTRA_SUBJECT)?.toString()?.trim()?.takeIf { it.isNotEmpty() }
    if (text.isEmpty() && !isImageShare) return null

    val copiedImageUri = if (isImageShare && streamUri != null) copySharedImageToCache(streamUri, mimeType) else null
    val imageError = isImageShare && copiedImageUri == null

    intent.removeExtra(Intent.EXTRA_TEXT)
    intent.removeExtra(Intent.EXTRA_HTML_TEXT)
    intent.removeExtra(Intent.EXTRA_SUBJECT)
    intent.removeExtra(Intent.EXTRA_STREAM)
    intent.clipData = null
    intent.action = null
    return SharedPayload(
      text = text,
      subject = subject,
      imageOnly = text.isEmpty() && isImageShare,
      imageUri = copiedImageUri,
      imageError = imageError,
    )
  }

  private fun toWritableMap(payload: SharedPayload): WritableMap {
    return Arguments.createMap().apply {
      putString("text", payload.text)
      if (payload.subject != null) {
        putString("subject", payload.subject)
      }
      if (payload.imageOnly) {
        putBoolean("imageOnly", true)
      }
      if (payload.imageUri != null) {
        putString("imageUri", payload.imageUri)
      }
      if (payload.imageError) {
        putBoolean("imageError", true)
      }
    }
  }
}
`;

const PACKAGE_KT = `package ${PACKAGE_NAME}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ${PACKAGE_CLASS} : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(${MODULE_CLASS}(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

/**
 * Registers Android ACTION_SEND (text/plain) share-sheet support on MainActivity
 * and exposes `WealthWiseSharePayment` for in-memory payment confirmation sharing.
 */
function withSharePaymentIntent(config) {
  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    const activities = application?.activity;
    if (!Array.isArray(activities)) return mod;

    const mainActivity = activities.find(
      (activity) =>
        activity.$?.['android:name'] === '.MainActivity'
        || activity.$?.['android:name'] === `${PACKAGE_NAME}.MainActivity`,
    );
    if (!mainActivity) return mod;

    mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];
    const hasMime = (filter, mimeType) =>
      filter.action?.some((action) => action.$?.['android:name'] === 'android.intent.action.SEND')
      && filter.data?.some((data) => data.$?.['android:mimeType'] === mimeType);

    const hasTextFilter = mainActivity['intent-filter'].some(
      (filter) => hasMime(filter, 'text/*') || hasMime(filter, 'text/plain'),
    );
    const hasImageFilter = mainActivity['intent-filter'].some(
      (filter) => hasMime(filter, 'image/*'),
    );

    if (!hasTextFilter || !hasImageFilter) {
      mainActivity['intent-filter'] = mainActivity['intent-filter'].filter(
        (filter) =>
          !(
            filter.action?.some((action) => action.$?.['android:name'] === 'android.intent.action.SEND')
            && filter.data?.some((data) => data.$?.['android:mimeType'] === 'text/plain')
          ),
      );
      mainActivity['intent-filter'].push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [
          { $: { 'android:mimeType': 'text/*' } },
          { $: { 'android:mimeType': 'image/*' } },
        ],
      });
    }

    return mod;
  });

  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const targetDir = path.join(
        mod.modRequest.platformProjectRoot,
        'app/src/main/java',
        ...PACKAGE_NAME.split('.'),
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(path.join(targetDir, `${MODULE_CLASS}.kt`), MODULE_KT, 'utf8');
      fs.writeFileSync(path.join(targetDir, `${PACKAGE_CLASS}.kt`), PACKAGE_KT, 'utf8');
      return mod;
    },
  ]);

  config = withMainApplication(config, (mod) => {
    const line = `add(${PACKAGE_CLASS}())`;
    if (!mod.modResults.contents.includes(line)) {
      mod.modResults.contents = mod.modResults.contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              ${line}`,
      );
    }
    return mod;
  });

  return config;
}

module.exports = withSharePaymentIntent;
module.exports.MODULE_CLASS = MODULE_CLASS;
module.exports.PACKAGE_CLASS = PACKAGE_CLASS;
