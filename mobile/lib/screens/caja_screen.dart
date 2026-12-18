import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../widgets/error_dialog.dart';
import '../widgets/mensaje_dialog.dart';

class CajaScreen extends StatefulWidget {
  const CajaScreen({super.key});
  @override
  State<CajaScreen> createState() => _CajaScreenState();
}

class _CajaScreenState extends State<CajaScreen> {
  final _api = ApiClient();
  Map<String, dynamic> _caja = {};
  bool _cargando = true;

  @override
  void initState() { super.initState(); _cargar(); }

  Future<void> _cargar() async {
    try {
      final dato = await _api.caja();
      if (mounted) setState(() { _caja = dato; _cargando = false; });
    } catch (e) {
      if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); }
    }
  }

  String _dinero(dynamic v) => 'S/ ${(num.tryParse('$v') ?? 0).toStringAsFixed(2)}';
  Map<String, dynamic>? get _turno => _caja['turno'] is Map ? Map<String, dynamic>.from(_caja['turno'] as Map) : null;

  Future<void> _formulario({required String titulo, required String etiqueta, required String boton,
    required Future<Map<String, dynamic>> Function(String, String, double) enviar, bool movimiento = false,
    String? campoExtraLabel}) async {
    final monto = TextEditingController();
    final concepto = TextEditingController();
    var tipo = 'INGRESO';
    var guardando = false;
    await showDialog<void>(context: context, builder: (dialogContext) => StatefulBuilder(builder: (_, update) => AlertDialog(
      title: Text(titulo),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        if (movimiento) ...[
          DropdownButtonFormField<String>(initialValue: tipo, decoration: const InputDecoration(labelText: 'Movimiento'),
            items: const [DropdownMenuItem(value: 'INGRESO', child: Text('Ingreso')), DropdownMenuItem(value: 'GASTO', child: Text('Gasto'))],
            onChanged: (v) => update(() => tipo = v ?? 'INGRESO')),
        ],
        if (movimiento || campoExtraLabel != null) TextField(controller: concepto, decoration: InputDecoration(labelText: movimiento ? 'Concepto' : campoExtraLabel)),
        TextField(controller: monto, keyboardType: const TextInputType.numberWithOptions(decimal: true), decoration: InputDecoration(labelText: etiqueta)),
      ]),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Cancelar')),
        FilledButton(onPressed: guardando ? null : () async {
          final valor = double.tryParse(monto.text.replaceAll(',', '.'));
          if (valor == null || valor < 0 || (movimiento && (valor <= 0 || concepto.text.trim().isEmpty))) {
            await MensajeDialog.show(dialogContext, 'Revisa los datos', 'Ingresa un importe válido y completa el concepto.'); return;
          }
          update(() => guardando = true);
          try {
            final result = await enviar(tipo, concepto.text.trim(), valor);
            if (mounted) setState(() => _caja = result);
            if (dialogContext.mounted) Navigator.pop(dialogContext);
            if (mounted) await MensajeDialog.show(context, 'Caja actualizada', 'La operación quedó registrada.');
          } catch (e) {
            if (dialogContext.mounted) await ErrorDialog.show(dialogContext, e);
          } finally { if (dialogContext.mounted) update(() => guardando = false); }
        }, child: guardando ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : Text(boton)),
      ],
    )));
    monto.dispose(); concepto.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final turno = _turno;
    final movimientos = (turno?['movimientos'] as List? ?? const []).whereType<Map>().toList();
    final pagos = (_caja['pagos'] as List? ?? const []).whereType<Map>().toList();
    final ventas = (_caja['ventas'] as List? ?? const []).whereType<Map>().toList();
    final fotos = (_caja['fotos'] as List? ?? const []).whereType<Map>().toList();
    final cierres = (_caja['cierres'] as List? ?? const []).whereType<Map>().toList();
    return Scaffold(appBar: AppBar(title: const Text('Caja'), actions: [IconButton(onPressed: _cargar, icon: const Icon(Icons.refresh), tooltip: 'Actualizar')]),
      body: _cargando ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _cargar, child: ListView(padding: const EdgeInsets.all(16), children: [
        Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [Icon(turno == null ? Icons.lock_outline : Icons.lock_open, color: const Color(0xFF92711C)), const SizedBox(width: 10), Text(turno == null ? 'Turno cerrado' : 'Turno abierto', style: Theme.of(context).textTheme.titleLarge)]),
          const SizedBox(height: 14),
          if (turno == null) FilledButton.icon(onPressed: () => _formulario(titulo: 'Abrir caja', etiqueta: 'Monto inicial', boton: 'Abrir', enviar: (tipo, _, m) => _api.abrirCaja(m)), icon: const Icon(Icons.lock_open), label: const Text('Abrir caja'))
          else ...[
            _dato('Efectivo inicial', _dinero(turno['montoInicial'])), _dato('Cobros en efectivo', _dinero(turno['efectivo'])),
            _dato('Ingresos', _dinero(turno['ingresos'])), _dato('Gastos', _dinero(turno['gastos'])),
            const Divider(), _dato('Efectivo esperado', _dinero(turno['esperado']), negrita: true),
            Wrap(spacing: 8, runSpacing: 8, children: [
              OutlinedButton.icon(onPressed: () => _formulario(titulo: 'Registrar movimiento', etiqueta: 'Monto', boton: 'Registrar', movimiento: true, enviar: (tipo, concepto, m) => _api.movimientoCaja(tipo, concepto, m)), icon: const Icon(Icons.swap_vert), label: const Text('Movimiento')),
              FilledButton.icon(onPressed: () => _formulario(titulo: 'Cerrar caja', etiqueta: 'Efectivo contado', boton: 'Cerrar', campoExtraLabel: 'Nota si hay diferencia', enviar: (tipo, nota, m) => _api.cerrarCaja(m, nota)), icon: const Icon(Icons.lock), label: const Text('Cerrar turno')),
            ]),
          ],
        ]))),
        if (movimientos.isNotEmpty) _seccion('Movimientos', movimientos.map((m) => _fila('${m['tipo']} · ${m['concepto']}', _dinero(m['monto']), Icons.swap_horiz))),
        if (pagos.isNotEmpty) _seccion('Pagos de hoy', pagos.map((p) => _fila('${p['codigo'] ?? ''} · ${p['cliente'] ?? ''}', '${_dinero(p['monto'])} · ${p['metodo'] ?? ''}', Icons.payments_outlined))),
        if (fotos.isNotEmpty) _seccion('Selecciones por cobrar', fotos.map((f) => _fila('${f['codigo']} · ${f['cliente']}', '${f['elegidas']} fotos · saldo ${_dinero(f['saldo'])}', Icons.photo_library_outlined))),
        if (ventas.isNotEmpty) _seccion('Ventas pendientes', ventas.map((v) => _fila('${v['codigo']} · ${v['cliente']}', 'Saldo ${_dinero(v['saldo'])}', Icons.receipt_long))),
        if (cierres.isNotEmpty) _seccion('Cierres recientes', cierres.map((c) => _fila('${c['abiertoPor'] ?? 'Turno'} · ${c['cerradoEn'] ?? ''}', 'Esperado ${_dinero(c['esperado'])} · contado ${_dinero(c['contado'])} · diferencia ${_dinero(c['diferencia'])}${c['nota'] == null ? '' : '\n${c['nota']}'}', Icons.fact_check_outlined))),
        if (turno == null && movimientos.isEmpty && pagos.isEmpty && fotos.isEmpty && ventas.isEmpty && cierres.isEmpty) const Center(child: Padding(padding: EdgeInsets.all(32), child: Text('No hay actividad para esta fecha.'))),
      ])));
  }

  Widget _dato(String label, String value, {bool negrita = false}) => Padding(padding: const EdgeInsets.symmetric(vertical: 4), child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [Text(label), Text(value, style: TextStyle(fontWeight: negrita ? FontWeight.bold : FontWeight.normal))]));
  Widget _fila(String titulo, String detalle, IconData icono) => Card(child: ListTile(leading: Icon(icono, color: const Color(0xFF92711C)), title: Text(titulo), subtitle: Text(detalle)));
  Widget _seccion(String titulo, Iterable<Widget> items) => Padding(padding: const EdgeInsets.only(top: 12), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(titulo, style: Theme.of(context).textTheme.titleMedium), const SizedBox(height: 6), ...items]));
}
