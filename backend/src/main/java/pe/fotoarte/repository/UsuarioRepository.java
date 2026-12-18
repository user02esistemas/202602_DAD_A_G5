package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pe.fotoarte.model.Usuario;

import java.util.Optional;

public interface UsuarioRepository extends JpaRepository<Usuario, Long> {

    @org.springframework.data.jpa.repository.Modifying
    @Query(value = "UPDATE clientes SET nombre = :nombre, email = :email, telefono = :telefono WHERE usuario_id = :id", nativeQuery = true)
    void actualizarFicha(@Param("id") long id, @Param("nombre") String nombre, @Param("email") String email, @Param("telefono") String telefono);

    @Query(value = "SELECT * FROM usuarios WHERE id = :id FOR UPDATE", nativeQuery = true)
    Optional<Usuario> bloquear(@Param("id") long id);

    Optional<Usuario> findByEmail(String email);

    Optional<Usuario> findByUsuario(String usuario);

    /** Login flexible: el mismo valor puede ser correo o nombre de usuario. */
    Optional<Usuario> findByEmailOrUsuario(String email, String usuario);

    boolean existsByEmail(String email);

    boolean existsByUsuario(String usuario);

    /** Cuántas cuentas están dadas de alta con ese rol (para no borrarlo si se usa). */
    long countByRolId(Integer rolId);
}
