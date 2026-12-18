class Cliente {
  const Cliente({
    required this.id,
    required this.nombre,
    required this.email,
    required this.telefono,
  });

  final int id;
  final String nombre;
  final String email;
  final String telefono;

  factory Cliente.fromJson(Map<String, dynamic> json) => Cliente(
        id: (json['id'] as num?)?.toInt() ?? 0,
        nombre: json['nombre'] as String? ?? 'Cliente',
        email: json['email'] as String? ?? '',
        telefono: json['telefono'] as String? ?? '',
      );
}
