package pe.fotoarte.dto;

import pe.fotoarte.model.TipoCliente;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Cliente en lectura.
 *
 * No contiene NINGÚN dato monetario: lo pueden ver todos los roles con
 * `clientes.ver` (incluido el camarógrafo, que sólo necesita saber a qué
 * colegio o persona pertenece una Sesión).
 *
 * `minutosTomaAlumno` / `minutosMeetAlumno` en null = usan la
 * configuración global.
 */
public record ClienteDTO(
        Long id,
        String documentoTipo,
        String documentoNumero,
        TipoCliente tipo,
        String nombre,
        String telefono,
        String email,
        String notas,
        Integer minutosTomaAlumno,
        BigDecimal minutosMeetAlumno,
        /** Cuenta de usuario enlazada (rol cliente); null si no tiene. */
        Long usuarioId,
        List<ClienteDocenteDTO> docentes,
        List<ClienteGradoDTO> grados,
        LocalDateTime creadoEn) {
}
