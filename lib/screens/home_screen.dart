import 'dart:async';

import 'package:flutter/material.dart';

import '../helper/constants.dart';
import '../helper/game_helper/game_model.dart';
import '../helper/hive_utils.dart';
import '../widgets/disclaimer.dart';
import '../widgets/game_card.dart';
import '../widgets/loading_overlay.dart';
import '../widgets/no_games.dart';
import '../widgets/section_header.dart';
import 'all_games_screen.dart';
import 'disclaimer_screen.dart';
import 'webview_game.dart';

/// Start screen with a progress bar, the one-time disclaimer, then featured and recommended games from the bundled catalog.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _progress;
  GameModel _model = const GameModel();
  var _ready = false;

  @override
  void initState() {
    super.initState();
    final seen = HiveUtils.getSession<bool>(SessionKey.hasSeenDisclaimer, defaultValue: false);
    _progress = AnimationController(vsync: this, duration: Duration(milliseconds: seen ? 1200 : 2400))
      ..addListener(() => setState(() {}));
    unawaited(_start(seen));
  }

  Future<void> _start(bool seen) async {
    final loaded = GameModel.load().catchError((Object _) => const GameModel());
    await _progress.forward();
    final model = await loaded;
    if (!mounted) return;
    setState(() {
      _model = model;
      _ready = true;
    });
    if (!seen) {
      await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const DisclaimerScreen()));
    }
  }

  @override
  void dispose() {
    _progress.dispose();
    super.dispose();
  }

  void _play(GameInfo game) {
    Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => WebviewGame(startRoute: game.route)));
  }

  void _openAll() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => AllGamesScreen(games: _model.all, onPlay: _play),
    ));
  }

  Widget _row(List<GameInfo> games) => games.isEmpty
      ? const NoGamesMessage()
      : SizedBox(
          height: 190,
          child: ListView.separated(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: Constants.sidePadding),
            itemCount: games.length,
            separatorBuilder: (_, _) => const SizedBox(width: 14),
            itemBuilder: (context, index) => GameCard(game: games[index], width: 132, onTap: () => _play(games[index])),
          ),
        );

  @override
  Widget build(BuildContext context) {
    if (!_ready) return LoadingOverlay(progress: _progress.value);
    final banner = _model.banner;
    return Scaffold(
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.only(top: 12),
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: Constants.sidePadding),
              child: Image.asset(Constants.logoAsset, height: 56, alignment: Alignment.centerLeft, semanticLabel: 'Luxury Online'),
            ),
            if (banner != null && _model.all.isNotEmpty)
              Padding(
                padding: const EdgeInsets.all(Constants.sidePadding),
                child: Semantics(
                  button: true,
                  label: 'Play ${_model.all.first.name}',
                  child: GestureDetector(
                    onTap: () => _play(_model.all.first),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(Constants.smBorderRadius),
                      child: Image.asset(banner, fit: BoxFit.cover, excludeFromSemantics: true),
                    ),
                  ),
                ),
              ),
            SectionHeader(headingName: 'Featured Games', onSeeAll: _openAll),
            _row(_model.featured),
            const SectionHeader(headingName: 'Recommended'),
            _row(_model.recommended),
            const Disclaimer(),
          ],
        ),
      ),
    );
  }
}
