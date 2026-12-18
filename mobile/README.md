# Foto Arte para Flutter

Aplicación Flutter para Android, organizada en `config`, `models`, `services`, `screens` y `widgets`. La interfaz usa el dorado de Foto Arte y el logo del proyecto.

`lib/config/app_config.dart` define la API `https://xn--fotoartepiin-jhb.online/api`. `ApiClient` concentra las llamadas REST y envía el JWT como Bearer; `TokenStore` lo guarda con `flutter_secure_storage`. El inicio de sesión ofrece «Recordarme» y muestra los errores 401/429 en un diálogo.

El inicio y el menú se adaptan al rol. La primera versión incluye clientes y ventas; esta entrega añade turnos y movimientos de caja, cronograma por rango de fechas, catálogo con imágenes, galerías con selección de favoritas, pagos del portal, perfil y notificaciones. Las pantallas consultan la API al abrirse y permiten actualizar sus datos.

Para abrir en Android, instala Flutter 3.33 o posterior, entra en `mobile/` y ejecuta `flutter pub get` y `flutter run`. Para verificar el código: `flutter analyze`.
