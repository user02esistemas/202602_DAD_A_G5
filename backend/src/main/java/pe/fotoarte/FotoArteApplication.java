package pe.fotoarte;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
@org.springframework.scheduling.annotation.EnableScheduling
public class FotoArteApplication {

    public static void main(String[] args) {
        SpringApplication.run(FotoArteApplication.class, args);
    }
}
