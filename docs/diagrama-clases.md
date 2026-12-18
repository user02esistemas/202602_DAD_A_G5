# Diagrama de clases — ERP Foto Arte

Diagrama del ERP con las clases **reales** del backend: usuarios y
permisos, clientes, agenda, catálogo y ventas.

Los atributos salen de los modelos JPA (`backend/.../model`), de los DTO
(`backend/.../dto`) y de las tablas de `database/`; las operaciones, de los
servicios que las ejecutan de verdad.

---

## Diagrama

```mermaid
classDiagram
    %% ── Usuarios y permisos ──────────────────────────────
    class Usuario {
        -Long id
        -String nombre
        -String usuario
        -String email
        -String password
        -String telefono
        -Rol rol
        -Boolean activo
        +login(datos: LoginRequest) LoginResponse
        +permisos() List~String~
    }

    class Rol {
        -Integer id
        -String nombre
        -String descripcion
        -Set~Permiso~ permisos
    }

    class Permiso {
        -Integer id
        -String codigo
        -String descripcion
    }

    %% ── Clientes ─────────────────────────────────────────
    class Cliente {
        -Long id
        -TipoCliente tipo
        -String documentoTipo
        -String documentoNumero
        -String nombre
        -String telefono
        -String email
        -Long usuarioId
        -Boolean activo
        +crear(datos: ClienteGuardarDTO) ClienteDTO
        +buscar(texto: String) List~ClienteDTO~
    }

    %% ── Agenda ───────────────────────────────────────────
    class Sesion {
        -Long id
        -Cliente cliente
        -Usuario fotografo
        -String asunto
        -LocalDateTime inicio
        -LocalDateTime fin
        -EstadoSesion estado
        -DestinoSesion destino
        -TipoSesion tipo
        -String enlaceMeet
        -Long ventaId
        +crear(guardar: SesionGuardarDTO) SesionDTO
        +reprogramar(sesiones: List~SesionVentaDTO~) void
    }

    %% ── Catálogo ─────────────────────────────────────────
    class Paquete {
        -Long id
        -String nombre
        -BigDecimal precio
        -String componentesJson
        -Boolean activo
    }

    class Servicio {
        -Long id
        -String nombre
        -BigDecimal precio
        -Integer cantidadFotos
        -Boolean activo
    }

    class Producto {
        -Long id
        -String nombre
        -BigDecimal precio
        -Integer cantidadFotos
        -String imagenesJson
        -Boolean activo
    }

    %% ── Ventas ───────────────────────────────────────────
    class Venta {
        -Long id
        -Long clienteId
        -String estado
        -LocalDateTime creadoEn
        +crear(datos: VentaGuardarDTO) VentaDTO
        +cobrar(cobro: CobroDTO) VentaDTO
        +eliminar(id: Long) void
        +ver(id: Long) VentaDTO
        +listar() List~VentaDTO~
    }

    class DetalleVenta {
        -Long paqueteId
        -BigDecimal total
        -Integer participantes
        -String modalidadPago
        +calcularTotal() BigDecimal
        +aplicarCobro(monto: BigDecimal) void
    }

    class VentaCuota {
        -Long id
        -Integer numero
        -BigDecimal monto
        -BigDecimal pagado
        -LocalDate vencimiento
        -String estado
        +aplicarCobro(monto: BigDecimal) void
    }

    class VentaPago {
        -Long id
        -LocalDate fecha
        -BigDecimal monto
        -String metodo
        -String comprobante
        +validarComprobante(comprobante: String) boolean
    }

    class VentaComponente {
        -Long id
        -String tipo
        -Long componenteId
        -Integer cantidad
        -BigDecimal precioAplicado
    }

    Usuario "0..*" --> "1" Rol : tiene
    Rol "0..*" --> "0..*" Permiso : autoriza
    Cliente "0..1" --> "0..1" Usuario : enlaza cuenta (rol cliente)
    Cliente "1" --> "0..*" Venta : registra
    Venta "1" *-- "1" DetalleVenta : describe en
    DetalleVenta "1" --> "0..1" Paquete : referencia
    DetalleVenta "1" *-- "1..*" VentaCuota : reparte el total en
    DetalleVenta "1" *-- "1..*" VentaPago : cobra (historial)
    DetalleVenta "1" *-- "1..*" VentaComponente : desglosa en
    Cliente "1" --> "0..*" Sesion : atiende a
    Sesion "0..*" --> "0..1" Venta : agenda (ventaId)
    Sesion "0..*" --> "0..1" Usuario : Notifica
    VentaComponente "0..*" ..> "0..1" Servicio : «SERVICIO»
    VentaComponente "0..*" ..> "0..1" Producto : «PRODUCTO»
    Paquete "0..*" ..> "0..*" Servicio : incluye (componentes_json)
    Paquete "0..*" ..> "0..*" Producto : incluye (componentes_json)
```

## Notas de lectura

- **`DetalleVenta` no tiene tabla propia**: es la vista de detalle de la
  venta (en el backend vive dentro de `VentaDTO`) y agrupa lo que la venta
  incluye: paquete, cuotas, pagos y componentes. Equivale al
  `DetalleCotizacion` del diagrama del enunciado.
- **Rombo ◆ = composición**: `DetalleVenta` no existe sin su `Venta`, y
  `VentaCuota`, `VentaPago` y `VentaComponente` no existen sin su detalle
  (por eso el DELETE de una venta con cobros está prohibido y las tablas
  hijas usan `ON DELETE CASCADE`).
- **Punteado `«SERVICIO»`/`«PRODUCTO»`**: referencia polimórfica por tipo +
  id, sin clave foránea (`venta_componentes`, `componentes_json`).
- **JPA vs JdbcTemplate**: son entidades JPA `Cliente`, `Sesion`, `Usuario`,
  `Rol`, `Permiso` y `Producto`; en cambio `Venta`, sus tablas hijas y el
  catálogo `Paquete`/`Servicio` se manejan con `JdbcTemplate`.
- `pagado` y `saldo` de `Venta` son derivados (suma de pagos), no columnas.
- El **pago inicial obligatorio** garantiza `1..*` pagos en toda venta.
