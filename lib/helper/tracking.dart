import 'dart:async';

import 'package:appsflyer_sdk/appsflyer_sdk.dart';
import 'package:facebook_app_events/facebook_app_events.dart';
import 'package:firebase_analytics/firebase_analytics.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:sentry_flutter/sentry_flutter.dart';

/// Analytics, crash reports and attribution. Every SDK stays off until its own key is passed at build time:
///
///   flutter build apk --dart-define=SENTRY_DSN=... --dart-define=APPSFLYER_DEV_KEY=... \
///     --dart-define=FIREBASE_API_KEY=... --dart-define=FIREBASE_APP_ID=... \
///     --dart-define=FIREBASE_SENDER_ID=... --dart-define=FIREBASE_PROJECT_ID=... --dart-define=FACEBOOK_APP_ID=...
///
/// No key is stored in the source. Use your own accounts, never another app's.
class Tracking {
  static const sentryDsn = String.fromEnvironment('SENTRY_DSN');
  static const appsFlyerDevKey = String.fromEnvironment('APPSFLYER_DEV_KEY');
  static const facebookAppId = String.fromEnvironment('FACEBOOK_APP_ID');
  static const _firebaseApiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const _firebaseAppId = String.fromEnvironment('FIREBASE_APP_ID');
  static const _firebaseSenderId = String.fromEnvironment('FIREBASE_SENDER_ID');
  static const _firebaseProjectId = String.fromEnvironment('FIREBASE_PROJECT_ID');

  static FirebaseAnalytics? analytics;
  static AppsflyerSdk? appsFlyer;

  static bool get firebaseConfigured =>
      _firebaseApiKey.isNotEmpty && _firebaseAppId.isNotEmpty && _firebaseSenderId.isNotEmpty && _firebaseProjectId.isNotEmpty;

  /// Runs the app inside Sentry when a DSN is set. Personal data is never attached.
  static Future<void> run(Future<void> Function() appRunner) async {
    if (sentryDsn.isEmpty) {
      await appRunner();
      return;
    }
    await SentryFlutter.init((options) {
      options.dsn = sentryDsn;
      options.sendDefaultPii = false;
    }, appRunner: appRunner);
  }

  static Future<void> init() async {
    if (kIsWeb) return;
    if (firebaseConfigured) {
      try {
        await Firebase.initializeApp(
          options: const FirebaseOptions(
            apiKey: _firebaseApiKey,
            appId: _firebaseAppId,
            messagingSenderId: _firebaseSenderId,
            projectId: _firebaseProjectId,
          ),
        );
        analytics = FirebaseAnalytics.instance;
      } catch (error) {
        debugPrint('Firebase did not start: $error');
      }
    }
    if (appsFlyerDevKey.isNotEmpty && defaultTargetPlatform == TargetPlatform.android) {
      try {
        final sdk = AppsflyerSdk(AppsFlyerOptions(afDevKey: appsFlyerDevKey, appId: '', showDebug: false));
        await sdk.initSdk(registerConversionDataCallback: false, registerOnAppOpenAttributionCallback: false);
        appsFlyer = sdk;
      } catch (error) {
        debugPrint('AppsFlyer did not start: $error');
      }
    }
    if (facebookAppId.isNotEmpty) {
      try {
        await FacebookAppEvents().setAutoLogAppEventsEnabled(true);
      } catch (error) {
        debugPrint('Facebook events did not start: $error');
      }
    }
  }

  static Future<void> setReferrer(String referrer) async {
    try {
      await analytics?.setUserProperty(name: 'install_referrer', value: referrer.length > 36 ? referrer.substring(0, 36) : referrer);
    } catch (error) {
      debugPrint('Referrer was not recorded: $error');
    }
  }
}
