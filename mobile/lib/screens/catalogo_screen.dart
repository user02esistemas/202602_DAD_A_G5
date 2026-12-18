import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../widgets/error_dialog.dart';

class CatalogoScreen extends StatefulWidget {
  const CatalogoScreen({super.key});
  @override
  State<CatalogoScreen> createState() => _CatalogoScreenState();
}

class _CatalogoScreenState extends State<CatalogoScreen> with SingleTickerProviderStateMixin {
  final _api = ApiClient();
  late final TabController _tabs = TabController(length: 3, vsync: this)..addListener(_cambioTab);
  List<Map<String, dynamic>> _items = [];
  bool _cargando = true;
  final _modulos = const ['productos', 'servicios', 'paquetes'];

  @override
  void initState() { super.initState(); _cargar(); }
  @override
  void dispose() { _tabs.dispose(); super.dispose(); }
  void _cambioTab() { if (!_tabs.indexIsChanging) _cargar(); }

  Future<void> _cargar() async {
    setState(() => _cargando = true);
    try {
      final rows = await _api.catalogo(_modulos[_tabs.index]);
      if (mounted) setState(() { _items = rows; _cargando = false; });
    } catch (e) { if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); } }
  }

  List<int>? _imagen(Map<String, dynamic> row) {
    dynamic value = row['imagenes_json'] ?? row['imagenesJson'] ?? row['imagenes'];
    if (value is String) { try { value = jsonDecode(value); } catch (_) { value = [value]; } }
    if (value is! List || value.isEmpty || value.first is! String) return null;
    var data = (value.first as String).trim();
    if (data.isEmpty) return null;
    final comma = data.indexOf(',');
    if (data.startsWith('data:image') && comma >= 0) data = data.substring(comma + 1);
    try { return base64Decode(data); } catch (_) { return null; }
  }

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: const Text('Catálogo'), actions: [IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))], bottom: TabBar(controller: _tabs, tabs: const [Tab(text: 'Productos'), Tab(text: 'Servicios'), Tab(text: 'Paquetes')])),
    body: _cargando ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _cargar, child: _items.isEmpty
      ? ListView(children: const [SizedBox(height: 140), Icon(Icons.inventory_2_outlined, size: 54, color: Colors.black38), SizedBox(height: 12), Center(child: Text('No hay artículos en esta categoría.'))])
      : ListView.builder(padding: const EdgeInsets.all(14), itemCount: _items.length, itemBuilder: (context, i) {
        final item = _items[i]; final bytes = _imagen(item);
        return Card(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (bytes != null) ClipRRect(borderRadius: const BorderRadius.vertical(top: Radius.circular(18)), child: Image.memory(Uint8List.fromList(bytes), height: 190, fit: BoxFit.cover))
          else Container(height: 120, color: const Color(0xFFFFF5D2), child: const Icon(Icons.photo_outlined, size: 46, color: Color(0xFF92711C))),
          ListTile(title: Text('${item['nombre'] ?? 'Artículo'}'), subtitle: Text('${item['descripcion'] ?? ''}\n${item['cantidad_fotos'] ?? item['cantidadFotos'] ?? ''}${item['cantidad_fotos'] != null ? ' fotos incluidas' : ''}'), isThreeLine: true, trailing: Text('S/ ${item['precio'] ?? '0.00'}', style: Theme.of(context).textTheme.titleMedium)),
        ]));
      })));
}
