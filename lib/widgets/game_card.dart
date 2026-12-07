import 'package:flutter/material.dart';

import '../helper/constants.dart';
import '../helper/game_helper/game_model.dart';

class GameCard extends StatelessWidget {
  const GameCard({super.key, required this.game, required this.onTap, this.width});

  final GameInfo game;
  final VoidCallback onTap;
  final double? width;

  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: 'Play ${game.name}',
        child: GestureDetector(
          onTap: onTap,
          child: SizedBox(
            width: width,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(Constants.smBorderRadius),
                    child: Image.asset(game.coverAsset, fit: BoxFit.cover, width: double.infinity, excludeFromSemantics: true),
                  ),
                ),
                const SizedBox(height: 6),
                Text(game.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: Constants.title.copyWith(fontSize: 13)),
              ],
            ),
          ),
        ),
      );
}
