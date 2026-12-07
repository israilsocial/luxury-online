import 'dart:math';

import 'package:flutter/material.dart';

/// Gem colors for line symbols 0..3 and 5. Index 4 is the gold seven.
const List<Color> gemColors = [
  Color(0xff3aa0ff), // sapphire
  Color(0xff2fd27a), // emerald
  Color(0xffe8374f), // ruby
  Color(0xffa05cff), // amethyst
  Color(0xffffc437), // gold seven (text)
  Color(0xffbfeaff), // ice diamond
];

Color _shade(Color c, double amount) {
  final h = HSLColor.fromColor(c);
  return h.withLightness((h.lightness + amount).clamp(0.0, 1.0)).toColor();
}

Path _gemPath(Size s) {
  Offset p(double x, double y) => Offset(s.width * x, s.height * y);
  final pts = [p(.22, .14), p(.78, .14), p(1, .40), p(.5, .95), p(0, .40)];
  return Path()..addPolygon(pts, true);
}

/// Draws one cut gem in the given color. Original vector art.
class GemPainter extends CustomPainter {
  const GemPainter(this.color, {this.sparkle = false});
  final Color color;
  final bool sparkle;

  @override
  void paint(Canvas canvas, Size size) {
    final r = Offset.zero & size;
    final path = _gemPath(size);
    canvas.drawShadow(path, Colors.black, 4, true);
    canvas.drawPath(
      path,
      Paint()
        ..shader = LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [_shade(color, .28), color, _shade(color, -.22)],
        ).createShader(r),
    );
    Offset p(double x, double y) => Offset(size.width * x, size.height * y);
    final facet = Paint()
      ..color = Colors.white.withValues(alpha: .35)
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * .018;
    canvas.drawLine(p(0, .40), p(1, .40), facet);
    canvas.drawLine(p(.22, .14), p(.36, .40), facet);
    canvas.drawLine(p(.78, .14), p(.64, .40), facet);
    canvas.drawLine(p(.36, .40), p(.5, .95), facet);
    canvas.drawLine(p(.64, .40), p(.5, .95), facet);
    canvas.drawPath(
      Path()..addPolygon([p(.28, .2), p(.5, .2), p(.4, .36)], true),
      Paint()..color = Colors.white.withValues(alpha: .45),
    );
    canvas.drawPath(
      path,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = size.width * .025
        ..color = _shade(color, .38).withValues(alpha: .9),
    );
    if (sparkle) paintStar(canvas, p(.78, .22), size.width * .16);
  }

  @override
  bool shouldRepaint(GemPainter old) =>
      old.color != color || old.sparkle != sparkle;
}

/// Four-point star used for glints.
void paintStar(Canvas canvas, Offset c, double r, {double alpha = 1}) {
  final path = Path()
    ..moveTo(c.dx, c.dy - r)
    ..quadraticBezierTo(c.dx, c.dy, c.dx + r, c.dy)
    ..quadraticBezierTo(c.dx, c.dy, c.dx, c.dy + r)
    ..quadraticBezierTo(c.dx, c.dy, c.dx - r, c.dy)
    ..quadraticBezierTo(c.dx, c.dy, c.dx, c.dy - r)
    ..close();
  canvas.drawPath(path, Paint()..color = Colors.white.withValues(alpha: alpha));
}

/// Gold seven symbol.
class SevenPainter extends CustomPainter {
  const SevenPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final tp = TextPainter(
      text: TextSpan(
        text: '7',
        style: TextStyle(
          fontSize: size.height * .95,
          fontWeight: FontWeight.w900,
          fontStyle: FontStyle.italic,
          foreground: Paint()
            ..shader = const LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0xffffe9a3), Color(0xffffb300), Color(0xffc25b00)],
            ).createShader(Offset.zero & size),
          shadows: const [Shadow(blurRadius: 8, color: Color(0xaa000000))],
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();
    tp.paint(
      canvas,
      Offset((size.width - tp.width) / 2, (size.height - tp.height) / 2),
    );
  }

  @override
  bool shouldRepaint(SevenPainter old) => false;
}

/// Burst of glints. [t] runs 0 to 1.
class SparklePainter extends CustomPainter {
  SparklePainter(this.t, {this.count = 28, this.seed = 3});
  final double t;
  final int count;
  final int seed;

  @override
  void paint(Canvas canvas, Size size) {
    final rnd = Random(seed);
    final center = size.center(Offset.zero);
    for (var i = 0; i < count; i++) {
      final angle = rnd.nextDouble() * 2 * pi;
      final speed = .25 + rnd.nextDouble() * .55;
      final r = (4 + rnd.nextDouble() * 8) * (1 - t * .5);
      final d = size.shortestSide * speed * Curves.easeOut.transform(t);
      final pos = center + Offset(cos(angle), sin(angle)) * d;
      paintStar(canvas, pos, r, alpha: (1 - t).clamp(0.0, 1.0));
    }
  }

  @override
  bool shouldRepaint(SparklePainter old) => old.t != t;
}

/// Game icon: ice diamond on a deep blue tile. Also used to render the PNG.
class GlacierIconPainter extends CustomPainter {
  const GlacierIconPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final r = Offset.zero & size;
    final tile = RRect.fromRectAndRadius(r, Radius.circular(size.width * .22));
    canvas.save();
    canvas.clipRRect(tile);
    canvas.drawRect(
      r,
      Paint()
        ..shader = const RadialGradient(
          center: Alignment(0, -.2),
          radius: 1.0,
          colors: [Color(0xff2a4fc4), Color(0xff0c1450), Color(0xff050818)],
          stops: [0, .6, 1],
        ).createShader(r),
    );
    // Frost rays.
    final ray = Paint()..color = Colors.white.withValues(alpha: .06);
    final c = size.center(Offset.zero);
    for (var i = 0; i < 12; i++) {
      final a = i * pi / 6;
      canvas.drawPath(
        Path()
          ..moveTo(c.dx, c.dy)
          ..lineTo(
            c.dx + cos(a - .08) * size.width,
            c.dy + sin(a - .08) * size.width,
          )
          ..lineTo(
            c.dx + cos(a + .08) * size.width,
            c.dy + sin(a + .08) * size.width,
          )
          ..close(),
        ray,
      );
    }
    canvas.restore();

    final gemSize = Size(size.width * .62, size.width * .62);
    canvas.save();
    canvas.translate(
      (size.width - gemSize.width) / 2,
      (size.height - gemSize.height) / 2,
    );
    GemPainter(gemColors[5]).paint(canvas, gemSize);
    canvas.restore();
    paintStar(
      canvas,
      Offset(size.width * .74, size.height * .27),
      size.width * .09,
    );
    paintStar(
      canvas,
      Offset(size.width * .24, size.height * .72),
      size.width * .05,
    );

    canvas.drawRRect(
      tile.deflate(size.width * .012),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = size.width * .024
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [Color(0xffffe9a3), Color(0xffc9861a)],
        ).createShader(r),
    );
  }

  @override
  bool shouldRepaint(GlacierIconPainter old) => false;
}
