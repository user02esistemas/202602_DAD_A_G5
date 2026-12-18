import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';
import '../models/sesion_usuario.dart';
import 'token_store.dart';

class ApiException implements Exception {
  const ApiException(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient({TokenStore? tokenStore, http.Client? client})
      : _tokenStore = tokenStore ?? TokenStore(),
        _client = client ?? http.Client();

  final TokenStore _tokenStore;
  final http.Client _client;

  Future<SesionUsuario> login(String usuario, String password) async {
    final body = await _request(
      'POST',
      '/auth/login',
      data: {'usuario': usuario, 'password': password, 'recordar': _recordar},
      authenticated: false,
    );
    final session = SesionUsuario.fromJson(body as Map<String, dynamic>);
    if (session.token.isEmpty) {
      throw const ApiException(500, 'La respuesta no incluyó un token de acceso.');
    }
    await _tokenStore.save(session.token);
    return session;
  }

  bool _recordar = false;

  void establecerRecordarme(bool recordar) => _recordar = recordar;

  Future<List<Map<String, dynamic>>> clientes() async {
    return _asList(await _request('GET', '/clientes'));
  }

  Future<List<Map<String, dynamic>>> ventas() async {
    return _asList(await _request('GET', '/ventas'));
  }

  Future<List<Map<String, dynamic>>> agenda(DateTime desde, DateTime hasta) async {
    final query = '?desde=${_fecha(desde)}&hasta=${_fecha(hasta)}';
    return _asList(await _request('GET', '/mi-agenda$query'));
  }

  Future<Map<String, dynamic>> portal() async {
    return Map<String, dynamic>.from(await _request('GET', '/portal') as Map);
  }

  Future<List<Map<String, dynamic>>> galerias() async {
    return _asList(await _request('GET', '/galerias'));
  }

  Future<List<Map<String, dynamic>>> misGalerias() async =>
      _asList(await _request('GET', '/galerias/mias'));

  Future<Map<String, dynamic>> galeria(int id) async =>
      Map<String, dynamic>.from(await _request('GET', '/galerias/$id') as Map);

  Future<List<Map<String, dynamic>>> fotosGaleria(int id) async =>
      _asList(await _request('GET', '/galerias/$id/fotos'));

  Future<Map<String, dynamic>> marcarFavorita(int galeria, int foto, bool favorita) async =>
      Map<String, dynamic>.from(await _request('PUT', '/galerias/$galeria/fotos/$foto/favorita',
          data: {'favorita': favorita}) as Map);

  Future<Map<String, dynamic>> enviarSeleccion(int galeria) async =>
      Map<String, dynamic>.from(await _request('POST', '/galerias/$galeria/enviar') as Map);

  Future<Map<String, dynamic>> caja() async =>
      Map<String, dynamic>.from(await _request('GET', '/caja') as Map);

  Future<Map<String, dynamic>> abrirCaja(num monto) async =>
      Map<String, dynamic>.from(await _request('POST', '/caja/abrir', data: {'montoInicial': monto}) as Map);

  Future<Map<String, dynamic>> movimientoCaja(String tipo, String concepto, num monto) async =>
      Map<String, dynamic>.from(await _request('POST', '/caja/movimientos',
          data: {'tipo': tipo, 'concepto': concepto, 'monto': monto}) as Map);

  Future<Map<String, dynamic>> cerrarCaja(num contado, String nota) async =>
      Map<String, dynamic>.from(await _request('POST', '/caja/cerrar',
          data: {'contado': contado, 'nota': nota}) as Map);

  Future<List<Map<String, dynamic>>> cronograma(DateTime desde, DateTime hasta) async {
    final query = '?desde=${_fecha(desde)}&hasta=${_fecha(hasta)}';
    return _asList(await _request('GET', '/sesiones$query'));
  }

  Future<List<Map<String, dynamic>>> catalogo(String modulo) async =>
      _asList(await _request('GET', '/$modulo'));

  Future<Map<String, dynamic>> perfil() async =>
      Map<String, dynamic>.from(await _request('GET', '/perfil') as Map);

  Future<Map<String, dynamic>> actualizarContacto({
    required String nombre,
    required String email,
    required String telefono,
    String? clave,
  }) async {
    final data = await _request('PUT', '/perfil/contacto', data: {
      'nombre': nombre,
      'email': email,
      'telefono': telefono,
      if (clave != null && clave.isNotEmpty) 'clave': clave,
    });
    final result = Map<String, dynamic>.from(data as Map);
    if (result['token'] is String) await _tokenStore.save(result['token'] as String);
    return result;
  }

  Future<void> cambiarClave(String actual, String nueva) async =>
      _request('PUT', '/perfil/clave', data: {'actual': actual, 'nueva': nueva});

  Future<Map<String, dynamic>> notificaciones() async =>
      Map<String, dynamic>.from(await _request('GET', '/notificaciones') as Map);

  Future<void> leerNotificaciones() async => _request('POST', '/notificaciones/leer');

  Future<List<Map<String, dynamic>>> misPagos() async {
    final data = await portal();
    return _asList(data['pedidos']);
  }

  Future<List<int>> fotoGaleria(int galeria, int foto, {String tamano = 'miniatura'}) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}/galerias/$galeria/fotos/$foto/$tamano');
    return _binario(uri);
  }

  Future<List<int>> _binario(Uri uri) async {
    final token = await _tokenStore.read();
    if (token == null || token.isEmpty) throw const ApiException(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
    final auth = token.startsWith('Bearer ') ? token : 'Bearer $token';
    final response = await _client.get(uri, headers: {'Authorization': auth});
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final decoded = _decode(response.body);
      final message = decoded is Map ? decoded['error']?.toString() : null;
      throw ApiException(response.statusCode, message ?? 'No se pudo cargar la imagen.');
    }
    return response.bodyBytes;
  }

  Future<Map<String, dynamic>> permisos() async {
    return Map<String, dynamic>.from(await _request('GET', '/auth/permisos') as Map);
  }

  Future<void> logout() => _tokenStore.clear();

  Future<dynamic> _request(
    String method,
    String path, {
    Object? data,
    bool authenticated = true,
  }) async {
    final uri = Uri.parse('${AppConfig.apiBaseUrl}$path');
    final headers = <String, String>{'Accept': 'application/json'};
    if (data != null) headers['Content-Type'] = 'application/json; charset=utf-8';
    if (authenticated) {
      final token = await _tokenStore.read();
      if (token == null || token.isEmpty) {
        throw const ApiException(401, 'Tu sesión terminó. Vuelve a iniciar sesión.');
      }
      headers['Authorization'] = token.startsWith('Bearer ') ? token : 'Bearer $token';
    }

    late http.Response response;
    final encoded = data == null ? null : jsonEncode(data);
    switch (method) {
      case 'POST':
        response = await _client.post(uri, headers: headers, body: encoded);
        break;
      case 'GET':
        response = await _client.get(uri, headers: headers);
        break;
      case 'PUT':
        response = await _client.put(uri, headers: headers, body: encoded);
        break;
      default:
        throw ArgumentError.value(method, 'method', 'Método no soportado');
    }

    final decoded = _decode(response.body);
    if (response.statusCode < 200 || response.statusCode >= 300) {
      final error = decoded is Map ? decoded['error']?.toString() : null;
      throw ApiException(response.statusCode, error ?? 'No se pudo completar la solicitud.');
    }
    return decoded;
  }

  dynamic _decode(String body) {
    if (body.trim().isEmpty) return <String, dynamic>{};
    try {
      return jsonDecode(body);
    } on FormatException {
      throw const ApiException(502, 'La respuesta del servidor no tiene un formato válido.');
    }
  }

  List<Map<String, dynamic>> _asList(dynamic data) {
    if (data is! List) {
      throw const ApiException(502, 'El servidor devolvió una lista no válida.');
    }
    return data.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList();
  }

  String _fecha(DateTime date) =>
      '${date.year.toString().padLeft(4, '0')}-${date.month.toString().padLeft(2, '0')}-${date.day.toString().padLeft(2, '0')}';
}
