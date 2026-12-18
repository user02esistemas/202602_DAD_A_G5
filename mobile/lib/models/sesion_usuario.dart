class SesionUsuario {
  const SesionUsuario({
    required this.token,
    required this.nombre,
    required this.rol,
    required this.email,
  });

  final String token;
  final String nombre;
  final String rol;
  final String email;

  factory SesionUsuario.fromJson(Map<String, dynamic> json) {
    return SesionUsuario(
      token: json['token'] as String? ?? '',
      nombre: json['nombre'] as String? ?? 'Usuario',
      rol: (json['rol'] as String? ?? '').toLowerCase(),
      email: json['email'] as String? ?? '',
    );
  }
}
