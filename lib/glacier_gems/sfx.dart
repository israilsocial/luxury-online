import 'dart:math';
import 'dart:typed_data';

import 'package:audioplayers/audioplayers.dart';

enum SfxKind {
  spinStart,
  reelStop,
  winSmall,
  winBig,
  coinLand,
  bonusTrigger,
  bonusCollect,
}

/// Sound effects built in code. No audio files, no third-party samples.
class Sfx {
  Sfx({this.enabled = true});

  /// A player that never makes sound. For tests.
  Sfx.silent() : enabled = false;

  bool enabled;
  final Map<SfxKind, Uint8List> _cache = {};

  Future<void> play(SfxKind kind) async {
    if (!enabled) return;
    try {
      final bytes = _cache.putIfAbsent(kind, () => synth(kind));
      final player = AudioPlayer();
      player.onPlayerComplete.first.then((_) => player.dispose());
      await player.play(BytesSource(bytes, mimeType: 'audio/wav'), volume: .7);
    } catch (_) {
      // Audio is optional. A missing plugin or device must not stop the game.
    }
  }

  static const int sampleRate = 22050;

  /// Builds the WAV bytes for one effect.
  static Uint8List synth(SfxKind kind) {
    switch (kind) {
      case SfxKind.spinStart:
        return _wav(_sweep(220, 660, .28, decay: 2.5));
      case SfxKind.reelStop:
        return _wav(
          _mix([_tone(95, .14, decay: 18), _noise(.03, decay: 60, gain: .5)]),
        );
      case SfxKind.winSmall:
        return _wav(
          _seq([_tone(880, .16, decay: 7), _tone(1320, .26, decay: 6)]),
        );
      case SfxKind.winBig:
        return _wav(
          _seq([
            for (final f in [523.25, 659.25, 783.99, 1046.5])
              _mix([
                _tone(f, .16, decay: 5),
                _tone(f * 2, .16, decay: 8, gain: .3),
              ]),
            _mix([_tone(1046.5, .5, decay: 3), _tone(1318.5, .5, decay: 3)]),
          ]),
        );
      case SfxKind.coinLand:
        return _wav(
          _mix([
            _tone(1760, .12, decay: 14),
            _tone(2349, .18, decay: 10, gain: .5),
          ]),
        );
      case SfxKind.bonusTrigger:
        return _wav(
          _mix([
            _sweep(180, 1200, .9, decay: .3),
            _tone(1568, .9, decay: 2, gain: .25),
          ]),
        );
      case SfxKind.bonusCollect:
        return _wav(
          _seq([
            for (final f in [659.25, 783.99, 987.77, 1318.5, 1567.98])
              _tone(f, .1, decay: 6),
            _tone(2093, .45, decay: 3),
          ]),
        );
    }
  }

  static List<double> _tone(
    double hz,
    double sec, {
    double decay = 6,
    double gain = 1,
  }) {
    final n = (sec * sampleRate).round();
    return List<double>.generate(n, (i) {
      final t = i / sampleRate;
      final attack = min(1.0, i / 120);
      return sin(2 * pi * hz * t) * exp(-decay * t) * attack * gain;
    });
  }

  static List<double> _sweep(
    double from,
    double to,
    double sec, {
    double decay = 2,
  }) {
    final n = (sec * sampleRate).round();
    var phase = 0.0;
    return List<double>.generate(n, (i) {
      final t = i / n;
      phase += 2 * pi * (from + (to - from) * t) / sampleRate;
      return sin(phase) * exp(-decay * t) * min(1.0, i / 120);
    });
  }

  static List<double> _noise(double sec, {double decay = 40, double gain = 1}) {
    final rnd = Random(5);
    final n = (sec * sampleRate).round();
    return List<double>.generate(n, (i) {
      final t = i / sampleRate;
      return (rnd.nextDouble() * 2 - 1) * exp(-decay * t) * gain;
    });
  }

  static List<double> _mix(List<List<double>> parts) {
    final len = parts.fold<int>(0, (a, p) => max(a, p.length));
    return List<double>.generate(len, (i) {
      var s = 0.0;
      for (final p in parts) {
        if (i < p.length) s += p[i];
      }
      return s / parts.length * 1.4;
    });
  }

  static List<double> _seq(List<List<double>> parts) => [
    for (final p in parts) ...p,
  ];

  static Uint8List _wav(List<double> samples) {
    final dataLen = samples.length * 2;
    final b = ByteData(44 + dataLen);
    void str(int o, String s) {
      for (var i = 0; i < s.length; i++) {
        b.setUint8(o + i, s.codeUnitAt(i));
      }
    }

    str(0, 'RIFF');
    b.setUint32(4, 36 + dataLen, Endian.little);
    str(8, 'WAVE');
    str(12, 'fmt ');
    b.setUint32(16, 16, Endian.little);
    b.setUint16(20, 1, Endian.little);
    b.setUint16(22, 1, Endian.little);
    b.setUint32(24, sampleRate, Endian.little);
    b.setUint32(28, sampleRate * 2, Endian.little);
    b.setUint16(32, 2, Endian.little);
    b.setUint16(34, 16, Endian.little);
    str(36, 'data');
    b.setUint32(40, dataLen, Endian.little);
    for (var i = 0; i < samples.length; i++) {
      final v = (samples[i].clamp(-1.0, 1.0) * 32767).round();
      b.setInt16(44 + i * 2, v, Endian.little);
    }
    return b.buffer.asUint8List();
  }
}
