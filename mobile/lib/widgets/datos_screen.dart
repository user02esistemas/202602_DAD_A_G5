import 'package:flutter/material.dart';

import '../services/api_client.dart';
import 'error_dialog.dart';

typedef CargadorDatos = Future<List<Map<String, dynamic>>> Function();

class DatosScreen extends StatefulWidget {
  const DatosScreen({
    required this.titulo,
    required this.subtitulo,
    required this.cargar,
    required this.icono,
    super.key,
  });

  final String titulo;
  final String subtitulo;
  final CargadorDatos cargar;
  final IconData icono;

  @override
  State<DatosScreen> createState() => _DatosScreenState();
}

class _DatosScreenState extends State<DatosScreen> {
  late Future<List<Map<String, dynamic>>> _datos;

  @override
  void initState() {
    super.initState();
    _datos = widget.cargar();
  }

  void _recargar() => setState(() => _datos = widget.cargar());

  String _texto(Map<String, dynamic> row, List<String> keys, [String fallback = '']) {
    for (final key in keys) {
      final value = row[key];
      if (value != null && value.toString().trim().isNotEmpty) return value.toString();
    }
    return fallback;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.titulo), actions: [
        IconButton(onPressed: _recargar, tooltip: 'Actualizar', icon: const Icon(Icons.refresh)),
      ]),
      body: RefreshIndicator(
        onRefresh: () async => _recargar(),
        child: FutureBuilder<List<Map<String, dynamic>>>(
          future: _datos,
          builder: (context, snapshot) {
            if (snapshot.hasError) {
              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted) ErrorDialog.show(context, snapshot.error ?? const ApiException(0, 'Error'));
              });
              return ListView(children: const [
                SizedBox(height: 180),
                Center(child: Text('No se pudieron cargar los datos.')),
              ]);
            }
            if (!snapshot.hasData) return const Center(child: CircularProgressIndicator());
            final rows = snapshot.data!;
            if (rows.isEmpty) {
              return ListView(children: [
                const SizedBox(height: 100),
                Icon(widget.icono, size: 54, color: Colors.black38),
                const SizedBox(height: 12),
                const Center(child: Text('Todavía no hay información')),
              ]);
            }
            return ListView(
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
              children: [
                Text(widget.subtitulo, style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 12),
                for (final row in rows)
                  Card(
                    child: ListTile(
                      leading: CircleAvatar(
                        backgroundColor: const Color(0xFFFFF5D2),
                        child: Icon(widget.icono, color: const Color(0xFF92711C)),
                      ),
                      title: Text(
                        _texto(row, ['nombre', 'codigo', 'cliente', 'asunto'], widget.titulo),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                      subtitle: Text(
                        [
                          _texto(row, ['email', 'telefono', 'inicio', 'fechaEntrega', 'estado']),
                          if (row['total'] != null) 'Total: S/ ${row['total']}',
                          if (row['saldo'] != null) 'Saldo: S/ ${row['saldo']}',
                          if (row['rol'] != null) row['rol'].toString(),
                        ].where((value) => value.isNotEmpty).join(' · '),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}
