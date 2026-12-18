<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/logo-oscuro.svg">
  <img src="docs/img/logo-claro.svg" alt="Foto Arte" width="320">
</picture>

# ERP Foto Arte

**Sistema web y app móvil distribuidos para el estudio fotográfico Foto Arte, Chiclayo**

Producto Académico Final · Desarrollo de Aplicaciones Distribuidas · USS 2026 · Grupo 05

![Java](https://img.shields.io/badge/Java-21-B07219?logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3.3.5-6DB33F?logo=springboot&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![Flutter](https://img.shields.io/badge/Flutter-Dart_3-02569B?logo=flutter&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Pruebas](https://img.shields.io/badge/pruebas-68_aprobadas-2E7D32)

[Sistema en producción](https://xn--fotoartepiin-jhb.online) · [API documentada en Swagger](https://xn--fotoartepiin-jhb.online/swagger-ui/index.html)

</div>

---

## Integrantes

| Integrante | Rol | Aporte principal |
|---|---|---|
| **Piñin Fernandez Adelith Mabel** | Líder y desarrolladora principal | Backend, web y despliegue |
| **Chapoñan Alayo Rut** | Analista y documentación | Requisitos, modelo matemático e informe |
| **Gonzalez Becerra Cristian Manuel** | Aseguramiento de la calidad | Pruebas JUnit 5 y seguridad |
| **Mori Cumpen Maria Fernanda** | Desarrolladora móvil | App Flutter |

**Docente:** Mg. Vidaurre Flores Miguel Angel

---

## El problema

En temporada alta llegan unas **14 solicitudes por hora** (ventas, cobros, agenda y consultas) y un vendedor atiende **10**. La utilización del mostrador es **ρ = 1.40**: la cola crece sin límite. La información estaba repartida entre Excel, Google Calendar y WhatsApp, y las fotos se entregaban por USB.

## La solución

Un solo sistema distribuido para todo el estudio. Las consultas pasan al autoservicio del cliente (portal web y app) y la utilización del mostrador baja a **ρ = 0.35**.

- **5 roles** con permisos propios: administrador, vendedor, fotógrafo, editor y cliente.
- **Web y app** que usan la misma API REST con JWT.
- **Flujo cerrado:** venta, cuotas, sesión, fotos, edición, cobro con boleta electrónica y entrega.

---

## Arquitectura

<p align="center"><img src="docs/img/arquitectura.svg" alt="Arquitectura distribuida de Foto Arte" width="100%"></p>

| Capa | Tecnología |
|---|---|
| Presentación | React 18 + Vite (web) · Flutter (app móvil) |
| Aplicación | Spring Boot 3.3.5, Java 21: 24 controladores y 134 endpoints REST |
| Seguridad | JWT sin estado, permisos por rol, BCrypt y bloqueo tras 3 intentos |
| Datos | PostgreSQL 18 con 45 tablas, acceso con JPA y JdbcTemplate |
| Infraestructura | Docker Compose, Nginx, Caddy y Cloudflare Tunnel (HTTPS) |

Vistas detalladas: [arquitectura lógica](docs/arquitectura/arquitectura-logica.png) · [arquitectura física](docs/arquitectura/arquitectura-fisica.png) · [diagrama de clases](docs/diagrama-clases.md)

---

## Proceso de negocio (BPMN)

<p align="center"><img src="docs/img/proceso-venta.svg" alt="Proceso de venta de una sesión fotográfica en BPMN" width="100%"></p>

El servidor rechaza con **409** una sesión que se cruza con otra del mismo fotógrafo, y las fotos editadas solo se entregan cuando el cliente terminó de pagar.

---

## Estructura del repositorio

```
├── backend/     API REST Spring Boot, Swagger y pruebas JUnit 5
├── frontend/    Web React + Vite, servida por Nginx
├── mobile/      App móvil Flutter que consume la misma API
├── database/    Scripts SQL de PostgreSQL 18, del 01 al 29, en orden
├── deploy/      docker-compose.yml, Caddyfile y .env.example
└── docs/        Arquitectura, diagramas, informe y guion del video
```

---

## Cómo ejecutarlo

**Requisitos:** Docker y Docker Compose.

```bash
cd deploy
cp .env.example .env          # completar DB_PASSWORD y JWT_SECRET
docker compose up -d --build
```

La base se crea sola con los scripts de `database/` la primera vez. La web queda en `http://localhost:8081`.

**App móvil** (Flutter 3.x):

```bash
cd mobile
flutter pub get
flutter run
```

---

## Pruebas

```bash
cd backend
mvn test
```

**68 pruebas, 0 fallos.** Hay pruebas unitarias del plan de pagos, de las reglas de cobro, del monto en letras y del plan de producción, y pruebas de la API de autenticación, caja, galerías, reservas, identificación y usuarios.

---

## Seguridad

- Contraseñas cifradas con **BCrypt** y cuenta bloqueada tras 3 intentos fallidos.
- **JWT** con permisos por rol en cada endpoint.
- Todo el tráfico por **HTTPS**. La API y la base de datos no se exponen a Internet.
- Consultas parametrizadas contra la inyección SQL.
- Datos personales tratados según la **Ley N.° 29733**.
- Las claves viven solo en `.env` en el servidor y nunca en el repositorio.

---

## Documentos

- Informe del Producto Académico Final: [PDF](docs/entrega/Informe_EP_FOTOARTE_GRUPO05.pdf) · [Word](docs/entrega/Informe_EP_FOTOARTE_GRUPO05.docx)
- [Diapositivas de la exposición](docs/entrega/Diapositivas_EP_FOTOARTE_GRUPO05.pdf)
- [Guion del video](docs/entrega/Guion_Video_FOTOARTE_GRUPO05.pdf)

<div align="center"><sub>Grupo 05 · Universidad Señor de Sipán · 2026</sub></div>
