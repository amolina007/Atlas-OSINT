# Respaldo de fuentes 403 · solo dev

La solicitud manual de síntesis intenta recuperar el original. Si falla (incluido 403), busca documentos públicos del mismo hecho mediante consultas deterministas. No usa IA para crear consultas ni trata titulares/descripciones como evidencia.

Cambios: ranking por términos concretos y fechas (máximo siete días entre publicaciones; sin confundir publicación con fecha del hecho), exclusión del dominio original y sus alias www, deduplicación por medio/titular/fecha, hasta dos artículos por otro medio antes de comprobarlos. Máximo nueve candidatos, tres lecturas concurrentes, tres documentos y 18 s de descubrimiento. Se propaga el aborto a las lecturas HTTPS sin quitar la protección de IP pública, dominio, HTTPS o titular.

La selección con IA exige coincidencia de protagonistas, hecho, lugar y fecha, y debe citar un párrafo real del documento. Índices solos, citas inexistentes o párrafos incorrectos se rechazan antes de redactar. La generación y auditoría posteriores usan únicamente esos documentos. El lector atribuye la cobertura a los medios alternativos y conserva sus enlaces y fechas. No se afirma corroboración independiente solo porque existan varios medios.

Solo una nueva acción del lector puede revisar un fallo guardado de la lógica anterior. Se conserva el nuevo cooldown después; los jobs no disparan esa revisión por la nueva versión. Las síntesis válidas siguen en v1 y no se crea otro caché. No se cambian los módulos del cliente bajo demanda ni se reactiva observeReadingPreparation.

Pruebas: 41 específicas, con proveedor simulado para los casos 403, mismo tema/otro episodio, citas fabricadas, sin texto, preservación de fuentes, caché, cooldown y carga manual. La comprobación real se detalla a continuación; no se equiparan los fixtures con fuentes reales.

Sin main, producción, cambios de plan, facturación, variables o bases de datos.

## Verificación real del 29 de noviembre de 2026

Despliegue `6b0c9b39fbafd1d320d4a720`, commit `ef05aff82903b1cc3fcd67e0015aaef3205ebdbf`, listo en Netlify como `branch-deploy`, rama `dev`.

Caso: «Filtran 2.000 millones de credenciales sin cifrar», El Ecosistema Startup (publicación 29/11/2026 18:06:41 UTC), id `a1bcd3d329a1e00a383509a3c5c4cdd7527e920815dcbeaec53db1c6c573d80a`. El diagnóstico sin IA confirmó HTTP 403 del original y recuperó texto de RedesZone: https://www.redeszone.net/noticias/seguridad/expressvpn-2000-millones-credenciales-expuestas/ (25/11/2026 09:04:23 UTC). Se preservan ambas fechas distintas.

Una solicitud explícita a través de `https://dev.convergenciaaura.cl/atlas/.netlify/functions/news-summary` devolvió `ready`, `alternative: true`, `coverage.originalStatus: 403`, un candidato coincidente, dos puntos de resumen y dos de contexto con citas a RedesZone. Generada a las 21:41:23.013 UTC; espera HTTP de 14,75 s. Repetición: 0,66 s, cabecera `X-Atlas-Summary-Cache: memory`, respuesta y fecha idénticas. No se forzó regeneración ni se invalidaron entradas válidas. Un solo ensayo de generación real; diagnósticos previos sin IA.

Los tests verifican ausencia de llamadas antes de pedir la síntesis, promesa compartida por doble toque, almacenamiento local persistente y reintento manual con cooldown. Esta comprobación HTTP no equivale a una inspección visual en dispositivos físicos. La suite completa previa registró dos fallos ajenos al cambio (expectativa antigua del quinto botón y MutationObserver en war-reports); las 41 pruebas específicas pasan.
