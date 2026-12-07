import 'package:flutter/material.dart';

import '../helper/constants.dart';

/// Start screen with the logo and a progress bar.
class LoadingOverlay extends StatelessWidget {
  const LoadingOverlay({super.key, required this.progress});

  final double progress;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: SizedBox(
            width: 300,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Image.asset(Constants.logoAsset, width: 240, semanticLabel: 'Luxury Online'),
                const SizedBox(height: 56),
                LinearProgressIndicator(
                  minHeight: 12,
                  borderRadius: BorderRadius.circular(100),
                  value: progress,
                  backgroundColor: Colors.white24,
                  valueColor: const AlwaysStoppedAnimation<Color>(Constants.gold),
                ),
                const SizedBox(height: 16),
                Text('${(progress * 100).toStringAsFixed(0)}% completed', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
              ],
            ),
          ),
        ),
      );
}
