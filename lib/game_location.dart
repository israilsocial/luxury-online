import 'dart:convert';

import 'package:flutter/foundation.dart';

class GameLocation {
  const GameLocation(this.remote);

  static const asset = 'assets/game/index.html';
  static const configAsset = 'assets/game-source.json';
  final Uri? remote;

  factory GameLocation.fromJson(
    String source, {
    bool localDevelopment = kDebugMode,
  }) {
    final config = jsonDecode(source);
    if (config is! Map<String, dynamic> ||
        !config.containsKey('entryUrl') ||
        (config['entryUrl'] != null && config['entryUrl'] is! String)) {
      throw const FormatException('Game settings must contain an entryUrl.');
    }
    return GameLocation.fromBuild(
      config['entryUrl'] as String? ?? '',
      localDevelopment: localDevelopment,
    );
  }

  factory GameLocation.fromBuild(
    String value, {
    bool localDevelopment = kDebugMode,
  }) {
    if (value.isEmpty) return const GameLocation(null);
    final url = Uri.tryParse(value);
    if (url == null ||
        url.host.isEmpty ||
        url.userInfo.isNotEmpty ||
        url.hasQuery ||
        url.hasFragment ||
        (url.path.isNotEmpty && url.path != '/') ||
        (url.scheme != 'https' &&
            !(localDevelopment && url.scheme == 'http' && _local(url.host)))) {
      throw const FormatException('Use an approved HTTPS game origin.');
    }
    return GameLocation(url.replace(path: '/'));
  }

  static bool _local(String host) {
    if (host == 'localhost' || host == '::1') return true;
    final parts = host.split('.').map(int.tryParse).toList();
    if (parts.length != 4 ||
        parts.any((part) => part == null || part < 0 || part > 255)) {
      return false;
    }
    return parts[0] == 127 ||
        parts[0] == 10 ||
        (parts[0] == 192 && parts[1] == 168) ||
        (parts[0] == 172 && parts[1]! >= 16 && parts[1]! <= 31);
  }

  bool permits(String value) {
    final url = Uri.tryParse(value);
    if (url == null || url.userInfo.isNotEmpty || url.hasQuery) return false;
    if (remote case final approved?) {
      return url.scheme == approved.scheme &&
          url.host == approved.host &&
          url.port == approved.port &&
          (url.path.isEmpty || url.path == '/');
    }
    return url.scheme == 'file' &&
        url.host.isEmpty &&
        url.path.endsWith('/flutter_assets/$asset');
  }
}
