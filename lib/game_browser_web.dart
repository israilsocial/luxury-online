import 'package:flutter/widgets.dart';
import 'package:web/web.dart' as web;

Widget buildBrowserGame() => HtmlElementView.fromTagName(
  tagName: 'iframe',
  onElementCreated: (element) {
    final frame = element as web.HTMLIFrameElement;
    frame.title = 'Luxury Online guest games';
    frame.src = 'assets/assets/game/index.html';
    frame.style
      ..width = '100%'
      ..height = '100%'
      ..border = '0';
  },
);
