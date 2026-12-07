import 'dart:math';

/// One paid line win.
class LineWin {
  const LineWin(this.line, this.sym, this.payout);
  final int line;
  final int sym;
  final int payout;
}

/// Coins that landed in one Hold and Win respin.
class BonusStep {
  const BonusStep(this.landed, this.respinsLeft);

  /// Cell index to coin value (virtual coins).
  final Map<int, int> landed;
  final int respinsLeft;
}

class GlacierResult {
  const GlacierResult({
    required this.grid,
    required this.coinValues,
    required this.lineWins,
    required this.lineTotal,
    required this.bonusSteps,
    required this.finalCoins,
    required this.bonusTotal,
  });

  /// 9 cells. 0..5 line symbols, [GlacierEngine.coin] for a gem coin.
  final List<int> grid;

  /// Value per cell, 0 when the cell has no coin.
  final List<int> coinValues;
  final List<LineWin> lineWins;
  final int lineTotal;

  /// Empty unless Hold and Win triggered.
  final List<BonusStep> bonusSteps;
  final List<int> finalCoins;
  final int bonusTotal;

  bool get bonusTriggered =>
      bonusSteps.isNotEmpty || finalCoins.any((v) => v > 0) && bonusTotal > 0;
  int get total => lineTotal + bonusTotal;
}

/// Original 3x3 gem game. Five lines plus a Hold and Win bonus.
/// Virtual coins only. No money, no purchases.
class GlacierEngine {
  GlacierEngine({Random? random}) : _random = random ?? Random();
  final Random _random;

  static const int coin = -1;
  static const int cells = 9;
  static const int symbolCount = 6;
  static const int triggerCoins = 6;
  static const int startRespins = 3;

  static const List<List<int>> lines = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 4, 8],
    [6, 4, 2],
  ];

  /// Relative frequency of each line symbol, low to high value.
  static const List<int> weights = [30, 26, 22, 18, 12, 8];

  /// Line pay per symbol, in bets. Scaled by [payScale].
  static const List<double> pays = [0.20, 0.30, 0.50, 0.80, 1.50, 3.00];
  static const double payScale = 16.0;

  /// Chance that a base-game cell is a gem coin.
  static const double coinChance = 0.22;

  /// Chance that an empty cell lands a coin on a respin.
  static const double respinChance = 0.14;

  /// Coin value table: (multiple of bet, weight).
  static const List<(double, int)> coinTable = [
    (0.5, 35),
    (1, 28),
    (2, 18),
    (3, 10),
    (5, 6),
    (10, 2),
    (25, 1),
  ];

  /// Scale on the coin value table, tuned with the simulated return.
  static const double coinScale = 3.5;

  /// Full board multiplies the collected coins.
  static const int fullBoardMultiplier = 2;

  static final int _symTotal = weights.fold(0, (a, b) => a + b);
  static final int _coinTotal = coinTable.fold(0, (a, e) => a + e.$2);

  int _pickSymbol() {
    var roll = _random.nextInt(_symTotal);
    for (var i = 0; i < symbolCount; i++) {
      if (roll < weights[i]) return i;
      roll -= weights[i];
    }
    return 0;
  }

  int _coinValue(int bet) {
    var roll = _random.nextInt(_coinTotal);
    for (final e in coinTable) {
      if (roll < e.$2) return max(1, (e.$1 * coinScale * bet).round());
      roll -= e.$2;
    }
    return bet;
  }

  GlacierResult spin(int bet) {
    final grid = List<int>.filled(cells, 0);
    final values = List<int>.filled(cells, 0);
    for (var i = 0; i < cells; i++) {
      if (_random.nextDouble() < coinChance) {
        grid[i] = coin;
        values[i] = _coinValue(bet);
      } else {
        grid[i] = _pickSymbol();
      }
    }

    final wins = <LineWin>[];
    for (var l = 0; l < lines.length; l++) {
      final s = grid[lines[l][0]];
      if (s != coin && lines[l].every((c) => grid[c] == s)) {
        wins.add(LineWin(l, s, (pays[s] * payScale * bet).round()));
      }
    }
    final lineTotal = wins.fold<int>(0, (a, w) => a + w.payout);

    final coinCount = values.where((v) => v > 0).length;
    if (coinCount < triggerCoins) {
      return GlacierResult(
        grid: grid,
        coinValues: values,
        lineWins: wins,
        lineTotal: lineTotal,
        bonusSteps: const [],
        finalCoins: values,
        bonusTotal: 0,
      );
    }

    final held = List<int>.of(values);
    final steps = <BonusStep>[];
    var respins = startRespins;
    while (respins > 0 && held.any((v) => v == 0)) {
      final landed = <int, int>{};
      for (var i = 0; i < cells; i++) {
        if (held[i] == 0 && _random.nextDouble() < respinChance) {
          landed[i] = _coinValue(bet);
        }
      }
      if (landed.isEmpty) {
        respins--;
      } else {
        landed.forEach((i, v) => held[i] = v);
        respins = startRespins;
      }
      steps.add(BonusStep(landed, respins));
    }
    var bonus = held.fold<int>(0, (a, v) => a + v);
    if (held.every((v) => v > 0)) bonus *= fullBoardMultiplier;
    return GlacierResult(
      grid: grid,
      coinValues: values,
      lineWins: wins,
      lineTotal: lineTotal,
      bonusSteps: steps,
      finalCoins: held,
      bonusTotal: bonus,
    );
  }
}
