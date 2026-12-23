# SZAS — tienda y administración

Sitio estático de SZAS con catálogo local de respaldo, Supabase para productos e imágenes, panel privado y pedidos por WhatsApp.

## Publicación

1. Haz una copia de seguridad del repositorio y de la tabla `public.productos`.
2. Sube el contenido de esta carpeta a la raíz del repositorio de GitHub Pages (no subas la carpeta contenedora `SZAS-main`).
3. Comprueba que `supabase-config.js` contiene la URL y la publishable key de tu proyecto. Nunca pongas una `secret` key ni `service_role` en el navegador.
4. En Supabase verifica la tabla, columnas, RLS y políticas de acceso. El catálogo público consulta únicamente productos con `active = true` y `available = true`; el panel requiere sesión autenticada y políticas de escritura restringidas a tu usuario.
5. En Storage verifica que exista el bucket público `imagenes-productos`, con lectura pública y escritura restringida a usuarios autorizados.
6. Prueba primero en una copia o entorno de prueba. Después de publicar, abre la tienda en una ventana privada y revisa también `/admin.html`.

## Administrar productos

- Entra a `/admin.html` con el usuario creado en Supabase Auth.
- Para crear un producto, completa nombre, precio, categoría y tallas.
- Sube la foto principal y, si quieres, fotos generales adicionales.
- Agrega los colores y selecciona las fotografías que corresponden a cada color. Cada galería se guarda dentro de `details.colors[].images` en Supabase Storage.
- Si no necesitas información avanzada, deja el JSON adicional vacío. Si lo usas, debe ser un objeto JSON válido.
- Para ocultar un producto, desmarca “Producto visible en la tienda”. No lo borres si solo quieres retirarlo temporalmente.

## Catálogo local de respaldo

`config.js` conserva un catálogo de respaldo para que la tienda no quede vacía cuando Supabase no responda. Las fotos locales que contiene el paquete están dentro de `imagenes/`.

## Pruebas técnicas realizadas

- Sintaxis JavaScript comprobada con `node --check` en `config.js`, `app.js`, `admin.js` y `supabase-store.js`.
- Referencias a imágenes locales del catálogo comprobadas contra los archivos incluidos.
- La conexión real, las políticas RLS, la autenticación, la subida a Storage y el comportamiento del dominio publicado deben validarse en tu proyecto Supabase/GitHub; no se pueden certificar desde una copia local.
