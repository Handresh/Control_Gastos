# Control de Materiales (PWA)

Aplicación web progresiva (PWA) instalable en **Android** y **PC**, diseñada con estética minimalista inspirada en **macOS** para llevar el control de **abonos**, **gastos de materiales por detalle** y **balance en tiempo real** en **Pesos Chilenos (CLP)**.

## Características principales

- **Múltiples proyectos u obras**: cada proyecto mantiene su propio historial de abonos, gastos y balance independiente.
- **Abonos en Efectivo o Transferencia**:
  - **Efectivo**: ingreso manual del monto, fecha y referencia.
  - **Transferencia**: sube o fotografía el comprobante; Gemini IA extrae automáticamente el monto en CLP, la fecha y el banco/remitente, guardando una copia del comprobante en el dispositivo.
- **Gastos de materiales por detalle**:
  - **Ingreso manual**: nombre del material (con autocompletado de materiales previos), cantidad, unidad de medida (`un`, `kg`, `m`, `m²`, `m³`, `L`, `saco`, etc., o personalizada), valor unitario, total auto-calculado bidireccionalmente y fecha de compra.
  - **Escaneo de boletas con cámara (IA)**: fotografía la boleta y Gemini extrae cada línea de material con su unidad, cantidad, valor unitario, total, comercio y fecha, en una tabla editable antes de guardar.
- **Copia de boletas y comprobantes**: todas las fotos escaneadas se guardan localmente en **IndexedDB**; al tocar cualquier material o abono con comprobante, se abre una ventana flotante con zoom y opción de descarga.
- **Formato numérico chileno (CLP)**: el punto (`.`) separa miles y la coma (`,`) separa decimales.
- **Exportación y respaldo**: descarga reportes de cada proyecto para **Excel (`.csv`)** o respalda/restaura todos tus proyectos en **`.json`**.

## Cómo subir la app a GitHub y publicarla con GitHub Pages

Este repositorio está configurado con rutas relativas (`./`) y `.nojekyll` para publicarse gratis en **GitHub Pages** sin pasos de compilación.

### Opción A: Subir archivos desde la web de GitHub (sin instalar Git)

1. Crea una cuenta o inicia sesión en [GitHub](https://github.com) y presiona **New repository** (`+` arriba a la derecha).
2. Nombra el repositorio (por ejemplo `control-de-materiales`), déjalo **Public** (para GitHub Pages gratuito) y presiona **Create repository**.
3. En la pantalla del repositorio nuevo, haz clic en **uploading an existing file**.
4. Arrastra todo el contenido de la carpeta `Control de gastos`:
   - `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `README.md`, `.gitignore`, `.nojekyll`
   - Carpetas `js/` y `icons/` (si puedes excluir `icons/.keep`, mejor; si no, no afecta la app).
5. Presiona **Commit changes**.
6. Ve a **Settings → Pages** en tu repositorio.
7. En **Build and deployment → Source**, elige **Deploy from a branch**, selecciona la rama **`main`** y la carpeta **`/ (root)`**, y presiona **Save**.
8. En 1 o 2 minutos GitHub te entregará tu URL segura HTTPS (por ejemplo `https://tu-usuario.github.io/control-de-materiales/`).

### Opción B: Subir usando Git desde terminal

Si instalas [Git para Windows](https://git-scm.com/download/win), ejecuta dentro de la carpeta del proyecto:

```bash
git init
git add .
git commit -m "Versión inicial de Control de Materiales PWA"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/control-de-materiales.git
git push -u origin main
```

Luego activa **Settings → Pages** (`main` / `/ (root)`) igual que en el paso 6 de la Opción A.

## Cómo instalarla en tu Android

1. Abre la URL HTTPS de GitHub Pages en **Google Chrome** en tu teléfono Android.
2. Toca el menú `⋮` de Chrome y selecciona **Agregar a la pantalla principal** o **Instalar aplicación**.
3. Ábrela desde el ícono en tu pantalla de inicio.

## Cómo activar el escaneo con IA (Gemini API)

1. Ingresa a [Google AI Studio](https://aistudio.google.com/apikey) y genera una **API Key** gratuita.
2. En la app, abre la pestaña **Ajustes**, pega tu clave en **Gemini API Key**, presiona **Guardar clave** y luego **Probar conexión**.

## Privacidad y seguridad

- Este repositorio **no contiene ninguna API Key ni datos personales**.
- Tu clave de Gemini, tus proyectos, abonos, gastos y copias de boletas/comprobantes se almacenan únicamente en el navegador de tu propio dispositivo (`localStorage` e `IndexedDB`).
