const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const PACKAGE_NAME = 'com.begawo.WealthWise';
const TILE_SERVICE_CLASS = 'WealthWiseQuickCaptureTileService';

const TILE_SERVICE_KT = `package ${PACKAGE_NAME}

import android.app.PendingIntent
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
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("wealthwise://transaction-form?type=expense")).apply {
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
      return mod;
    },
  ]);

  return config;
}

module.exports = withQuickCaptureTile;
module.exports.TILE_SERVICE_CLASS = TILE_SERVICE_CLASS;
module.exports.TILE_SERVICE_KT = TILE_SERVICE_KT;
