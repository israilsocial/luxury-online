import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'game_browser_stub.dart' if (dart.library.js_interop) 'game_browser_web.dart';
import 'helper/constants.dart';
import 'helper/hive_utils.dart';
import 'helper/referrer_helper.dart';
import 'helper/tracking.dart';
import 'screens/home_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  if (!kIsWeb) {
    await SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.light);
  }
  await Tracking.run(() async {
    if (!kIsWeb) {
      await HiveUtils.init();
      await Tracking.init();
      await ReferrerHelper().initReferrers();
    }
    runApp(const MyApp());
  });
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) => MaterialApp(
        title: 'Luxury Online',
        debugShowCheckedModeBanner: false,
        theme: Constants.themeData,
        home: kIsWeb ? buildBrowserGame() : const HomeScreen(),
      );
}
