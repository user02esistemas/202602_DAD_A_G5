-- Los dos colegios de ejemplo nacieron sin documento.
-- RUC SIMULADOS (no existen en SUNAT): cámbialos por los reales al editar la ficha.
UPDATE clientes SET documento_tipo = 'RUC', documento_numero = '20600000011'
 WHERE id = 1 AND nombre = 'I.E. José Faustino Carrión' AND documento_numero IS NULL;
UPDATE clientes SET documento_tipo = 'RUC', documento_numero = '20600000029'
 WHERE id = 2 AND nombre = 'Colegio San Martín de Porres' AND documento_numero IS NULL;
