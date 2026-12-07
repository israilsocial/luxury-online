import 'package:hive/hive.dart';
import 'package:path_provider/path_provider.dart';

enum SessionKey { hasSeenDisclaimer, installReferrer }

class HiveUtils {
  static const _boxName = 'session';
  static Box<dynamic>? _box;

  static Future<void> init() async {
    final directory = await getApplicationSupportDirectory();
    Hive.init(directory.path);
    _box = await Hive.openBox<dynamic>(_boxName);
  }

  static T getSession<T>(SessionKey key, {required T defaultValue}) {
    final value = _box?.get(key.name);
    return value is T ? value : defaultValue;
  }

  static Future<void> setSession(SessionKey key, Object value) async {
    await _box?.put(key.name, value);
  }
}
