const { withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PACKAGE_NAME = 'com.begawo.WealthWise';
const MODULE_CLASS = 'WealthWiseSharePaymentModule';
const PACKAGE_CLASS = 'WealthWiseSharePaymentPackage';

const MODULE_KT = `package ${PACKAGE_NAME}

import android.app.Activity
import android.content.Intent
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class ${MODULE_CLASS}(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext), ActivityEventListener {

  private data class SharedPayload(val text: String, val subject: String?)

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

  private fun extractAndConsumeIntent(intent: Intent): SharedPayload? {
    if (intent.action != Intent.ACTION_SEND) return null
    val mimeType = intent.type ?: return null
    if (!mimeType.startsWith("text/")) return null

    val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim() ?: return null
    if (text.isEmpty()) return null
    val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.trim()?.takeIf { it.isNotEmpty() }

    intent.removeExtra(Intent.EXTRA_TEXT)
    intent.removeExtra(Intent.EXTRA_SUBJECT)
    intent.action = null
    return SharedPayload(text = text, subject = subject)
  }

  private fun toWritableMap(payload: SharedPayload): WritableMap {
    return Arguments.createMap().apply {
      putString("text", payload.text)
      if (payload.subject != null) {
        putString("subject", payload.subject)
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
    const hasSendTextFilter = mainActivity['intent-filter'].some(
      (filter) =>
        filter.action?.some((action) => action.$?.['android:name'] === 'android.intent.action.SEND')
        && filter.data?.some((data) => data.$?.['android:mimeType'] === 'text/plain'),
    );

    if (!hasSendTextFilter) {
      mainActivity['intent-filter'].push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': 'text/plain' } }],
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
