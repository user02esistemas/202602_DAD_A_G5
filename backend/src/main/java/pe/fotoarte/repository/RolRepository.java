package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pe.fotoarte.model.Rol;

import java.util.Optional;

public interface RolRepository extends JpaRepository<Rol, Integer> {

    Optional<Rol> findByNombre(String nombre);
}
