# Programa de discursos públicos — Dashboard

Dashboard web (Google Apps Script) para el programa de discursos públicos de la **Congregación El Río, Panajachel (#1917)**.

Lee la hoja de cálculo que ya usa el encargado **sin modificarla**. El encargado sigue trabajando en su documento de siempre y el dashboard muestra la información ordenada, en computadora y en teléfono.

![Ícono](assets/icon192.png)

## Qué hace

| Pestaña | Contenido |
|---|---|
| Resumen | Próximo discurso, indicadores del año y alertas |
| Por cubrir | Domingos sin orador asignado |
| Programa | Programa completo con seguimiento (confirmado, avisado, bosquejo enviado) |
| Oradores | Discursantes, sus bosquejos y su disponibilidad |
| Temas | Bosquejos, cuándo se dieron por última vez y cuáles faltan |
| Intercambios | Salidas y visitas con otras congregaciones |
| Anfitriones | Hospitalidad por grupo |
| Grupos | Superintendentes y auxiliares de grupo |
| Generar | Arma el programa del mes: presidente, lector y hospitalidad, repartidos de forma equilibrada |
| Imprimir | Versión para imprimir |

Además:
- Compartir por WhatsApp, descargar como imagen o PDF, copiar el texto.
- Modo oscuro, tamaño de letra ajustable y búsqueda en todas las pestañas.
- Botón **Instalar** con pasos para Android, iPhone y PC.
- Correo semanal (lunes) y recordatorio (viernes) opcionales.

## Página de entrada (GitHub Pages)

`index.html` en la raíz es una portada con el ícono y un botón **Abrir el programa** que lleva a la aplicación web de Apps Script (el enlace `/exec`). Si se agrega a la pantalla del teléfono, abre el programa directamente. GitHub Pages no puede ejecutar Apps Script: el dashboard real sigue viviendo en Apps Script.

Si cambia el enlace `/exec`, actualícelo en `index.html`.

## Archivos

```
src/
  Code.gs           Servidor: lee la hoja y guarda los datos propios del dashboard
  Index.html        Interfaz completa (HTML, CSS y JavaScript en un solo archivo)
  appsscript.json   Configuración del proyecto (zona horaria Guatemala, acceso web)
assets/
  icon.svg, icon512.png, icon192.png, icon64.png   Ícono del dashboard
```

## Cómo funciona con la hoja

- `SHEET_ID` en `Code.gs` indica qué hoja leer.
- El dashboard **solo lee** la hoja. Lo que el dashboard guarda por su cuenta (seguimiento, asignaciones generadas, ausencias, quién puede ser presidente o lector) va en las *Propiedades del script*, no en la hoja.
- Un nombre **tachado** en la hoja se toma como "no disponible".
- Las pestañas se reconocen por sus nombres y encabezados (Discursos, Programa, Cronograma, Discursantes y sus bosquejos, Lista de conf., Reservaciones, Lista de anfitriones, Sup. de grupos).

## Instalación (copiar y pegar)

1. Abra la hoja y vaya a **Extensiones → Apps Script** (o cree un proyecto en script.google.com).
2. Pegue `src/Code.gs` en *Código.gs*.
3. Cree un archivo HTML llamado **Index** y pegue `src/Index.html`.
4. En **Configuración del proyecto**, ponga la zona horaria **(GMT-06:00) Guatemala**.
5. **Implementar → Nueva implementación → Aplicación web**:
   - Ejecutar como: *Usuario que accede a la aplicación web*
   - Quién tiene acceso: *Cualquier usuario con cuenta de Google*
6. Copie el enlace que termina en `/exec`.

### Carga rápida (recomendado)

En el editor, ejecute una vez `activarCacheRapida`. Desde entonces:
- La hoja se lee una sola vez y se guarda comprimida en la caché de Apps Script (hasta 6 horas).
- Cuando el encargado cambia algo en la hoja, la caché se borra sola y la siguiente visita lee la hoja de nuevo.
- Cada hora se vuelve a preparar la caché para que nadie tenga que esperar.
- El botón **Actualizar** del dashboard siempre lee la hoja de nuevo.

Para quitarlo: `desactivarCacheRapida`.

### Correos automáticos (opcional)

En el editor, ejecute una vez:
- `activarResumenSemanal` → correo cada lunes a las 7:00
- `activarRecordatorioViernes` → recordatorio cada viernes a las 8:00

Para agregar destinatarios, edite `CORREOS_EXTRA` en `Code.gs`. Para detenerlos, use `desactivarResumenSemanal` y `desactivarRecordatorioViernes`.

## Instalación con clasp (opcional, para programadores)

```bash
npm install -g @google/clasp
clasp login
cp .clasp.json.example .clasp.json   # ponga su scriptId
clasp push
```

## Nota importante para editar `Index.html`

Apps Script corta todo lo que sigue a `//` en una línea dentro de `<script>`, **incluso dentro de textos**. No escriba `//` en el código JavaScript. Para direcciones web use, por ejemplo:

```js
'https:' + '/' + '/wa.me/'
```

Revisión rápida antes de subir cambios:

```bash
grep -n "//" src/Index.html   # solo deben salir las 2 líneas <link> de las fuentes (líneas 7 y 8)
```

## Privacidad

`Code.gs` incluye el ID de la hoja y los nombres de las asignaciones de 2026 (`ASIG_INICIAL`). **Mantenga este repositorio privado.**
