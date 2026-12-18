package pe.fotoarte.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import pe.fotoarte.service.CajaException;

import java.util.Map;

@RestControllerAdvice
public class CajaErrores {
    @ExceptionHandler(CajaException.class)
    public ResponseEntity<Map<String, String>> error(CajaException e) {
        return ResponseEntity.status(e.estado()).body(Map.of("error", e.getMessage()));
    }
}
