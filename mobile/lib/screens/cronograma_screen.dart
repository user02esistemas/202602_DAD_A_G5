import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../widgets/error_dialog.dart';

class CronogramaScreen extends StatefulWidget {
  const CronogramaScreen({super.key});
  @override
  State<CronogramaScreen> createState() => _CronogramaScreenState();
}

class _CronogramaScreenState extends State<CronogramaScreen> {
  final _api = ApiClient();
  DateTime _desde = DateTime.now().subtract(const Duration(days: 7));
  DateTime _hasta = DateTime.now().add(const Duration(days: 30));
  List<Map<String, dynamic>> _sesiones = [];
  bool _cargando = true;

  @override
  void initState() { super.initState(); _cargar(); }

  Future<void> _cargar() async {
    setState(() => _cargando = true);
    try {
      final items = await _api.cronograma(_desde, _hasta);
      if (mounted) setState(() { _sesiones = items; _cargando = false; });
    } catch (e) {
      if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); }
    }
  }

  String _fecha(dynamic valor) {
    if (valor == null) return 'Sin fecha asignada';
    final parsed = DateTime.tryParse(valor.toString());
    if (parsed == null) return valor.toString();
    final local = parsed.toLocal();
    return '${local.day.toString().padLeft(2, '0')}/${local.month.toString().padLeft(2, '0')}/${local.year} · ${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
  }

  Future<void> _elegirRango() async {
    final rango = await showDateRangePicker(context: context, firstDate: DateTime(2020), lastDate: DateTime(2100), initialDateRange: DateTimeRange(start: _desde, end: _hasta));
    if (rango != null) { setState(() { _desde = rango.start; _hasta = rango.end; }); await _cargar(); }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Cronograma'), actions: [IconButton(onPressed: _elegirRango, tooltip: 'Cambiar fechas', icon: const Icon(Icons.date_range)), IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))]),
    body: _cargando ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _cargar, child: _sesiones.isEmpty
      ? ListView(children: const [SizedBox(height: 140), Icon(Icons.event_available, size: 56, color: Colors.black38), SizedBox(height: 12), Center(child: Text('No hay sesiones en este período.'))])
      : ListView(padding: const EdgeInsets.all(16), children: [
        Text('${_fecha(_desde.toIso8601String()).split(' · ').first} – ${_fecha(_hasta.toIso8601String()).split(' · ').first}', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 10),
        for (final s in _sesiones) Card(child: ListTile(
          leading: const CircleAvatar(backgroundColor: Color(0xFFFFF5D2), child: Icon(Icons.camera_alt_outlined, color: Color(0xFF92711C))),
          title: Text('${s['codigo'] ?? 'Sesión'} · ${s['cliente'] ?? ''}', maxLines: 2, overflow: TextOverflow.ellipsis),
          subtitle: Text('${_fecha(s['inicio'])}\n${s['asunto'] ?? s['estado'] ?? ''} · ${s['fotografo'] ?? 'Sin fotógrafo'}\n${s['lugar'] ?? s['destino'] ?? ''}', maxLines: 3, overflow: TextOverflow.ellipsis),
          isThreeLine: true,
          onTap: () => showDialog<void>(context: context, builder: (context) => AlertDialog(title: Text('${s['codigo'] ?? 'Sesión'} · ${s['cliente'] ?? ''}'), content: Text('Inicio: ${_fecha(s['inicio'])}\nFin: ${_fecha(s['fin'])}\nEstado: ${s['estado'] ?? ''}\nFotógrafo: ${s['fotografo'] ?? 'Sin asignar'}\nLugar: ${s['lugar'] ?? s['destino'] ?? ''}\n${s['notas'] ?? ''}'), actions: [FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Cerrar'))])),
        )),
      ])),
  );
}
