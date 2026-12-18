-- Foto de perfil de cada cuenta. Va aparte para no cargarla en cada petición.
CREATE TABLE IF NOT EXISTS usuario_fotos (
    usuario_id BIGINT PRIMARY KEY REFERENCES usuarios(id) ON DELETE CASCADE,
    foto TEXT NOT NULL,
    actualizado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
