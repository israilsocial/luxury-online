// Renders the Glacier Gems icon to assets/icons/glacier_gems.png.
// Run: flutter test tool/make_icon_test.dart
import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter_test/flutter_test.dart';
import 'package:luxury_online/glacier_gems/painters.dart';

void main() {
  test('render icon', () async {
    await TestWidgetsFlutterBinding.ensureInitialized().runAsync(() async {
      const size = 1024.0;
      final recorder = ui.PictureRecorder();
      const GlacierIconPainter().paint(
        ui.Canvas(recorder),
        const ui.Size(size, size),
      );
      final image = await recorder.endRecording().toImage(
        size.toInt(),
        size.toInt(),
      );
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      final file = File('assets/icons/glacier_gems.png');
      file.parent.createSync(recursive: true);
      file.writeAsBytesSync(bytes!.buffer.asUint8List());
    });
    expect(File('assets/icons/glacier_gems.png').existsSync(), isTrue);
  });
}
