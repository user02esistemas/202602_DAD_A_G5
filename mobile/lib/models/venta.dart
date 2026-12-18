class Venta {
  const Venta({
    required this.codigo,
    required this.cliente,
    required this.total,
    required this.saldo,
    required this.estado,
  });

  final String codigo;
  final String cliente;
  final num total;
  final num saldo;
  final String estado;

  factory Venta.fromJson(Map<String, dynamic> json) => Venta(
        codigo: json['codigo']?.toString() ?? 'Venta',
        cliente: json['cliente']?.toString() ?? 'Cliente',
        total: (json['total'] as num?) ?? 0,
        saldo: (json['saldo'] as num?) ?? 0,
        estado: json['estado']?.toString() ?? '',
      );
}
