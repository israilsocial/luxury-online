import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;

import '../constants.dart';

class GameInfo {
  const GameInfo({required this.id, required this.name, required this.description, required this.icon});

  final int id;
  final String name;
  final String description;
  final String icon;

  /// Cover image inside the bundled game files.
  String get coverAsset => Constants.gameRoot + icon;

  /// Hash route inside the game: `game` for the first game, `game-N` for the others.
  String get route => id == 1 ? 'game' : 'game-${id - 1}';
}

class GameModel {
  const GameModel({this.banner, this.featured = const [], this.recommended = const [], this.all = const []});

  final String? banner;
  final List<GameInfo> featured;
  final List<GameInfo> recommended;
  final List<GameInfo> all;

  /// Loads the lobby list. With GAME_JSON_URL set it calls that URL first. Any failure falls back to the bundled catalog.
  /// The games stay offline either way. Images and routes come from the app's own files.
  static Future<GameModel> load() async {
    const url = Constants.jsonUrl;
    final remote = Uri.tryParse(url);
    if (url.isNotEmpty && remote != null && remote.scheme == 'https' && remote.host.isNotEmpty) {
      try {
        final response = await http.get(remote).timeout(const Duration(seconds: 8));
        if (response.statusCode == 200) {
          final model = fromJson(jsonDecode(utf8.decode(response.bodyBytes)));
          if (model.all.isNotEmpty) return model;
        }
      } catch (_) {
        // Offline, slow or bad data. Use the bundled list.
      }
    }
    return fromJson(jsonDecode(await rootBundle.loadString(Constants.catalogAsset)));
  }

  static GameModel fromJson(dynamic data) {
    final json = data as Map<String, dynamic>;
    final all = [
      for (final game in json['all_games'] as List<dynamic>)
        GameInfo(
          id: game['game_id'] as int,
          name: game['name'] as String,
          description: game['description'] as String? ?? '',
          icon: game['icon'] as String,
        ),
    ];
    List<GameInfo> pick(String key) => [
          for (final id in (json[key] as List<dynamic>? ?? const []))
            ...all.where((game) => game.id == id),
        ];
    final banner = (json['banner'] as Map<String, dynamic>?)?['banner_image'] as String?;
    return GameModel(
      banner: banner == null ? null : Constants.gameRoot + banner,
      featured: pick('featured_games'),
      recommended: pick('recommended_games'),
      all: all,
    );
  }
}
