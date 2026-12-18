package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pe.fotoarte.model.Cliente;
import pe.fotoarte.model.TipoCliente;

import java.util.List;

/** Repositorio de clientes — alta, búsqueda por nombre y filtro por tipo. */
public interface ClienteRepository extends JpaRepository<Cliente, Long> {

    List<Cliente> findByActivoTrue();

    @Query(value = """
        SELECT * FROM clientes
         WHERE activo AND regexp_replace(documento_numero COLLATE "C", '[[:space:]]', '', 'g') = :numero
         ORDER BY id
        """, nativeQuery = true)
    List<Cliente> buscarDocumentoActivo(@Param("numero") String numero);

    List<Cliente> findByActivoTrueAndTipo(TipoCliente tipo);

    List<Cliente> findByActivoTrueAndNombreContainingIgnoreCase(String nombre);

    List<Cliente> findByActivoTrueAndDocumentoNumero(String documentoNumero);

    List<Cliente> findByActivoTrueAndTipoAndDocumentoNumero(TipoCliente tipo, String documentoNumero);

    List<Cliente> findByActivoTrueAndTipoAndNombreContainingIgnoreCase(
            TipoCliente tipo, String nombre);

    /** Para impedir duplicados al crear. */
    boolean existsByNombreIgnoreCaseAndActivoTrue(String nombre);

    /** Para impedir duplicados al editar (excluyéndose a sí mismo). */
    boolean existsByNombreIgnoreCaseAndActivoTrueAndIdNot(String nombre, Long id);
}
