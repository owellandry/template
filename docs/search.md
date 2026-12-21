# Recomendaciones y búsqueda

## Se compran juntos

`src/domain/catalog/recommend.ts` cuenta la co-ocurrencia en pedidos (sin cancelados ni reembolsados; un pedido
suma una vez por pieza). La ficha de producto muestra `<BoughtTogether>` tras «Te puede gustar» y no sale si no
hay datos. En la demo se calcula con los pedidos locales; con Supabase, la RPC pública `bought_together`
devuelve solo ids de piezas activas y un recuento (sin datos de clientes).

## Búsqueda tolerante a errores

`src/domain/catalog/fuzzy.ts` (distancia de Damerau-Levenshtein y trigramas) se usa desde `searchProducts`:
si la búsqueda exacta no da resultados, se muestran piezas parecidas («lampra» → «Lámpara»), ordenadas por
parecido, y el catálogo avisa con «resultados parecidos». No cambia nada si hay coincidencias exactas.

## Búsqueda semántica (opcional)

- Puerto `EmbeddingProvider` (`src/application/ports/embedding-provider.ts`); adaptador de Workers AI en
  `worker/search-api.ts` (modelo por defecto `@cf/baai/bge-m3`, multilingüe; cámbialo con `AI_EMBEDDING_MODEL`.
  **Verifica en la documentación de Workers AI** que el modelo acepta `{ text: string[] }` y devuelve `{ data }`).
- `GET /api/search?q=texto` → `{ enabled, ids }`: ids de piezas activas ordenadas por similitud coseno con la
  consulta (umbral 0,2, máximo 12). **Desactivado si no hay binding `AI`**: responde `{ enabled: false, ids: [] }`
  y no llama a nada. Para activarlo: `CASA_LOTE_FEATURES=ai` (declara `bindings.ai()`).
- Límites: consulta de 2 a 100 caracteres, 300 piezas, límite de 30 peticiones por minuto y por IP
  (`RL_SEARCH` o memoria). Los vectores de piezas se guardan en memoria del isolate; sin Vectorize cada isolate
  frío vuelve a calcularlos (coste en neuronas de Workers AI: revísalo antes de activarlo con catálogos grandes).
- **No está enlazado en la interfaz**: el catálogo usa la búsqueda normal y tolerante. Para usarlo, llama a
  `/api/search`, y con `reorderByIds(items, ids)` (`src/domain/catalog/semantic.ts`) pon primero esas piezas.
