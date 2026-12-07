import 'package:flutter/material.dart';

import '../helper/constants.dart';

class NoGamesMessage extends StatelessWidget {
  const NoGamesMessage({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.all(Constants.sidePadding),
        child: Center(child: Text(Constants.noGames, textAlign: TextAlign.center)),
      );
}
