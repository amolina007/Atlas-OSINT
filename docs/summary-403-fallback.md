# Respaldo de fuentes 403 · solo dev

La solicitud manual de síntesis intenta recuperar el original. Si falla (incluido 403), busca documentos públicos del mismo hecho mediante consultas deterministas. No usa IA para crear consultas ni trata titulares/descripciones como evidencia.

Cambios: ranking por términos concretos y fechas (máximo siete días entre publicaciones; sin confundir publicación con fecha del hecho), exclusión del dominio original y sus alias www, deduplicación por medio/titular/fecha, hasta dos artículos por otro medio antes de comprobarlos. Máximo nueve candidatos, tres lecturas concurrentes, tres documentos y 18 s de descubrimiento. Se propaga el aborto a las lecturas HTTPS sin quitar la protección de IP pública, dominio, HTTPS o titular.

La selección con IA exige coincidencia de protagonistas, hecho, lugar y fecha, y debe citar un párrafo real del documento. Índices solos, citas inexistentes o párrafos incorrectos se rechazan antes de redactar. La generación y auditoría posteriores usan únicamente esos documentos. El lector atribuye la cobertura a los medios alternativos y conserva sus enlaces y fechas. No se afirma corroboración independiente solo porque existan varios medios.

Solo una nueva acción del lector puede revisar un fallo guardado de la lógica anterior. Se conserva el nuevo cooldown después; los jobs no disparan esa revisión por la nueva versión. Las síntesis válidas siguen en v1 y no se crea otro caché. No se cambian los módulos del cliente bajo demanda ni se reactiva observeReadingPreparation.

Pruebas: 39 específicas, con proveedor simulado para los casos 403, mismo tema/otro episodio, citas fabricadas, sin texto, preservación de fuentes, caché, cooldown y carga manual. La comprobación en vivo se documentará por separado sin equiparar los fixtures con fuentes reales.

Sin main, producción, cambios de plan, facturación, variables o bases de datos.
