import 'package:flutter/material.dart';

import '../models/sesion_usuario.dart';
import '../services/api_client.dart';
import '../widgets/error_dialog.dart';
import '../widgets/logo_fotoarte.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({required this.onLogin, super.key});

  final ValueChanged<SesionUsuario> onLogin;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _usuario = TextEditingController();
  final _password = TextEditingController();
  final _api = ApiClient();
  bool _cargando = false;
  bool _mostrarClave = false;
  bool _recordarme = false;

  @override
  void dispose() {
    _usuario.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _entrar() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _cargando = true);
    try {
      _api.establecerRecordarme(_recordarme);
      final session = await _api.login(_usuario.text.trim(), _password.text);
      widget.onLogin(session);
    } catch (error) {
      if (mounted) await ErrorDialog.show(context, error);
    } finally {
      if (mounted) setState(() => _cargando = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Card(
                child: Padding(
                  padding: const EdgeInsets.all(24),
                  child: Form(
                    key: _formKey,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const LogoFotoArte(width: 180),
                        const SizedBox(height: 20),
                        Text('Bienvenido', style: Theme.of(context).textTheme.headlineSmall),
                        const SizedBox(height: 8),
                        const Text('Inicia sesión para continuar'),
                        const SizedBox(height: 24),
                        TextFormField(
                          controller: _usuario,
                          textInputAction: TextInputAction.next,
                          autofillHints: const [AutofillHints.username],
                          decoration: const InputDecoration(labelText: 'Usuario o correo', prefixIcon: Icon(Icons.person_outline)),
                          validator: (value) => value == null || value.trim().isEmpty ? 'Ingresa tu usuario o correo' : null,
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _password,
                          obscureText: !_mostrarClave,
                          onFieldSubmitted: (_) => _entrar(),
                          autofillHints: const [AutofillHints.password],
                          decoration: InputDecoration(
                            labelText: 'Contraseña',
                            prefixIcon: const Icon(Icons.lock_outline),
                            suffixIcon: IconButton(
                              tooltip: _mostrarClave ? 'Ocultar contraseña' : 'Mostrar contraseña',
                              onPressed: () => setState(() => _mostrarClave = !_mostrarClave),
                              icon: Icon(_mostrarClave ? Icons.visibility_off : Icons.visibility),
                            ),
                          ),
                          validator: (value) => value == null || value.isEmpty ? 'Ingresa tu contraseña' : null,
                        ),
                        CheckboxListTile(
                          contentPadding: EdgeInsets.zero,
                          value: _recordarme,
                          onChanged: _cargando ? null : (value) => setState(() => _recordarme = value ?? false),
                          title: const Text('Recordarme'),
                          controlAffinity: ListTileControlAffinity.leading,
                        ),
                        const SizedBox(height: 22),
                        SizedBox(
                          width: double.infinity,
                          child: FilledButton(
                            onPressed: _cargando ? null : _entrar,
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 13),
                              child: _cargando
                                  ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
                                  : const Text('Ingresar'),
                            ),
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
      ),
    );
  }
}
