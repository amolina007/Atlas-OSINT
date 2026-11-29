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
