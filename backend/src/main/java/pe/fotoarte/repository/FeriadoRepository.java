package pe.fotoarte.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import pe.fotoarte.model.Feriado;

import java.time.LocalDate;
import java.util.List;

public interface FeriadoRepository extends JpaRepository<Feriado, LocalDate> {

    List<Feriado> findAllByOrderByFecha();
}
