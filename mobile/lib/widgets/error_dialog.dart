import 'package:flutter/material.dart';

import '../services/api_client.dart';

class ErrorDialog {
  static Future<void> show(BuildContext context, Object error) async {
    final message = error is ApiException ? error.message : 'Ocurrió un problema. Inténtalo de nuevo.';
    final status = error is ApiException ? error.statusCode : 0;
    String title = 'No se pudo completar';
    if (status == 401) title = 'Datos de acceso incorrectos';
    if (status == 429) title = 'Cuenta bloqueada';
    if (!context.mounted) return;
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        icon: Icon(status == 429 ? Icons.lock_clock : Icons.info_outline, color: const Color(0xFFD9B032)),
        title: Text(title),
        content: Text(message),
        actions: [
          FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Entendido')),
        ],
      ),
    );
  }
}
