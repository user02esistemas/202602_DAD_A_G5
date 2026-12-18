import 'package:flutter/material.dart';

import '../models/sesion_usuario.dart';
import 'caja_screen.dart';
import 'catalogo_screen.dart';
import 'cronograma_screen.dart';
import 'galerias_screen.dart';
import 'notificaciones_screen.dart';
import 'pagos_screen.dart';
import 'perfil_screen.dart';
import '../services/api_client.dart';
import '../widgets/datos_screen.dart';
import '../widgets/logo_fotoarte.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({required this.usuario, required this.onSalir, super.key});

  final SesionUsuario usuario;
  final VoidCallback onSalir;

  @override
  Widget build(BuildContext context) {
    final api = ApiClient();
    final modules = _modulos(api);
    return Scaffold(
      appBar: AppBar(title: const Text('Inicio')),
      drawer: Drawer(
        child: SafeArea(
          child: Column(
            children: [
              const Padding(padding: EdgeInsets.all(24), child: LogoFotoArte(width: 150)),
              ListTile(
                leading: const CircleAvatar(child: Icon(Icons.person)),
                title: Text(usuario.nombre),
                subtitle: Text(usuario.rol),
              ),
              const Divider(),
              Expanded(
                child: ListView(
                  children: [
                    for (final module in modules)
                      ListTile(
                        leading: Icon(module.icon),
                        title: Text(module.title),
                        onTap: () {
                          Navigator.pop(context);
                          Navigator.push(context, MaterialPageRoute<void>(builder: (_) => module.screen));
                        },
                      ),
                  ],
                ),
              ),
              const Divider(),
              ListTile(
                leading: const Icon(Icons.logout),
                title: const Text('Cerrar sesión'),
                onTap: () async {
                  await api.logout();
                  onSalir();
                },
              ),
            ],
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text('Hola, ${usuario.nombre}', style: Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height: 6),
          const Text('Accede a las herramientas de tu cuenta de Foto Arte.'),
          const SizedBox(height: 22),
          for (final module in modules)
            Card(
              child: ListTile(
                contentPadding: const EdgeInsets.all(16),
                leading: CircleAvatar(
                  radius: 26,
                  backgroundColor: const Color(0xFFFFF5D2),
                  child: Icon(module.icon, color: const Color(0xFF92711C)),
                ),
                title: Text(module.title),
                subtitle: Text(module.description),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => module.screen)),
              ),
            ),
        ],
      ),
    );
  }

  List<_Module> _modulos(ApiClient api) {
    final role = usuario.rol;
    final modules = <_Module>[];
    if (role == 'administrador' || role == 'vendedor') {
      modules
        ..add(_Module('Clientes', 'Consulta las fichas de clientes', Icons.people_outline,
            DatosScreen(titulo: 'Clientes', subtitulo: 'Clientes registrados', icono: Icons.person_outline, cargar: api.clientes)))
        ..add(_Module('Ventas', 'Consulta ventas, pagos y saldos', Icons.receipt_long,
            DatosScreen(titulo: 'Ventas', subtitulo: 'Ventas registradas', icono: Icons.receipt_long, cargar: api.ventas)))
        ..add(const _Module('Caja', 'Turnos, efectivo y pagos del día', Icons.point_of_sale, CajaScreen()))
        ..add(const _Module('Cronograma', 'Sesiones y horarios del estudio', Icons.calendar_month, CronogramaScreen()))
        ..add(const _Module('Catálogo', 'Productos, servicios y paquetes', Icons.inventory_2_outlined, CatalogoScreen()))
        ..add(const _Module('Galerías', 'Fotos y etapas de las sesiones', Icons.photo_library_outlined, GaleriasScreen(cliente: false)));
    } else if (role == 'fotógrafo' || role == 'fotografo') {
      modules
        ..add(_Module('Mi agenda', 'Consulta tus próximas sesiones', Icons.calendar_month,
          DatosScreen(
            titulo: 'Mi agenda',
            subtitulo: 'Sesiones de los próximos 30 días',
            icono: Icons.camera_alt_outlined,
            cargar: () {
              final today = DateTime.now();
              return api.agenda(today, today.add(const Duration(days: 30)));
            },
          )))
        ..add(const _Module('Cronograma', 'Consulta tus sesiones', Icons.event_note, CronogramaScreen()))
        ..add(const _Module('Galerías', 'Abre las sesiones y revisa sus fotos', Icons.photo_library_outlined, GaleriasScreen(cliente: false)));
    } else if (role == 'editor') {
      modules.add(const _Module('Galerías', 'Revisa las sesiones asignadas', Icons.photo_library_outlined, GaleriasScreen(cliente: false)));
    } else if (role == 'cliente') {
      modules
        ..add(const _Module('Mis fotos', 'Mira tus sesiones y elige fotos', Icons.photo_library_outlined, GaleriasScreen(cliente: true)))
        ..add(const _Module('Mis pagos', 'Consulta compras, cuotas y sesiones', Icons.payments_outlined, PagosScreen()));
    }
    modules
      ..add(_Module('Notificaciones', 'Avisos de tus sesiones y fotos', Icons.notifications_none, NotificacionesScreen(cliente: role == 'cliente')))
      ..add(const _Module('Mi perfil', 'Datos de contacto y contraseña', Icons.account_circle_outlined, PerfilScreen()));
    return modules;
  }
}

class _Module {
  const _Module(this.title, this.description, this.icon, this.screen);

  final String title;
  final String description;
  final IconData icon;
  final Widget screen;
}
