import 'package:flutter/material.dart';

import 'models/sesion_usuario.dart';
import 'screens/home_screen.dart';
import 'screens/login_screen.dart';
import 'services/api_client.dart';
import 'services/token_store.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FotoArteApp());
}

class FotoArteApp extends StatefulWidget {
  const FotoArteApp({super.key});

  @override
  State<FotoArteApp> createState() => _FotoArteAppState();
}

class _FotoArteAppState extends State<FotoArteApp> {
  SesionUsuario? _usuario;
  bool _cargando = true;

  @override
  void initState() {
    super.initState();
    _restaurarSesion();
  }

  Future<void> _restaurarSesion() async {
    final token = await TokenStore().read();
    if (token != null && token.isNotEmpty) {
      try {
        final permisos = await ApiClient().permisos();
        _usuario = SesionUsuario(
          token: token,
          nombre: permisos['nombre']?.toString() ?? 'Usuario',
          rol: permisos['rol']?.toString().toLowerCase() ?? '',
          email: permisos['email']?.toString() ?? '',
        );
      } catch (_) {
        await TokenStore().clear();
      }
    }
    if (mounted) setState(() => _cargando = false);
  }

  void _salir() => setState(() => _usuario = null);

  @override
  Widget build(BuildContext context) {
    const gold = Color(0xFFD9B032);
    return MaterialApp(
      title: 'Foto Arte',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: ColorScheme.fromSeed(seedColor: gold, surface: const Color(0xFFFAF9F6)),
        scaffoldBackgroundColor: const Color(0xFFFAF9F6),
        appBarTheme: const AppBarTheme(backgroundColor: Color(0xFFFAF9F6)),
        cardTheme: CardThemeData(
          color: Colors.white,
          elevation: 0,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: const BorderSide(color: Color(0xFFE8E5DC)),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
        ),
      ),
      home: _cargando
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : _usuario == null
              ? LoginScreen(onLogin: (session) => setState(() => _usuario = session))
              : HomeScreen(usuario: _usuario!, onSalir: _salir),
    );
  }
}
