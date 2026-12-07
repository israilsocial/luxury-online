import 'package:android_play_install_referrer/android_play_install_referrer.dart';
import 'package:flutter/foundation.dart';

import 'hive_utils.dart';
import 'tracking.dart';

/// Reads the Google Play install referrer once, keeps it on the device and passes it to analytics when analytics is on.
class ReferrerHelper {
  Future<void> initReferrers() async {
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    var referrer = HiveUtils.getSession<String>(SessionKey.installReferrer, defaultValue: '');
    if (referrer.isEmpty) {
      try {
        final details = await AndroidPlayInstallReferrer.installReferrer;
        referrer = details.installReferrer ?? '';
        if (referrer.isNotEmpty) await HiveUtils.setSession(SessionKey.installReferrer, referrer);
      } catch (error) {
        debugPrint('Install referrer is not available: $error');
      }
    }
    if (referrer.isNotEmpty) await Tracking.setReferrer(referrer);
  }
}
