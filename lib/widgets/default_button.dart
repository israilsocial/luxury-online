import 'package:flutter/material.dart';

import '../helper/constants.dart';

class DefaultButton extends StatelessWidget {
  const DefaultButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null;
    return Opacity(
      opacity: enabled ? 1 : .45,
      child: Material(
        color: Colors.transparent,
        child: Ink(
          decoration: BoxDecoration(gradient: Constants.heroButtonGradient, borderRadius: BorderRadius.circular(Constants.smBorderRadius)),
          child: InkWell(
            borderRadius: BorderRadius.circular(Constants.smBorderRadius),
            onTap: onPressed,
            child: Container(
              constraints: const BoxConstraints(minHeight: 52, minWidth: 160),
              alignment: Alignment.center,
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Text(label, style: const TextStyle(color: Constants.ink, fontSize: 16, fontWeight: FontWeight.w800)),
            ),
          ),
        ),
      ),
    );
  }
}
