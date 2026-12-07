import 'package:flutter/material.dart';

import '../helper/constants.dart';
import '../helper/game_helper/game_model.dart';
import '../widgets/default_appbar.dart';
import '../widgets/game_card.dart';
import '../widgets/no_games.dart';

class AllGamesScreen extends StatelessWidget {
  const AllGamesScreen({super.key, required this.games, required this.onPlay});

  final List<GameInfo> games;
  final void Function(GameInfo game) onPlay;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: const DefaultAppBar(title: 'All Games'),
        body: games.isEmpty
            ? const NoGamesMessage()
            : GridView.builder(
                padding: const EdgeInsets.all(Constants.sidePadding),
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 2,
                  mainAxisSpacing: 16,
                  crossAxisSpacing: 16,
                  childAspectRatio: .78,
                ),
                itemCount: games.length,
                itemBuilder: (context, index) => GameCard(game: games[index], onTap: () => onPlay(games[index])),
              ),
      );
}
