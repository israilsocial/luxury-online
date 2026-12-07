import 'package:flutter/material.dart';

class Constants {
  static const ink = Color(0xff08091b);
  static const gold = Color(0xfff8d278);
  static const panel = Color(0xff1a1240);
  static const violet = Color(0xff3b2275);

  static final ThemeData themeData = ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: gold, brightness: Brightness.dark),
    scaffoldBackgroundColor: ink,
  );

  // Default side padding and border radius.
  static const double sidePadding = 20;
  static const double smBorderRadius = 16;

  // Bundled game files. The games run offline, so there is no remote game list.
  static const String gameRoot = 'assets/game/';
  static const String catalogAsset = 'assets/game/catalog.json';
  /// Remote lobby list, fetched like Mirage Millions does. Empty means use the bundled catalog.
  /// Set with --dart-define=GAME_JSON_URL=https://your-host/app-data/static_data.json
  static const String jsonUrl = String.fromEnvironment('GAME_JSON_URL');
  static const String logoAsset = 'assets/game/assets/loading-logo.webp';
  static const String noGames = 'The game list could not be loaded.';

  static const TextStyle title = TextStyle(fontSize: 17, fontWeight: FontWeight.w700);
  static const TextStyle description = TextStyle(fontSize: 11, fontWeight: FontWeight.w500);

  static const Gradient heroButtonGradient = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xfff8d278), Color(0xffe09a2a)],
  );
}

extension BuildContextExtension on BuildContext {
  Size getDeviceSize() => MediaQuery.of(this).size;
}
