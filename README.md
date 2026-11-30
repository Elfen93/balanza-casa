# La balanza de casa

App web instalable (PWA) para repartir las tareas de casa y la carga mental en pareja.

- **App:** https://elfen93.github.io/balanza-casa/
- **Datos:** proyecto de Supabase `balanza-casa` (Tokio). Cada casa tiene una clave secreta que va en el enlace de invitación; todo el acceso pasa por funciones de la base de datos que exigen esa clave.

## Archivos

- `index.html`: página y estilos
- `app.js`: lógica de la app (cálculo del reparto, balanza, sincronización)
- `sw.js`: service worker para instalarla y abrirla sin conexión
- `supabase.js`: cliente de Supabase 2.49.4 (solo para el aviso en tiempo real entre móviles)
- `manifest.webmanifest` e iconos

Para publicar cambios basta con subirlos a `main`: GitHub Pages despliega solo. Si cambias archivos de la app, sube también el número de `CACHE` en `sw.js`.
