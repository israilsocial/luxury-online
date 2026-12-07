import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';

import '../game_location.dart';
import '../helper/constants.dart';

class WebviewGame extends StatefulWidget {
  const WebviewGame({super.key, this.startRoute});

  /// Hash route to open inside the game, for example `game` or `game-3`. Null opens the game's own lobby.
  final String? startRoute;

  @override
  State<WebviewGame> createState() => _WebviewGameState();
}

class _WebviewGameState extends State<WebviewGame> with WidgetsBindingObserver {
  var _location = const GameLocation(null);
  WebViewController? _controller;
  Timer? _timeout;
  var _route = 'home';
  var _loading = true;
  var _foreground = true;
  var _sheetOpen = false;
  var _startApplied = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(_loadConfiguredGame());
  }

  Future<void> _loadConfiguredGame() async {
    try {
      const override = String.fromEnvironment('GAME_URL');
      final location = override.isEmpty
          ? GameLocation.fromJson(
              await rootBundle.loadString(GameLocation.configAsset),
            )
          : GameLocation.fromBuild(override);
      if (!mounted) return;
      _location = location;
      await _load();
    } on FormatException {
      _configurationError();
    } on FlutterError {
      _configurationError();
    }
  }

  void _configurationError() {
    if (!mounted) return;
    setState(() {
      _error = 'The game source configuration could not be read.';
      _loading = false;
    });
  }

  Future<void> _load({bool offline = false}) async {
    _timeout?.cancel();
    if (!mounted) return;
    final location = offline ? const GameLocation(null) : _location;
    final previous = _controller;
    if (previous != null) await _signal(previous, false);
    if (!mounted) return;
    final controller = WebViewController(
      onPermissionRequest: (request) => unawaited(request.deny()),
    );
    setState(() {
      _controller = controller;
      _route = 'home';
      _startApplied = false;
      _error = null;
      _loading = true;
    });
    _timeout = Timer(const Duration(seconds: 18), () {
      _fail(controller, 'The game took too long to load.');
    });
    try {
      await controller.setBackgroundColor(Constants.ink);
      await controller.setJavaScriptMode(JavaScriptMode.unrestricted);
      await controller.setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (request) =>
              request.isMainFrame && location.permits(request.url)
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onUrlChange: (change) {
            final url = change.url;
            if (!mounted ||
                _controller != controller ||
                url == null ||
                !location.permits(url)) {
              return;
            }
            final fragment = Uri.parse(url).fragment;
            final next = fragment.isEmpty ? 'home' : fragment;
            setState(() => _route = next);
            // The game's own lobby is the native lobby when a game was opened from it.
            if (_startApplied && next == 'home' && widget.startRoute != null) {
              if (ModalRoute.of(context)?.isCurrent ?? false) Navigator.of(context).pop();
            }
          },
          onPageFinished: (url) async {
            if (!location.permits(url) ||
                !mounted ||
                _controller != controller ||
                _error != null) {
              return;
            }
            try {
              final ready = await controller.runJavaScriptReturningResult(
                "Boolean(document.body && (!document.querySelector('#screen') || document.querySelector('#screen > *')))",
              );
              if (ready != true && ready != 'true' && ready != 1) return;
              if (!mounted || _controller != controller || _error != null) {
                return;
              }
              await controller.runJavaScript(
                "document.documentElement.classList.add('native-shell')",
              );
              // WebGL is the default on phones. The game returns to Canvas 2D by itself if WebGL fails.
              if (const bool.fromEnvironment('LUXURY_PIXI_PROTOTYPE', defaultValue: true)) {
                await controller.runJavaScript(
                  "window.dispatchEvent(new Event('luxury-pixi-preview'))",
                );
              }
              final start = widget.startRoute;
              if (!_startApplied && start != null && RegExp(r'^game(-[1-8])?$').hasMatch(start)) {
                _startApplied = true;
                await controller.runJavaScript("location.hash = '#$start'");
              }
              if (!mounted || _controller != controller) return;
              _timeout?.cancel();
              setState(() => _loading = false);
              await _signal(controller, _foreground && !_sheetOpen);
            } on PlatformException {
              _fail(controller, 'The game could not start.');
            }
          },
          onWebResourceError: (error) {
            if (error.isForMainFrame == true) {
              _fail(
                controller,
                'The game could not load. Check your connection and try again.',
              );
            }
          },
          onHttpError: (error) {
            final url = error.request?.uri;
            if (url != null && location.permits(url.toString())) {
              _fail(controller, 'The game server returned an error.');
            }
          },
          onSslAuthError: (error) {
            unawaited(error.cancel());
            _fail(
              controller,
              'The game could not establish a secure connection.',
            );
          },
        ),
      );
      if (location.remote case final url?) {
        await controller.loadRequest(url);
      } else {
        await controller.loadFlutterAsset(GameLocation.asset);
      }
    } on PlatformException {
      _fail(controller, 'The game could not open.');
    }
  }

  void _fail(WebViewController controller, String message) {
    if (!mounted || _controller != controller) return;
    _timeout?.cancel();
    setState(() {
      _error = message;
      _loading = false;
    });
  }

  Future<void> _signal(WebViewController controller, bool resumed) async {
    try {
      final event = resumed ? 'luxury-resume' : 'luxury-pause';
      await controller.runJavaScript(
        "window.dispatchEvent(new Event('$event'))",
      );
    } on PlatformException {
      // A WebView that is changing pages may not have a document yet.
    }
  }

  Future<void> _goTo({required bool settings}) async {
    final controller = _controller;
    if (_loading || _error != null || controller == null) return;
    try {
      await controller.runJavaScript(
        settings ? "location.hash = 'settings'" : "location.hash = 'home'",
      );
    } on PlatformException {
      _fail(controller, 'The game could not navigate.');
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _foreground = state == AppLifecycleState.resumed;
    final controller = _controller;
    if (!_loading && _error == null && controller != null) {
      unawaited(_signal(controller, _foreground && !_sheetOpen));
    }
  }

  Future<void> _showControls() async {
    final controller = _controller;
    if (controller == null || _sheetOpen || _loading || _error != null) return;
    _sheetOpen = true;
    await _signal(controller, false);
    if (!mounted) return;
    final settings = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.play_arrow),
              title: const Text('Resume'),
              onTap: () => Navigator.pop(context),
            ),
            ListTile(
              leading: const Icon(Icons.settings),
              title: const Text('Open game settings'),
              onTap: () => Navigator.pop(context, true),
            ),
            ListTile(
              leading: const Icon(Icons.home_outlined),
              title: const Text('Return to lobby'),
              onTap: () => Navigator.pop(context, false),
            ),
          ],
        ),
      ),
    );
    _sheetOpen = false;
    if (!mounted) return;
    if (settings != null) await _goTo(settings: settings);
    if (_controller == controller && _foreground) {
      await _signal(controller, true);
    }
  }

  @override
  void dispose() {
    _timeout?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ready = !_loading && _error == null;
    final canGoHome = ready && _route != 'home';
    final controller = _controller;
    final error = _error;
    return PopScope(
      canPop: !canGoHome,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop && canGoHome) unawaited(_goTo(settings: false));
      },
      child: Scaffold(
        body: SafeArea(
          child: Column(
            children: [
              Expanded(
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (controller != null)
                      Offstage(
                        offstage: !ready,
                        child: WebViewWidget(
                          key: ObjectKey(controller),
                          controller: controller,
                        ),
                      ),
                    if (ready &&
                        _route != 'home' &&
                        _route != 'classic' &&
                        _route != 'game' &&
                        !RegExp(r'^game-[1-8]$').hasMatch(_route) &&
                        !_route.startsWith('preview-'))
                      Positioned(
                        right: 8,
                        top: 6,
                        child: IconButton(
                          onPressed: _showControls,
                          icon: const Icon(Icons.settings_outlined),
                          tooltip: 'App controls',
                        ),
                      ),
                    if (_loading) const _LoadingScreen(),
                    if (error != null)
                      Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Image.asset(
                                'assets/game/assets/loading-logo.webp',
                                width: 192,
                                semanticLabel: 'Luxury Online',
                              ),
                              const SizedBox(height: 24),
                              Text(error, textAlign: TextAlign.center),
                              const SizedBox(height: 16),
                              if (_location.remote != null)
                                FilledButton(
                                  onPressed: _load,
                                  child: const Text('Retry'),
                                ),
                              TextButton(
                                onPressed: () =>
                                    unawaited(_load(offline: true)),
                                child: const Text('Open bundled game'),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _LoadingScreen extends StatelessWidget {
  const _LoadingScreen();

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: const BoxDecoration(
        gradient: RadialGradient(
          center: Alignment(0, -.25),
          colors: [Color(0xff32274e), Color(0xff08091b)],
        ),
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          Align(
            alignment: const Alignment(0, -.22),
            child: FractionallySizedBox(
              widthFactor: .68,
              child: Image.asset(
                'assets/game/assets/loading-logo.webp',
                fit: BoxFit.contain,
                semanticLabel: 'Luxury Online',
              ),
            ),
          ),
          Align(
            alignment: const Alignment(0, .31),
            child: FractionallySizedBox(
              widthFactor: .89,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  DecoratedBox(
                    decoration: BoxDecoration(
                      border: Border.all(color: const Color(0xffffc437)),
                      borderRadius: BorderRadius.circular(24),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(4),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(20),
                        child: const LinearProgressIndicator(
                          minHeight: 14,
                          color: Color(0xffffbd27),
                          backgroundColor: Color(0xff050811),
                          semanticsLabel: 'Loading Luxury Online',
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  const Text('Loading, please wait…'),
                ],
              ),
            ),
          ),
          const Align(
            alignment: Alignment.bottomCenter,
            child: Padding(
              padding: EdgeInsets.fromLTRB(14, 8, 14, 14),
              child: Text(
                'For players 18+ only · No real money rewards',
                textAlign: TextAlign.center,
                style: TextStyle(color: Color(0xffe9b262), fontSize: 11),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
