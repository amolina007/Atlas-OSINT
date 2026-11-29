# Reparación del recuperador de síntesis · dev

Caso reproducido: «CRM con IA: qué es y cómo elegir entre HubSpot y Salesforce», El Ecosistema Startup, ID 9a1c56c23e4468e2b37e143befa06b27f3e5770355804819e63c55e0cbed93be.

La respuesta previa era status=brief, sin preview ni texto original, coverage.candidates=0. El artículo existía en el medio pero no estaba en portada/RSS reciente. La búsqueda pública anunciada por el sitio agotaba el plazo de 4,5 s. Con un plazo mayor devolvió un enlace de titular exacto al mismo dominio. El recuperador corregido se probó sin IA: artículo resuelto y 21 párrafos recuperados en 3.806 ms en una repetición con el origen más rápido.

Cambios:
- Solo la búsqueda GET anunciada por el medio permite hasta 10 s. Los otros pasos conservan 4,5 s y las restricciones HTTPS, IP pública, mismo dominio y titular exacto. Los redirects mantienen el plazo elegido y el límite de tres saltos.
- sourceArticle admite un lector inyectado para probar regresiones sin red ni IA.
- Los fallos antiguos se separan por versión del recuperador (`retry/publisher-search-v2/v1/…`). Las síntesis válidas siguen en `v1/…`, sin regenerarlas ni duplicar su caché. Se conservan promesa compartida, cooldown de una hora y caché local existente.
- Respuestas sin texto suficiente identifican source_unresolved/source_insufficient, para diagnóstico, sin fabricar una síntesis a partir del titular.
- No se reactiva observeReadingPreparation, cola, tick ni temporizador; la solicitud sigue siendo explícita. No se modifica main, producción, plan, facturación, variables ni bases de datos.

Validación local: pruebas nuevas para el plazo acotado, rechazo de otros titulares/dominios y recuperación desde fallos antiguos conservando resultados válidos. Pruebas anteriores de carga bajo demanda, doble toque, errores, caché local y Blobs conservadas. La prueba real posterior debe usar un único caso y verificar status ready, fuentes y fecha de generación idénticas al reabrir, con X-Atlas-Summary-Cache stored/memory en la comprobación del servidor.

## Causa confirmada en el entorno remoto

Observability de Netlify registró el 29-11-2026 a las 20:44:03 UTC: host ecosistemastartup.com, HTTP 403, reason Unavailable. La búsqueda local lenta era un problema adicional, pero no explicaba por sí sola el rechazo remoto. No se elude ese bloqueo ni se fabrica una síntesis del titular.

La selección de consultas con IA se retira antes de encontrar evidencia: se usan las consultas deterministas existentes (titular, nombres y palabras clave); únicamente con texto recuperado puede invocarse OpenAI para selección de fuentes, redacción y auditoría. Un medio bloqueado sin otra fuente válida ya no gasta llamadas OpenAI. El diagnóstico `inspect=source` solo admite el host dev; devuelve etapas y conteos, nunca genera texto ni cambia el caché de síntesis.

## Resultado final verificado

La causa remota del caso CRM es HTTP 403 del medio; no se afirma haber generado ese artículo. Se retiraron llamadas de IA previas a encontrar evidencia. Con La Serena Online, la síntesis incompleta se reparó bajo demanda el 2026-11-29T21:06:51.511Z: status ready, dos párrafos de resumen, dos de contexto y una fuente. Generación real: 20,8 s. Segunda lectura memory: 0,61 s, resultado idéntico. Tras un nuevo despliegue: stored de Blobs, 3,87 s, misma fecha y contenido, sin regeneración. Reparar entradas incompletas exige requireContext en la solicitud del lector; los jobs conservan entradas anteriores sin desencadenar una reparación masiva.

36 pruebas específicas correctas. El lector se comprobó en entorno aislado usando la respuesta real; el navegador dejó de estar disponible y no se afirma una prueba visual final. Cliente bajo demanda sin cambios. Deploy de código final 6b0c94827319addf2c013fc3, branch-deploy dev, commit ebb65f2.
