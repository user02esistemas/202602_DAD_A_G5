import 'package:flutter/material.dart';

import '../screens/galerias_screen.dart';
import '../services/api_client.dart';
import '../widgets/error_dialog.dart';
import '../widgets/mensaje_dialog.dart';

class NotificacionesScreen extends StatefulWidget {
  const NotificacionesScreen({required this.cliente, super.key});
  final bool cliente;
  @override
  State<NotificacionesScreen> createState() => _NotificacionesScreenState();
}

class _NotificacionesScreenState extends State<NotificacionesScreen> {
  final _api = ApiClient();
  List<Map<String, dynamic>> _items = [];
  int _sinLeer = 0;
  bool _cargando = true;
  @override
  void initState() { super.initState(); _cargar(); }
  Future<void> _cargar() async {
    try {
      final d = await _api.notificaciones();
      if (mounted) setState(() { _sinLeer = int.tryParse('${d['sinLeer']}') ?? 0; _items = (d['lista'] as List? ?? const []).whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList(); _cargando = false; });
    } catch (e) { if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); } }
  }
  Future<void> _leer() async {
    try { await _api.leerNotificaciones(); await _cargar(); if (mounted) await MensajeDialog.show(context, 'Avisos leídos', 'Marcamos tus notificaciones como leídas.'); }
    catch (e) { if (mounted) await ErrorDialog.show(context, e); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Notificaciones'), actions: [if (_sinLeer > 0) TextButton(onPressed: _leer, child: const Text('Marcar leídas')), IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))]),
    body: _cargando ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _cargar, child: _items.isEmpty
      ? ListView(children: const [SizedBox(height: 140), Icon(Icons.notifications_none, size: 56, color: Colors.black38), SizedBox(height: 12), Center(child: Text('No tienes notificaciones.'))])
      : ListView(padding: const EdgeInsets.all(14), children: [
        if (_sinLeer > 0) Padding(padding: const EdgeInsets.all(8), child: Text('$_sinLeer sin leer', style: Theme.of(context).textTheme.titleMedium)),
        for (final n in _items) Card(child: ListTile(
          leading: Icon(n['leida'] == true ? Icons.notifications_none : Icons.notifications_active_outlined, color: n['leida'] == true ? Colors.grey : const Color(0xFF92711C)),
          title: Text('${n['texto'] ?? ''}'), subtitle: Text('${n['creadoEn'] ?? ''}'), isThreeLine: true,
          trailing: n['sesionId'] != null ? const Icon(Icons.chevron_right) : null,
          onTap: n['sesionId'] == null ? null : () {
            final id = int.tryParse('${n['sesionId']}');
            if (id != null) Navigator.push(context, MaterialPageRoute<void>(builder: (_) => GaleriaDetalleScreen(id: id, cliente: widget.cliente)));
          },
        )),
      ])));
}
