package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pe.fotoarte.model.Permiso;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PermisoRepository extends JpaRepository<Permiso, Integer> {

    Optional<Permiso> findByCodigo(String codigo);

    List<Permiso> findByCodigoIn(Collection<String> codigos);
}
