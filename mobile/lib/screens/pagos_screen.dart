import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../widgets/error_dialog.dart';

class PagosScreen extends StatefulWidget {
  const PagosScreen({super.key});
  @override
  State<PagosScreen> createState() => _PagosScreenState();
}

class _PagosScreenState extends State<PagosScreen> {
  final _api = ApiClient();
  Map<String, dynamic> _portal = {};
  bool _cargando = true;
  @override
  void initState() { super.initState(); _cargar(); }
  Future<void> _cargar() async {
    try { final p = await _api.portal(); if (mounted) setState(() { _portal = p; _cargando = false; }); }
    catch (e) { if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); } }
  }
  List<Map<String, dynamic>> _lista(String key) => (_portal[key] as List? ?? const []).whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList();
  String _money(dynamic value) => 'S/ ${(num.tryParse('$value') ?? 0).toStringAsFixed(2)}';

  @override
  Widget build(BuildContext context) {
    final pedidos = _lista('pedidos'); final sesiones = _lista('sesiones');
    return Scaffold(appBar: AppBar(title: const Text('Mis pagos'), actions: [IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))]),
      body: _cargando ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _cargar, child: ListView(padding: const EdgeInsets.all(14), children: [
        Text('Compras y pagos', style: Theme.of(context).textTheme.titleLarge), const SizedBox(height: 8),
        if (pedidos.isEmpty && sesiones.isEmpty) const Padding(padding: EdgeInsets.all(30), child: Center(child: Text('No hay pagos ni sesiones registrados.'))),
        for (final p in pedidos) Card(child: ExpansionTile(
          leading: const CircleAvatar(backgroundColor: Color(0xFFFFF5D2), child: Icon(Icons.receipt_long, color: Color(0xFF92711C))),
          title: Text('${p['paquete'] ?? p['codigo'] ?? 'Compra'}'),
          subtitle: Text('${p['codigo'] ?? ''} · ${p['contratado'] ?? ''}\nTotal ${_money(p['total'])} · Pagado ${_money(p['pagado'])} · Saldo ${_money(p['saldo'])}'),
          children: [
            for (final cuota in (p['cuotas'] as List? ?? const []).whereType<Map>()) ListTile(dense: true, title: Text('Cuota ${cuota['numero']} · vence ${cuota['vencimiento'] ?? ''}'), trailing: Text('${_money(cuota['pagado'])} / ${_money(cuota['monto'])}')),
            for (final pago in (p['pagos'] as List? ?? const []).whereType<Map>()) ListTile(dense: true, leading: const Icon(Icons.check_circle_outline), title: Text('${pago['fecha'] ?? ''} · ${pago['metodo'] ?? ''}'), trailing: Text(_money(pago['monto']))),
          ],
        )),
        if (sesiones.isNotEmpty) ...[
          const SizedBox(height: 14), Text('Mis sesiones', style: Theme.of(context).textTheme.titleLarge),
          for (final s in sesiones) Card(child: ListTile(leading: const Icon(Icons.event_outlined), title: Text('${s['codigo'] ?? 'Sesión'} · ${s['asunto'] ?? ''}'), subtitle: Text('${s['inicio'] ?? 'Fecha pendiente'} · ${s['estado'] ?? ''}'))),
        ],
      ])));
  }
}
