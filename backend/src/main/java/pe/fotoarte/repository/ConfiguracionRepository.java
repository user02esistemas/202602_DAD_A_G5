package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pe.fotoarte.model.Configuracion;

import java.util.Optional;

public interface ConfiguracionRepository extends JpaRepository<Configuracion, String> {

    Optional<Configuracion> findByClave(String clave);
}
