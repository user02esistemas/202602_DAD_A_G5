import 'package:flutter/material.dart';

class MensajeDialog {
  static Future<void> show(BuildContext context, String titulo, String mensaje,
      {IconData icono = Icons.check_circle_outline}) async {
    if (!context.mounted) return;
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        icon: Icon(icono, color: const Color(0xFFD9B032)),
        title: Text(titulo),
        content: Text(mensaje),
        actions: [FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Aceptar'))],
      ),
    );
  }
}
