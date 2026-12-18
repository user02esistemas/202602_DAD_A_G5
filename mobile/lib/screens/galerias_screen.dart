import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../services/api_client.dart';
import '../widgets/error_dialog.dart';
import '../widgets/mensaje_dialog.dart';

class GaleriasScreen extends StatefulWidget {
  const GaleriasScreen({required this.cliente, super.key});
  final bool cliente;
  @override
  State<GaleriasScreen> createState() => _GaleriasScreenState();
}

class _GaleriasScreenState extends State<GaleriasScreen> {
  final _api = ApiClient();
  List<Map<String, dynamic>> _items = [];
  bool _cargando = true;

  @override
  void initState() { super.initState(); _cargar(); }

  Future<void> _cargar() async {
    try {
      final data = widget.cliente ? await _api.misGalerias() : await _api.galerias();
      if (mounted) setState(() { _items = data; _cargando = false; });
    } catch (e) { if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); } }
  }

  @override
  Widget build(BuildContext context) => Scaffold(appBar: AppBar(title: Text(widget.cliente ? 'Mis fotos' : 'Galerías'), actions: [IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))]),
    body: _cargando ? const Center(child: CircularProgressIndicator()) : RefreshIndicator(onRefresh: _cargar, child: _items.isEmpty
      ? ListView(children: const [SizedBox(height: 130), Icon(Icons.photo_library_outlined, size: 56, color: Colors.black38), SizedBox(height: 12), Center(child: Text('Todavía no hay sesiones fotográficas.'))])
      : ListView(padding: const EdgeInsets.all(14), children: [
        for (final g in _items) Card(child: ListTile(
          leading: const CircleAvatar(backgroundColor: Color(0xFFFFF5D2), child: Icon(Icons.photo_library_outlined, color: Color(0xFF92711C))),
          title: Text('${g['asunto'] ?? g['cliente'] ?? 'Sesión'}', maxLines: 2, overflow: TextOverflow.ellipsis),
          subtitle: Text('${g['codigo'] ?? 'Sesión'} · ${g['inicio'] ?? ''}\n${g['estado'] ?? g['galeriaEstado'] ?? ''} · ${g['totalFotos'] ?? 0} fotos', maxLines: 2),
          isThreeLine: true,
          trailing: const Icon(Icons.chevron_right),
          onTap: () {
            final id = int.tryParse('${g['id']}');
            if (id != null) Navigator.push(context, MaterialPageRoute<void>(builder: (_) => GaleriaDetalleScreen(id: id, cliente: widget.cliente))).then((_) => _cargar());
          },
        )),
      ])));
}

class GaleriaDetalleScreen extends StatefulWidget {
  const GaleriaDetalleScreen({required this.id, required this.cliente, super.key});
  final int id;
  final bool cliente;
  @override
  State<GaleriaDetalleScreen> createState() => _GaleriaDetalleScreenState();
}

class _GaleriaDetalleScreenState extends State<GaleriaDetalleScreen> {
  final _api = ApiClient();
  Map<String, dynamic> _galeria = {};
  List<Map<String, dynamic>> _fotos = [];
  bool _cargando = true;
  bool _enviando = false;
  String get _estado => '${_galeria['estado'] ?? _galeria['galeriaEstado'] ?? ''}'.toUpperCase();

  @override
  void initState() { super.initState(); _cargar(); }

  Future<void> _cargar() async {
    try {
      final values = await Future.wait([_api.galeria(widget.id), _api.fotosGaleria(widget.id)]);
      if (mounted) setState(() { _galeria = values[0] as Map<String, dynamic>; _fotos = values[1] as List<Map<String, dynamic>>; _cargando = false; });
    } catch (e) { if (mounted) { setState(() => _cargando = false); await ErrorDialog.show(context, e); } }
  }

  Future<void> _favorita(Map<String, dynamic> foto) async {
    final id = int.tryParse('${foto['id']}'); if (id == null) return;
    try {
      await _api.marcarFavorita(widget.id, id, foto['favorita'] != true);
      await _cargar();
    } catch (e) { if (mounted) await ErrorDialog.show(context, e); }
  }

  Future<void> _enviar() async {
    setState(() => _enviando = true);
    try {
      await _api.enviarSeleccion(widget.id);
      if (mounted) await MensajeDialog.show(context, 'Selección enviada', 'El estudio recibió tu selección.');
      await _cargar();
    } catch (e) { if (mounted) await ErrorDialog.show(context, e); }
    finally { if (mounted) setState(() => _enviando = false); }
  }

  @override
  Widget build(BuildContext context) {
    final favoritas = _fotos.where((f) => f['favorita'] == true).length;
    final limite = int.tryParse('${_galeria['limite'] ?? ''}');
    final puedeElegir = widget.cliente && _estado == 'ABIERTA';
    return Scaffold(appBar: AppBar(title: Text('${_galeria['codigo'] ?? 'Sesión'} · Fotos'), actions: [IconButton(onPressed: _cargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh))]),
      body: _cargando ? const Center(child: CircularProgressIndicator()) : ListView(padding: const EdgeInsets.all(14), children: [
        Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${_galeria['asunto'] ?? _galeria['cliente'] ?? 'Galería'}', style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 5), Text('Estado: $_estado · ${_galeria['inicio'] ?? ''}'),
          if (puedeElegir) ...[
            const SizedBox(height: 8), Text(limite == null ? '$favoritas fotos elegidas' : '$favoritas de $limite fotos elegidas'),
            const SizedBox(height: 8), FilledButton.icon(onPressed: _enviando || favoritas == 0 || (limite != null && favoritas != limite) ? null : _enviar,
              icon: _enviando ? const SizedBox.square(dimension: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.send), label: const Text('Enviar selección')),
          ],
        ]))),
        if (_fotos.isEmpty) const Padding(padding: EdgeInsets.all(28), child: Center(child: Text('Todavía no hay fotos disponibles.'))),
        for (final foto in _fotos) _FotoGaleriaCard(api: _api, galeriaId: widget.id, foto: foto, puedeElegir: puedeElegir, onFavorita: () => _favorita(foto)),
      ]));
  }
}

class _FotoGaleriaCard extends StatelessWidget {
  const _FotoGaleriaCard({required this.api, required this.galeriaId, required this.foto, required this.puedeElegir, required this.onFavorita});
  final ApiClient api;
  final int galeriaId;
  final Map<String, dynamic> foto;
  final bool puedeElegir;
  final VoidCallback onFavorita;

  @override
  Widget build(BuildContext context) {
    final id = int.tryParse('${foto['id']}');
    if (id == null) return const SizedBox.shrink();
    final marcada = foto['favorita'] == true;
    return Card(clipBehavior: Clip.antiAlias, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      AspectRatio(aspectRatio: 1.25, child: FutureBuilder<List<int>>(
        future: api.fotoGaleria(galeriaId, id),
        builder: (context, snap) => snap.hasData
          ? GestureDetector(onTap: () => showDialog<void>(context: context, builder: (context) => Dialog(child: InteractiveViewer(child: FutureBuilder<List<int>>(future: api.fotoGaleria(galeriaId, id, tamano: 'vista'), builder: (context, image) => image.hasData ? Image.memory(Uint8List.fromList(image.data!), fit: BoxFit.contain) : const Padding(padding: EdgeInsets.all(48), child: CircularProgressIndicator()))))), child: Image.memory(Uint8List.fromList(snap.data!), fit: BoxFit.cover))
          : snap.hasError ? const Center(child: Icon(Icons.broken_image_outlined, size: 42)) : const Center(child: CircularProgressIndicator()),
      )),
      ListTile(title: Text('${foto['nombre'] ?? 'Foto ${foto['orden'] ?? ''}'}', maxLines: 1, overflow: TextOverflow.ellipsis),
        subtitle: Text('${foto['etapa'] ?? ''}'),
        trailing: puedeElegir ? IconButton(onPressed: onFavorita, tooltip: marcada ? 'Quitar de favoritas' : 'Elegir foto', icon: Icon(marcada ? Icons.favorite : Icons.favorite_border, color: marcada ? Colors.red : null)) : marcada ? const Icon(Icons.favorite, color: Colors.red) : null),
    ]));
  }
}
