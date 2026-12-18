package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pe.fotoarte.model.Sesion;

import java.time.LocalDateTime;
import java.util.List;

/** Repositorio de la agenda: listado por fecha y detección de solapes. */
public interface SesionRepository extends JpaRepository<Sesion, Long> {

    List<Sesion> findAllByOrderByInicioAsc();

    /** Entre dos instantes (inclusive), para pintar un mes o un día. */
    List<Sesion> findByInicioGreaterThanEqualAndInicioLessThanEqual(
            LocalDateTime desde, LocalDateTime hasta);

    List<Sesion> findByEstadoOrderByInicioAsc(pe.fotoarte.model.EstadoSesion estado);

    /** Sesiones por realizar (la lista «Ver sesiones»), las sin fecha primero. */
    List<Sesion> findByEstadoInOrderByInicioAsc(
            java.util.Collection<pe.fotoarte.model.EstadoSesion> estados);

    /**
     * ¿Hay otra Sesión que ocupe ese tramo con el MISMO fotógrafo?
     * Las canceladas y las reprogramadas no ocupan horario.
     */
    @Query(value = """
           SELECT c.* FROM sesiones c
            WHERE c.fotografo_id = :fotografo
              AND c.id <> COALESCE(:excluida, -1)
              AND c.estado NOT IN ('CANCELADA', 'REPROGRAMADA')
              AND c.inicio < :fin
              AND c.fin + c.regreso_minutos * INTERVAL '1 minute' > :inicio
           """, nativeQuery = true)
    List<Sesion> solapesDelFotografo(@Param("fotografo") Long fotografo,
                                   @Param("inicio") LocalDateTime inicio,
                                   @Param("fin") LocalDateTime fin,
                                   @Param("excluida") Long excluida);

    @org.springframework.data.jpa.repository.Query(
            value = "SELECT COUNT(*) FROM galeria_fotos WHERE sesion_id = ?1", nativeQuery = true)
    long contarFotos(Long id);
}
