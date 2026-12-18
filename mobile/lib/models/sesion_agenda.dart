class SesionAgenda {
  const SesionAgenda({
    required this.codigo,
    required this.cliente,
    required this.asunto,
    required this.inicio,
    required this.estado,
  });

  final String codigo;
  final String cliente;
  final String asunto;
  final String inicio;
  final String estado;

  factory SesionAgenda.fromJson(Map<String, dynamic> json) => SesionAgenda(
        codigo: json['codigo']?.toString() ?? 'Sesión',
        cliente: json['cliente']?.toString() ?? 'Cliente',
        asunto: json['asunto']?.toString() ?? '',
        inicio: json['inicio']?.toString() ?? '',
        estado: json['estado']?.toString() ?? '',
      );
}
