import 'package:flutter/material.dart';

import '../helper/constants.dart';

class DefaultAppBar extends StatelessWidget implements PreferredSizeWidget {
  const DefaultAppBar({super.key, required this.title, this.actions = const []});

  final String title;
  final List<Widget> actions;

  @override
  Size get preferredSize => const Size.fromHeight(kToolbarHeight);

  @override
  Widget build(BuildContext context) => AppBar(
        backgroundColor: Constants.ink,
        centerTitle: true,
        title: Text(title, style: Constants.title),
        actions: actions,
      );
}
