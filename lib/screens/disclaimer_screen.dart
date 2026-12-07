import 'package:flutter/material.dart';

import '../helper/constants.dart';
import '../helper/hive_utils.dart';
import '../widgets/default_button.dart';

/// Shown once. The game also asks for a date of birth before play.
class DisclaimerScreen extends StatefulWidget {
  const DisclaimerScreen({super.key});

  @override
  State<DisclaimerScreen> createState() => _DisclaimerScreenState();
}

class _DisclaimerScreenState extends State<DisclaimerScreen> {
  var _adult = false;

  Future<void> _continue() async {
    await HiveUtils.setSession(SessionKey.hasSeenDisclaimer, true);
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: false,
        child: Scaffold(
          body: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(Constants.sidePadding),
              child: Column(
                children: [
                  const Spacer(),
                  Image.asset(Constants.logoAsset, width: 200, semanticLabel: 'Luxury Online'),
                  const SizedBox(height: 28),
                  const Text('18+ only', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 14),
                  const Text(
                    'Luxury Online is a simulated casino for adults. All coins are virtual. Play gives no money or prizes, and results here do not predict real-money gambling.',
                    textAlign: TextAlign.center,
                    style: TextStyle(height: 1.45),
                  ),
                  const SizedBox(height: 20),
                  CheckboxListTile(
                    value: _adult,
                    onChanged: (value) => setState(() => _adult = value ?? false),
                    controlAffinity: ListTileControlAffinity.leading,
                    title: const Text('I am 18 or older and I understand coins have no cash value.'),
                  ),
                  const Spacer(),
                  DefaultButton(label: 'Continue', onPressed: _adult ? _continue : null),
                  const SizedBox(height: 12),
                ],
              ),
            ),
          ),
        ),
      );
}
