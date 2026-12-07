import 'package:flutter/material.dart';

import '../helper/constants.dart';

class SectionHeader extends StatelessWidget {
  const SectionHeader({super.key, required this.headingName, this.onSeeAll});

  final String headingName;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(Constants.sidePadding, 24, Constants.sidePadding, 10),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Semantics(header: true, child: Text(headingName, style: Constants.title)),
            if (onSeeAll != null) TextButton(onPressed: onSeeAll, child: const Text('See all')),
          ],
        ),
      );
}
