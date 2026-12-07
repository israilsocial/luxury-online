import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';

import 'engine.dart';
import 'painters.dart';
import 'sfx.dart';

const _iconAsset = 'assets/icons/glacier_gems.png';
const _gold = Color(0xffffc437);
const _ink = Color(0xff070a1f);

/// Glacier Gems: original 3x3 game with a Hold and Win bonus.
/// Virtual coins only. Shows its own loading screen first.
class GlacierGemsScreen extends StatefulWidget {
  const GlacierGemsScreen({
    super.key,
    this.engine,
    this.sfx,
    this.loadingTime = const Duration(milliseconds: 1800),
    this.speed = 1.0,
  });

  final GlacierEngine? engine;
  final Sfx? sfx;
  final Duration loadingTime;

  /// Animation speed. Above 1 is faster. Tests use a high value.
  final double speed;

  @override
  State<GlacierGemsScreen> createState() => _GlacierGemsScreenState();
}

class _GlacierGemsScreenState extends State<GlacierGemsScreen>
    with TickerProviderStateMixin {
  static const bets = [10, 25, 50, 100];
  static const startCoins = 1000;

  late final GlacierEngine _engine = widget.engine ?? GlacierEngine();
  late final Sfx _sfx = widget.sfx ?? Sfx();
  final _rnd = Random();

  late final AnimationController _loadCtl = AnimationController(
    vsync: this,
    duration: widget.loadingTime,
  );
  late final AnimationController _sparkCtl = AnimationController(
    vsync: this,
    duration: _ms(900),
  );
  late final AnimationController _shakeCtl = AnimationController(
    vsync: this,
    duration: _ms(600),
  );

  var _loaded = false;
  var _coins = startCoins;
  var _betIndex = 1;
  var _spinning = false;
  var _gen = 0;
  var _winKey = 0;
  var _winTarget = 0;
  var _message = 'Match 3 gems on a line. 6 gem coins start Hold and Win.';
  var _bonusMode = false;
  var _respins = 0;
  Timer? _ticker;
  List<int> _shown = List<int>.filled(GlacierEngine.cells, 0);
  List<int> _values = List<int>.filled(GlacierEngine.cells, 0);
  Set<int> _winCells = {};
  final _spinningCols = <int>{};

  int get _bet => bets[_betIndex];

  Duration _ms(int v) =>
      Duration(milliseconds: max(1, (v / widget.speed).round()));

  Future<void> _wait(int ms) => Future<void>.delayed(_ms(ms));

  @override
  void initState() {
    super.initState();
    _shown = List<int>.generate(GlacierEngine.cells, (_) => _rnd.nextInt(6));
    _loadCtl.forward().then((_) {
      if (mounted) setState(() => _loaded = true);
    });
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    precacheImage(const AssetImage(_iconAsset), context).catchError((_) {});
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _loadCtl.dispose();
    _sparkCtl.dispose();
    _shakeCtl.dispose();
    super.dispose();
  }

  void _burst() {
    _sparkCtl.forward(from: 0);
  }

  Future<void> _spin() async {
    if (_spinning || _coins < _bet) return;
    final bet = _bet;
    final result = _engine.spin(bet);
    final cols = [0, 1, 2];
    setState(() {
      _spinning = true;
      _coins -= bet;
      _winCells = {};
      _winTarget = 0;
      _bonusMode = false;
      _message = 'Spinning...';
      _spinningCols
        ..clear()
        ..addAll(cols);
      _values = List<int>.filled(GlacierEngine.cells, 0);
    });
    unawaited(_sfx.play(SfxKind.spinStart));
    _ticker?.cancel();
    _ticker = Timer.periodic(_ms(70), (_) {
      if (!mounted) return;
      setState(() {
        for (final c in _spinningCols) {
          for (var r = 0; r < 3; r++) {
            _shown[r * 3 + c] = _rnd.nextInt(6);
          }
        }
        _gen++;
      });
    });

    for (final c in cols) {
      await _wait(c == 0 ? 700 : 350);
      if (!mounted) return;
      setState(() {
        _spinningCols.remove(c);
        for (var r = 0; r < 3; r++) {
          final i = r * 3 + c;
          final g = result.grid[i];
          _shown[i] = g;
          _values[i] = result.coinValues[i];
        }
        _gen++;
      });
      unawaited(
        _sfx.play(
          result.coinValues.any((v) => v > 0) &&
                  [
                    for (var r = 0; r < 3; r++) result.coinValues[r * 3 + c],
                  ].any((v) => v > 0)
              ? SfxKind.coinLand
              : SfxKind.reelStop,
        ),
      );
    }
    _ticker?.cancel();

    var won = 0;
    if (result.lineWins.isNotEmpty) {
      final cells = <int>{
        for (final w in result.lineWins) ...GlacierEngine.lines[w.line],
      };
      won = result.lineTotal;
      setState(() {
        _winCells = cells;
        _winTarget = won;
        _winKey++;
        _message = 'Line win! ${result.lineWins.length} line(s)';
      });
      _burst();
      unawaited(_sfx.play(won >= bet * 8 ? SfxKind.winBig : SfxKind.winSmall));
      await _wait(1300);
      if (!mounted) return;
    }

    if (result.bonusSteps.isNotEmpty || result.bonusTotal > 0) {
      await _playBonus(result);
      if (!mounted) return;
      won += result.bonusTotal;
    }

    setState(() {
      _coins += won;
      _winCells = {};
      _bonusMode = false;
      _spinning = false;
      _message = won > 0 ? 'You won $won virtual coins!' : 'No win. Try again.';
      _winTarget = won;
      _winKey++;
    });
  }

  Future<void> _playBonus(GlacierResult r) async {
    setState(() {
      _bonusMode = true;
      _respins = GlacierEngine.startRespins;
      _winCells = {};
      _message = 'HOLD AND WIN! Coins stay. 3 respins.';
    });
    unawaited(_sfx.play(SfxKind.bonusTrigger));
    _shakeCtl.forward(from: 0);
    _burst();
    await _wait(1400);
    for (final step in r.bonusSteps) {
      if (!mounted) return;
      await _wait(650);
      if (!mounted) return;
      setState(() {
        step.landed.forEach((i, v) {
          _shown[i] = GlacierEngine.coin;
          _values[i] = v;
        });
        _respins = step.respinsLeft;
        _gen++;
        _message = step.landed.isEmpty
            ? 'No coin. Respins left: ${step.respinsLeft}'
            : 'Coin! Respins reset to ${step.respinsLeft}';
      });
      if (step.landed.isNotEmpty) {
        unawaited(_sfx.play(SfxKind.coinLand));
        _burst();
      }
    }
    await _wait(500);
    if (!mounted) return;
    final full = r.finalCoins.every((v) => v > 0);
    setState(() {
      _message = full
          ? 'FULL BOARD! x${GlacierEngine.fullBoardMultiplier} bonus: ${r.bonusTotal}'
          : 'Bonus total: ${r.bonusTotal}';
      _winTarget = r.bonusTotal;
      _winKey++;
    });
    unawaited(_sfx.play(SfxKind.bonusCollect));
    _shakeCtl.forward(from: 0);
    _burst();
    await _wait(1500);
  }

  Widget _symbol(int sym, int value, int i) {
    if (sym == GlacierEngine.coin) {
      return TweenAnimationBuilder<double>(
        key: ValueKey('coin-$i-$value'),
        tween: Tween(begin: .5, end: 1),
        duration: _ms(320),
        curve: Curves.elasticOut,
        builder: (_, s, child) => Transform.scale(scale: s, child: child),
        child: Container(
          margin: const EdgeInsets.all(10),
          alignment: Alignment.center,
          decoration: const BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(
              colors: [Color(0xffffe9a3), Color(0xffffb300), Color(0xffa85a00)],
            ),
            boxShadow: [BoxShadow(color: Color(0x99ffc437), blurRadius: 12)],
          ),
          child: FittedBox(
            child: Padding(
              padding: const EdgeInsets.all(6),
              child: Text(
                '$value',
                style: const TextStyle(
                  fontWeight: FontWeight.w900,
                  color: Color(0xff3a1c00),
                ),
              ),
            ),
          ),
        ),
      );
    }
    final painter = sym == 4
        ? const SevenPainter() as CustomPainter
        : GemPainter(gemColors[sym], sparkle: sym == 5);
    return Padding(
      padding: const EdgeInsets.all(10),
      child: CustomPaint(painter: painter, size: Size.infinite),
    );
  }

  Widget _cell(int i) {
    final sym = _shown[i];
    final isCoin = sym == GlacierEngine.coin;
    final lit = _winCells.contains(i);
    final dim = _bonusMode && !isCoin;
    final spinningCol = _spinningCols.contains(i % 3);
    return AnimatedContainer(
      duration: _ms(200),
      margin: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: lit ? _gold.withValues(alpha: .28) : const Color(0xff10163f),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: lit ? _gold : const Color(0xff2b3578),
          width: lit ? 2.5 : 1,
        ),
        boxShadow: lit
            ? const [BoxShadow(color: Color(0x99ffc437), blurRadius: 14)]
            : null,
      ),
      child: Opacity(
        opacity: dim ? .25 : 1,
        child: Transform.translate(
          offset: spinningCol ? Offset(0, (_gen.isEven ? -3 : 3)) : Offset.zero,
          child: _symbol(sym, _values[i], i),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return GlacierLoadingScreen(progress: _loadCtl);
    }
    final broke = _coins < bets.first;
    return Scaffold(
      body: DecoratedBox(
        decoration: BoxDecoration(
          gradient: RadialGradient(
            center: const Alignment(0, -.3),
            radius: 1.2,
            colors: _bonusMode
                ? const [Color(0xff4a2a00), _ink]
                : const [Color(0xff1a2a8a), _ink],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: AnimatedBuilder(
                animation: _shakeCtl,
                builder: (_, child) {
                  final t = _shakeCtl.value;
                  return Transform.translate(
                    offset: Offset(sin(t * 50) * 7 * (1 - t), 0),
                    child: child,
                  );
                },
                child: SingleChildScrollView(
                  child: Column(
                    children: [
                      Padding(
                        padding: const EdgeInsets.fromLTRB(4, 4, 16, 0),
                        child: Row(
                          children: [
                            IconButton(
                              tooltip: 'Back to lobby',
                              onPressed: _spinning
                                  ? null
                                  : () => Navigator.of(context).pop(),
                              icon: const Icon(Icons.arrow_back),
                            ),
                            Image.asset(_iconAsset, width: 30, height: 30),
                            const SizedBox(width: 8),
                            const Expanded(
                              child: Text(
                                'GLACIER GEMS',
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 1,
                                ),
                              ),
                            ),
                            IconButton(
                              tooltip: _sfx.enabled ? 'Mute' : 'Unmute',
                              onPressed: () =>
                                  setState(() => _sfx.enabled = !_sfx.enabled),
                              icon: Icon(
                                _sfx.enabled
                                    ? Icons.volume_up
                                    : Icons.volume_off,
                              ),
                            ),
                            Text(
                              '$_coins',
                              key: const Key('gg_coins'),
                              style: const TextStyle(
                                color: _gold,
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: AspectRatio(
                          aspectRatio: 1,
                          child: Stack(
                            children: [
                              Container(
                                padding: const EdgeInsets.all(6),
                                decoration: BoxDecoration(
                                  color: const Color(0xff0a0f33),
                                  borderRadius: BorderRadius.circular(18),
                                  border: Border.all(color: _gold, width: 2),
                                  boxShadow: [
                                    BoxShadow(
                                      color: _gold.withValues(
                                        alpha: _bonusMode ? .6 : .25,
                                      ),
                                      blurRadius: _bonusMode ? 28 : 14,
                                    ),
                                  ],
                                ),
                                child: GridView.count(
                                  crossAxisCount: 3,
                                  physics: const NeverScrollableScrollPhysics(),
                                  children: [
                                    for (
                                      var i = 0;
                                      i < GlacierEngine.cells;
                                      i++
                                    )
                                      _cell(i),
                                  ],
                                ),
                              ),
                              Positioned.fill(
                                child: IgnorePointer(
                                  child: AnimatedBuilder(
                                    animation: _sparkCtl,
                                    builder: (_, _) => _sparkCtl.isAnimating
                                        ? CustomPaint(
                                            painter: SparklePainter(
                                              _sparkCtl.value,
                                              seed: _winKey + _gen,
                                            ),
                                          )
                                        : const SizedBox.shrink(),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_bonusMode)
                        Text(
                          'Respins left: $_respins',
                          style: const TextStyle(
                            color: _gold,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        child: Text(
                          _message,
                          key: const Key('gg_message'),
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: Colors.white70),
                        ),
                      ),
                      TweenAnimationBuilder<double>(
                        key: ValueKey(_winKey),
                        tween: Tween(begin: 0, end: _winTarget.toDouble()),
                        duration: _ms(700),
                        builder: (_, v, _) => Text(
                          _winTarget > 0 ? 'WIN ${v.round()}' : ' ',
                          style: const TextStyle(
                            color: _gold,
                            fontSize: 26,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          IconButton.filledTonal(
                            onPressed: _spinning || _betIndex == 0
                                ? null
                                : () => setState(() => _betIndex--),
                            icon: const Icon(Icons.remove),
                          ),
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: Text(
                              'BET $_bet',
                              key: const Key('gg_bet'),
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          IconButton.filledTonal(
                            onPressed: _spinning || _betIndex == bets.length - 1
                                ? null
                                : () => setState(() => _betIndex++),
                            icon: const Icon(Icons.add),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      if (broke && !_spinning)
                        FilledButton(
                          onPressed: () => setState(() => _coins = startCoins),
                          child: const Text('FREE VIRTUAL REFILL'),
                        )
                      else
                        SizedBox(
                          width: 180,
                          height: 52,
                          child: FilledButton(
                            key: const Key('gg_spin'),
                            onPressed: _spinning || _coins < _bet
                                ? null
                                : _spin,
                            child: const Text(
                              'SPIN',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                          ),
                        ),
                      const Padding(
                        padding: EdgeInsets.fromLTRB(20, 16, 20, 12),
                        child: Text(
                          'For players 18+ only. Entertainment only. Virtual '
                          'coins have no cash value. No real money gambling '
                          'and no real prizes.',
                          textAlign: TextAlign.center,
                          style: TextStyle(color: Colors.white54, fontSize: 11),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Game loading screen. [progress] drives the bar from 0 to 1.
class GlacierLoadingScreen extends StatelessWidget {
  const GlacierLoadingScreen({super.key, required this.progress});
  final Animation<double> progress;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: RadialGradient(
            center: Alignment(0, -.3),
            radius: 1.1,
            colors: [Color(0xff1a2a8a), _ink],
          ),
        ),
        child: SafeArea(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 32),
            child: Column(
              children: [
                const Spacer(flex: 3),
                ClipRRect(
                  borderRadius: BorderRadius.circular(36),
                  child: Image.asset(
                    _iconAsset,
                    width: 168,
                    height: 168,
                    semanticLabel: 'Glacier Gems icon',
                  ),
                ),
                const SizedBox(height: 24),
                const Text(
                  'GLACIER GEMS',
                  style: TextStyle(
                    fontSize: 28,
                    fontWeight: FontWeight.w900,
                    letterSpacing: 2,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'HOLD AND WIN 3x3',
                  style: TextStyle(color: _gold, letterSpacing: 3),
                ),
                const Spacer(flex: 2),
                AnimatedBuilder(
                  animation: progress,
                  builder: (_, _) => Column(
                    children: [
                      DecoratedBox(
                        decoration: BoxDecoration(
                          border: Border.all(color: _gold),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(3),
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(16),
                            child: LinearProgressIndicator(
                              value: progress.value,
                              minHeight: 12,
                              color: _gold,
                              backgroundColor: _ink,
                              semanticsLabel: 'Loading Glacier Gems',
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        'Loading ${(progress.value * 100).round()}%',
                        style: const TextStyle(color: Colors.white70),
                      ),
                    ],
                  ),
                ),
                const Spacer(),
                const Padding(
                  padding: EdgeInsets.only(bottom: 14),
                  child: Text(
                    'For players 18+ only · No real money rewards',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: Color(0xffe9b262), fontSize: 11),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
