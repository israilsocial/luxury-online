import 'package:flutter/material.dart';

import '../helper/constants.dart';

class Disclaimer extends StatelessWidget {
  const Disclaimer({super.key});

  @override
  Widget build(BuildContext context) => const Padding(
        padding: EdgeInsets.fromLTRB(Constants.sidePadding, 28, Constants.sidePadding, 28),
        child: Text(
          'For players 18+ only. Luxury Online is a simulated casino for entertainment. All coins are virtual and have no cash value. '
          'You cannot win money or prizes. Success here does not predict success in real-money gambling.',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 11, color: Colors.white60, height: 1.4),
        ),
      );
}
