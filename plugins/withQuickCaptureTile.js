const { withAndroidManifest, withDangerousMod, withMainApplication } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PACKAGE_NAME = 'com.begawo.WealthWise';
const TILE_SERVICE_CLASS = 'WealthWiseQuickCaptureTileService';
const TILE_MODULE_CLASS = 'WealthWiseQuickCaptureTileModule';
const TILE_PACKAGE_CLASS = 'WealthWiseQuickCaptureTilePackage';

const TILE_SERVICE_KT = `package ${PACKAGE_NAME}

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService

class ${TILE_SERVICE_CLASS} : TileService() {
  override fun onStartListening() {
    super.onStartListening()
    val tile = qsTile ?: return
    tile.state = Tile.STATE_INACTIVE
    tile.updateTile()
  }

  override fun onClick() {
    super.onClick()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isLocked) {
      unlockAndRun {
        launchTransactionForm()
      }
    } else {
      launchTransactionForm()
    }
  }

  private fun launchTransactionForm() {
    val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val defaultType = prefs.getString(KEY_DEFAULT_TYPE, "expense")?.takeIf {
      it == "expense" || it == "income" || it == "invest"
    } ?: "expense"
    val targetUrl = when (defaultType) {
      "income" -> "wealthwise://transaction-form?type=income"
      "invest" -> "wealthwise://transaction-form?type=invest"
      else -> "wealthwise://transaction-form?type=expense"
    }
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(targetUrl)).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      val pendingIntent = PendingIntent.getActivity(
        this,
        0,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      startActivityAndCollapse(pendingIntent)
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }

  companion object {
    const val PREFS_NAME = "wealthwise_quick_capture"
    const val KEY_DEFAULT_TYPE = "default_type"
  }
}
`;

const TILE_MODULE_KT = `package ${PACKAGE_NAME}

import android.content.Context
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class ${TILE_MODULE_CLASS}(
  private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext) {
  override fun getName(): String = "WealthWiseQuickCaptureTile"

  @ReactMethod
  fun setDefaultTransactionType(type: String) {
    val normalized = when (type) {
      "income", "invest" -> type
      else -> "expense"
    }
    reactContext
      .getSharedPreferences(${TILE_SERVICE_CLASS}.PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(${TILE_SERVICE_CLASS}.KEY_DEFAULT_TYPE, normalized)
      .apply()
  }
}
`;

const TILE_PACKAGE_KT = `package ${PACKAGE_NAME}

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class ${TILE_PACKAGE_CLASS} : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
    listOf(${TILE_MODULE_CLASS}(reactContext))

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
    emptyList()
}
`;

/**
 * Registers the Android Quick Settings TileService (`WealthWiseQuickCaptureTileService`)
 * that launches WealthWise's transaction form behind LockGate.
 */
function withQuickCaptureTile(config) {
  config = withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0];
    if (!application) return mod;

    application.service = application.service ?? [];
    const serviceName = `.${TILE_SERVICE_CLASS}`;
    const exists = application.service.some(
      (svc) => svc.$?.['android:name'] === serviceName || svc.$?.['android:name'] === `${PACKAGE_NAME}.${TILE_SERVICE_CLASS}`,
    );

    if (!exists) {
      application.service.push({
        $: {
          'android:name': serviceName,
          'android:label': 'Add Transaction',
          'android:icon': '@mipmap/ic_launcher',
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_QUICK_SETTINGS_TILE',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.service.quicksettings.action.QS_TILE' } }],
          },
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
      fs.writeFileSync(path.join(targetDir, `${TILE_SERVICE_CLASS}.kt`), TILE_SERVICE_KT, 'utf8');
      fs.writeFileSync(path.join(targetDir, `${TILE_MODULE_CLASS}.kt`), TILE_MODULE_KT, 'utf8');
      fs.writeFileSync(path.join(targetDir, `${TILE_PACKAGE_CLASS}.kt`), TILE_PACKAGE_KT, 'utf8');
      return mod;
    },
  ]);

  config = withMainApplication(config, (mod) => {
    const line = `add(${TILE_PACKAGE_CLASS}())`;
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

module.exports = withQuickCaptureTile;
module.exports.TILE_SERVICE_CLASS = TILE_SERVICE_CLASS;
module.exports.TILE_SERVICE_KT = TILE_SERVICE_KT;
module.exports.TILE_MODULE_CLASS = TILE_MODULE_CLASS;
module.exports.TILE_PACKAGE_CLASS = TILE_PACKAGE_CLASS;
