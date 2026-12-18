import 'package:flutter/material.dart';

class LogoFotoArte extends StatelessWidget {
  const LogoFotoArte({super.key, this.width = 150});

  final double width;

  @override
  Widget build(BuildContext context) => Image.asset(
        'assets/images/logo.png',
        width: width,
        fit: BoxFit.contain,
        semanticLabel: 'Foto Arte',
      );
}
