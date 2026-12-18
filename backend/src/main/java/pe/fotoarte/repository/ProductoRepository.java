package pe.fotoarte.repository;
import org.springframework.data.jpa.repository.JpaRepository;
import pe.fotoarte.model.Producto;
import java.util.List;
public interface ProductoRepository extends JpaRepository<Producto, Long> { List<Producto> findByActivoTrue(); }
