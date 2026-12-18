import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../widgets/error_dialog.dart';
import '../widgets/mensaje_dialog.dart';

class PerfilScreen extends StatefulWidget {
  const PerfilScreen({super.key});
  @override
  State<PerfilScreen> createState() => _PerfilScreenState();
}

class _PerfilScreenState extends State<PerfilScreen> {
  final _api = ApiClient();
  final _nombre = TextEditingController();
  final _email = TextEditingController();
  final _telefono = TextEditingController();
  final _actual = TextEditingController();
  final _nueva = TextEditingController();
  Map<String, dynamic> _perfil = {};
  bool _cargando = true;
  bool _guardando = false;
  @override
  void initState() { super.initState(); _cargar(); }
  @override
  void dispose() { _nombre.dispose(); _email.dispose(); _telefono.dispose(); _actual.dispose(); _nueva.dispose(); super.dispose(); }

  Future<void> _cargar() async {
    try {
      final p = await _api.perfil();
      if (mounted) setState(() { _perfil = p; _nombre.text = '${p['nombre'] ?? ''}'; _email.text = '${p['email'] ?? ''}'; _telefono.text = '${p['telefono'] ?? ''}'; _cargando = false; });
    } catch (e) { if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); } }
  }

  Future<void> _guardar() async {
    setState(() => _guardando = true);
    try {
      _perfil = await _api.actualizarContacto(nombre: _nombre.text.trim(), email: _email.text.trim(), telefono: _telefono.text.trim(), clave: _actual.text);
      _actual.clear();
      if (mounted) { await MensajeDialog.show(context, 'Perfil actualizado', 'Guardamos tus datos de contacto.'); setState(() {}); }
    } catch (e) { if (mounted) await ErrorDialog.show(context, e); }
    finally { if (mounted) setState(() => _guardando = false); }
  }

  Future<void> _cambiarClave() async {
    if (_actual.text.isEmpty || _nueva.text.isEmpty) { await MensajeDialog.show(context, 'Completa tus claves', 'Escribe tu contraseña actual y la nueva.'); return; }
    try {
      await _api.cambiarClave(_actual.text, _nueva.text);
      _actual.clear(); _nueva.clear();
      if (mounted) await MensajeDialog.show(context, 'Contraseña actualizada', 'Tu contraseña fue cambiada.');
    } catch (e) { if (mounted) await ErrorDialog.show(context, e); }
  }

  Uint8List? _foto() {
    final raw = _perfil['foto']; if (raw is! String || raw.isEmpty) return null;
    final i = raw.indexOf(',');
    try { return base64Decode(raw.startsWith('data:') && i > 0 ? raw.substring(i + 1) : raw); } catch (_) { return null; }
  }

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Mi perfil'), actions: [IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))]),
    body: _cargando ? const Center(child: CircularProgressIndicator()) : ListView(padding: const EdgeInsets.all(18), children: [
      Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(children: [
        CircleAvatar(radius: 42, backgroundColor: const Color(0xFFFFF5D2), backgroundImage: _foto() == null ? null : MemoryImage(_foto()!), child: _foto() == null ? const Icon(Icons.person_outline, size: 42, color: Color(0xFF92711C)) : null),
        const SizedBox(height: 10), Text('${_perfil['rol'] ?? ''}'.toUpperCase(), style: Theme.of(context).textTheme.labelLarge),
        TextFormField(controller: _nombre, decoration: const InputDecoration(labelText: 'Nombre completo')),
        const SizedBox(height: 10), TextFormField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Correo personal')),
        const SizedBox(height: 10), TextFormField(controller: _telefono, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Teléfono')),
        const SizedBox(height: 10), TextField(controller: _actual, obscureText: true, decoration: const InputDecoration(labelText: 'Contraseña actual (si cambias el correo)')),
        const SizedBox(height: 14), SizedBox(width: double.infinity, child: FilledButton.icon(onPressed: _guardando ? null : _guardar, icon: const Icon(Icons.save_outlined), label: Text(_guardando ? 'Guardando…' : 'Guardar datos'))),
      ]))),
      const SizedBox(height: 12), Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text('Cambiar contraseña', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 10), TextField(controller: _nueva, obscureText: true, decoration: const InputDecoration(labelText: 'Nueva contraseña')),
        const SizedBox(height: 12), SizedBox(width: double.infinity, child: OutlinedButton.icon(onPressed: _cambiarClave, icon: const Icon(Icons.lock_reset), label: const Text('Actualizar contraseña'))),
      ]))),
    ]));
}
