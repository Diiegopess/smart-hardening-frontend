# React + TypeScript + Vite

## Sistema visual SmartHardening

La paleta de [la guia](../guia_estilos_y_paleta.txt) se centraliza en
[tailwind.config.js](./tailwind.config.js):

| Utilidad | Valor / uso |
| --- | --- |
| `bg-brand`, `text-brand`, `ring-brand` | `#162640`, azul marino, acentos e interacciones |
| `hover:bg-brand-hover` | `#0E1A2D`, hover de acciones primarias |
| `text-foreground` | `#0A0A0A`, texto principal casi negro |
| `text-secondary` | `#475569`, etiquetas y texto secundario |
| `bg-canvas` | `#F8FAFC`, fondo de la aplicacion |
| `bg-surface` | `#FFFFFF`, tarjetas y modales |
| `border-ui`, `divide-ui` | `#E2E8F0`, bordes y separadores |
| `bg-muted` | `#EFF3F8`, campos y fondos secundarios |
| `bg-code` | `#101B2C`, codigo y editores JSON |

La paleta se inspira en el nuevo logo azul marino y negro. `#162640` es un tono
representativo medido en la imagen compartida, no una especificacion vectorial
exacta; los tonos de hover y de soporte se derivan para la interfaz.
Esta actualizacion no reemplaza los archivos de imagen de marca existentes.

El fondo global se define en [index.css](./src/index.css) con un SVG en data-URI,
sin depender de una imagen externa. Usa `<pattern patternUnits="userSpaceOnUse">`
para dibujar cubos isometricos con lineas de 0.75 px en `#E2E8F0` sobre blanco.
La tesela de 64 x 110.8512 px se repite sin cortes en ambos ejes, sin estirarse,
y acompana el scroll al crecer el contenido. Los contenedores de
pagina son transparentes para dejar visible el patron; las tarjetas, modales y
fondos secundarios conservan sus superficies. La pantalla de login es la
excepcion: mantiene el fondo gris original y el fondo propio del panel de marca,
sin mostrar el patron global.

`font-sans` utiliza Manrope y `font-mono`, Fira Code. Las fuentes y sus licencias
se distribuyen con los paquetes `@fontsource`, sin peticiones a servidores de
fuentes externos. Se cargan los subconjuntos latinos con pesos 400, 500, 600 y 700
y `font-display: swap`. La base usa 400, los botones 500 y los titulos 700.
[Button](./src/shared/components/Button.tsx) comparte el estilo de las acciones
primarias de autenticacion y de los encabezados de las paginas.

Las clases semanticas se aplican en paginas, tablas, formularios y modales.
Los colores de errores, exitos, advertencias, informacion, roles y categorias
tecnicas se conservan; no deben sustituirse globalmente por el color corporativo.
El widget oficial de Google mantiene sus estilos propios.

## Formulario de inicio de sesion

[LoginPage](./src/pages/LoginPage.tsx) utiliza dos columnas iguales desde el
breakpoint `md` y una columna en movil. El panel de marca centra el logo completo
sobre [el fondo disponible en PNG](./src/assets/backgrounds/loggin_background.png);
el panel derecho centra una tarjeta blanca con el formulario y la recuperacion
de contrasena. Conserva los mensajes de sesion y el modal de aprobacion pendiente.

[LoginForm](./src/domains/auth/components/LoginForm.tsx) agrupa el acceso con
correo y contrasena y el boton oficial de Google, separado por un divisor.
Los campos conservan la validacion y el autocompletado del navegador; durante
el envio se deshabilita el boton principal y los errores se muestran como alertas.
Google usa su widget oficial en espanol, con fondo blanco, borde e icono a la
izquierda, sin cambiar el intercambio de credenciales con el backend.
El captcha sigue limitado a la recuperacion de contrasena, donde lo exige el
flujo actual; no se solicita para iniciar sesion.

## Listados de Clientes y Dispositivos

### Snapshots por perfil del sistema

Al registrar un dispositivo en linea o mediante `.conf`, el backend evalua cada
perfil del sistema habilitado y guarda un reporte maestro por perfil (chasis y
particiones). La actualizacion de `.conf` renueva todos esos snapshots.
El dispositivo y los reportes se confirman en una sola transaccion; si falla una
evaluacion o no hay perfiles habilitados, el registro/actualizacion falla.

En el detalle, las metricas frente a los datos del dispositivo conservan el
nombre de cada perfil del JSON, sin agrupar por estandar. Seleccionar una metrica
cambia el resumen, hallazgos, ambitos y exportacion al reporte correspondiente.
El porcentaje es el score consolidado guardado, no solo el del chasis global.
La fecha mostrada en la metrica es la de la auditoria, sin hora.

En Opciones (tres puntos), los dispositivos en linea habilitados ofrecen
Actualizar con permiso `hardening:execute`. Ejecuta nuevamente todos los perfiles
del sistema habilitados, usando sus reglas actuales y consultando el dispositivo
en vivo. No altera su configuracion ni reemplaza los reportes historicos.
Se muestra progreso, se bloquea la repeticion durante la ejecucion y los errores
se notifican explicitamente. Los equipos `.conf` conservan su carga de backup
con permiso `devices:update`.

`POST /hardening/devices/{device_id}/snapshots/system` valida el acceso asignado,
la conexion activa y el permiso de ejecucion. Guarda todos los snapshots en una
transaccion: si un perfil falla, no confirma resultados parciales. Devuelve
`{ report_id, profile_id, profile_name, score }` por perfil evaluado.
Tras completarse, la vista recarga las metricas si el detalle esta abierto.

`GET /hardening/devices/{device_id}/snapshots/system` devuelve una lista de
`{ profile_id, profile_name, standard, snapshot }` para los perfiles del sistema
habilitados, con el ultimo reporte maestro de cada uno o `snapshot: null`.
Usa los mismos permisos y restricciones de acceso al dispositivo que el endpoint
singular de ultimo snapshot, que se conserva por compatibilidad.
La consulta nunca ejecuta auditorias. Equipos antiguos sin un reporte asociado
al perfil muestran "Sin snapshot guardado"; no se hace backfill automatico ni
se sustituye una metrica faltante por cero o por otro perfil.

Los registros se presentan como filas tarjeta: superficies blancas independientes,
separacion vertical de 12 px, sombra suave y cuatro esquinas marino permanentes
de 16 px con trazo de 3 px. El encabezado es rectangular, sin redondeado,
y mantiene las columnas alineadas.
El modal de equipos de un cliente usa `record-card-table` con la variante
`record-card-table-plain`: conserva las filas y etiquetas moviles, sin marcos
de esquinas ni columna de estado. Las demas tablas mantienen los estados,
permisos, acciones y seleccion de dispositivos mediante mouse o teclado.
Las columnas se ajustan al ancho disponible y las acciones pasan a varias lineas
sin ocultar contenido ni necesitar desplazamiento horizontal. Por debajo de 768 px,
cada tarjeta apila sus campos con etiquetas, manteniendo la estructura de tabla.
El listado de dispositivos muestra dispositivo/host, topologia, FortiOS/serial,
particiones, estado y acciones; no incluye la columna de hardware/capacidades.
El listado ofrece tres vistas: `Todos los dispositivos`, `Dispositivos en línea`
y `Dispositivos fuera de línea`. Las dos ultimas filtran por origen de registro usando
`isConfigFileDevice`; "en linea" no implica una comprobacion de conectividad.
Cada vista conserva las mismas columnas y acciones, y la seleccion se mantiene
al volver del snapshot. El registro online y la carga de backup son acciones
separadas, disponibles con `devices:create`, sin titulo ni descripcion visibles.
El listado de clientes muestra empresa, contacto, tecnicos, dispositivos, estado
y acciones; contacto muestra solo el correo, o "Sin correo" si no existe.
El ID fiscal y el telefono se conservan en los datos y formularios, no en la tabla.
Tecnicos y dispositivos se presentan como texto clicable sin fondo ni borde,
con foco visible. Dispositivos muestra el recuento de equipos visibles del cliente
(por ejemplo, "4 dispositivos"), consultando todas las paginas del listado.
Si falla la consulta se informa el error, sin sustituirlo por un recuento cero.
La pagina de clientes muestra una tarjeta "Administracion de clientes" solo para
ADMIN, SUPERADMINISTRADOR o superusuarios. Su unica accion es "Registrar cliente",
que requiere ademas `clients:create`. No se muestra el boton Refrescar.
La tarjeta administrativa es rectangular, sin esquinas decorativas ni redondeadas,
con borde sutil, sombra suave y tipografia Manrope: titulo 700 y descripcion 400.
Dispositivos y Usuarios usan la misma tarjeta administrativa con descripcion.
Se conservan ambos registros de dispositivos, sus tres vistas y el refresco de usuarios.
El listado de usuarios comparte las filas tarjeta con esquinas y encabezados rectos,
sin recortar los desplegables. Particiones, rol y estado se consultan como texto
clicable sin fondo ni borde, con foco visible y los controles existentes.
El estado administrativo de clientes, dispositivos y usuarios se presenta como
"Habilitado" / "Deshabilitado"; las acciones usan "Habilitar" / "Deshabilitar".
Estas etiquetas corresponden al mismo booleano `is_active`, sin cambiar permisos
ni persistencia. En dispositivos no representan conectividad en tiempo real.
En dispositivos, Probar conexion queda visible sin borde ni fondo.
Las demas acciones se agrupan en un menu de tres puntos:
Actualizar (backup), Sincronizar, Editar, Habilitar/Deshabilitar y Eliminar,
segun permisos y origen. Los dispositivos fuera de linea muestran junto al menu
la ultima actualizacion del registro (`updated_at`, o `created_at` si no existe),
con fecha local (dia, mes y año), sin hora. Esta fecha tambien puede cambiar al editar el registro;
no se presenta como fecha exclusiva de carga del backup.
El menu admite flechas, Inicio/Fin, Escape y cierre al pulsar fuera; se dibuja
fuera de la tabla para evitar recortes. La carga y resultado de sincronizacion
siguen visibles en la fila. En clientes, Editar, Habilitar/Deshabilitar y Eliminar
tambien se agrupan en tres puntos; tecnicos y dispositivos siguen en sus columnas.
El encabezado de ambas columnas de acciones se llama "Opciones".
Cada tabla distribuye el 100% de su ancho con colgroup: dispositivos reserva
18% a opciones (antes 26%); clientes 10%, con 24% para nombre y 24% para contacto.
Usuarios mantiene rol y estado en sus selectores, con 24% para nombre, 30%
para correo y 14% para aprobacion. En movil se conserva el apilado con etiquetas.

Los resultados de hardening (en vivo, backup, Ad-hoc), el historico y los
snapshots comparten paneles blancos rectangulares, titulos marinos y metadatos
sin insignias. Los ambitos usan selectores de texto con subrayado activo;
las particiones conservan el morado. PDF y DOCX se agrupan en el menu de
Exportar. Las metricas mantienen colores de cumplimiento y paneles neutros
rectangulares; los estados de hallazgos son texto en negrilla sin enmarcado.
Historico y hallazgos conservan tablas continuas con encabezados rectos y
Opciones; las regiones permiten desplazamiento horizontal con teclado en
pantallas pequeñas, sin ocultar comandos, evidencias ni columnas.
No se modifican analisis, scopes, filtros, ordenacion, remediacion ni payloads
de exportacion. Los timestamps de auditoria conservan hora para trazabilidad.
Actividad aparece con ese nombre en la navegacion y mantiene `/activities`
(con `/audit` como alias). Usa cabecera administrativa y filtros rectangulares.
Sus logs conservan una tabla continua, sin filas tarjeta, incluso en movil:
el contenedor permite desplazamiento horizontal con teclado. Se mantienen los
filtros, exportacion CSV, refresco, detalle y carga progresiva.
Con `clients:update`, la accion `Editar` abre el formulario con los datos actuales
y guarda mediante PATCH; vaciar un campo opcional elimina su valor.

## Barra superior

Clientes (`/clients`) es la pagina de inicio tras autenticar y al pulsar la
marca. La raiz redirige a esa ruta; la vista Dashboard se ha eliminado.
Se conserva el requisito de configurar una contrasena y el permiso `clients:read`.
Si falta ese permiso, se muestra un aviso sin entrar en un bucle de redireccion.

La barra utiliza [el logo compacto recortado](./src/assets/brand/00_Log.png),
y el login [el logo completo recortado](./src/assets/brand/00_Logo_sup_bar.png).
Ambos conservan colores, transparencia y resolucion, con 12 px de margen de seguridad.
El fondo de login se conserva completo y se adapta mediante `bg-cover bg-center`.
El favicon utiliza solo el simbolo del logo, centrado sobre fondo transparente:
[PNG de 256 px](./public/favicon.png) e [ICO de 16, 32 y 48 px](./public/favicon.ico).
Es una copia recortada; no modifica el logo original.
Se eliminaron la copia duplicada del logo y los assets de ejemplo sin referencias.
El ancho del logo en la barra es
128.64 px en movil, 160.8 px desde `md` y 192.96 px desde `lg`, con altura automatica,
limite al ancho disponible y sin compresion por flex.
El logo es un 33 % menor; el padding vertical de 10.5 px y los controles compactos
reducen aproximadamente un 33 % la altura de la barra en escritorio.
En pantallas estrechas la altura sigue adaptandose al salto de linea del contenido.
Logo, navegacion y bloque de usuario comparten una sola barra, con un separador
vertical fino gris (`border-ui`) despues del logo. Los enlaces permiten desplazamiento horizontal
si no caben; en pantallas estrechas los bloques pueden pasar a otra linea.
Solo el enlace activo muestra texto azul marino; los demas mantienen texto neutro.
El boton de cierre de sesion comparte el estilo neutro y el hover de los enlaces.
Los enlaces muestran cuatro esquinas de 8 px con
trazos de 2 px solo al pasar el mouse, mediante gradientes CSS, sin fondo
solido ni elementos decorativos adicionales. `aria-current="page"` conserva
la identificacion semantica de la ruta activa. El foco de teclado es independiente
y se dibuja hacia dentro para evitar recortes. Auditoria apunta a `/activities`;
`/audit` se conserva como alias de redireccion.

[Navbar](./src/shared/components/Navbar.tsx) muestra el logo de marca y el rol
y correo de la sesion, usando el `AuthProvider` existente. Permite sobrescribir
los textos con las props opcionales `role` y `email`, por ejemplo:
`<Navbar role="Administrador del Sistema" email="diiegopess@gmail.com" />`.
Sin props usa los datos autenticados; los roles ADMIN y SUPERADMINISTRADOR,
asi como los superusuarios, muestran "Administrador del Sistema".
La barra permanece oculta sin sesion y conserva los enlaces sujetos a permisos
y el cierre de sesion.

## Resultados de hardening

Las evaluaciones por perfil, Ad-hoc y de archivos de configuracion muestran
el ambito de cada regla junto al nombre de la particion evaluada (por ejemplo,
`VDOM · CONTABLE`). La vista consolidada conserva el nombre por hallazgo,
incluso cuando la misma regla se evalua en varias particiones.
El historial y su detalle reciben `partition_name` del backend; para reportes
en vivo corresponde al nombre actual de la particion registrada. Los resultados
globales se identifican como GLOBAL, sin asignarles una particion.
El backend compone ese nombre en la capa HTTP mediante la fachada publica de
dispositivos, despues de autorizar el acceso; la persistencia de hardening no
importa ni consulta modelos de otros dominios.
Si el nombre no esta disponible, se indica explicitamente en lugar de mostrar
un ID truncado como si fuera el nombre.

Las auditorias lanzadas desde el modulo Hardening (perfiles base, campañas,
evaluaciones personalizadas, auditoria en vivo y auditoria por archivo de
configuracion) son volatiles: el backend responde el informe sin guardar
historial ni snapshot, y la exportacion PDF/DOCX se genera con los datos en
memoria (`POST /hardening/reports/export`). El Historial de Evaluaciones solo
contiene los snapshots guardados al registrar un dispositivo o al actualizarlo
(refresco en vivo con los perfiles del sistema o refresco por `.conf`).

## Hardware e interfaces de dispositivos

La tabla de dispositivos muestra plataforma, modelo, presencia de disco y limite
de VDOMs. Los valores desconocidos no se presentan como ausencia de hardware.
El modal de edicion muestra las VDOMs activas y las interfaces persistidas
con tipo, rol, puerto MGMT y particion. Son datos de solo lectura.
Durante el registro la prueba de conectividad muestra tambien las VDOMs y las
interfaces descubiertas, con su rol y VDOM, aun sin IDs persistidos. Al guardar,
el backend repite el descubrimiento y persiste VDOMs e interfaces en una sola
transaccion antes de publicar el evento de registro. Un fallo de lectura del
inventario impide completar la prueba o registrar un equipo incompleto.

[deviceService.ts](./src/domains/devices/deviceService.ts) adapta los enums del
backend a mayusculas y proyecta las entradas de catalogo de `api_capabilities`
a disponibilidad booleana por recurso, conservando los mapas booleanos existentes.
La compatibilidad con el firmware no garantiza permisos de lectura del token.
Las firmas de creacion/actualizacion no cambian. Al registrar, `platform_type`
es opcional: se envia la plataforma detectada por la prueba de conectividad (en
minusculas, como espera el backend). El resto de metadatos los descubre el
backend; la actualizacion no envia campos de hardware.

## Pruebas

Ejecuta `npm test` para correr las pruebas o `npm test -- --watch` para
trabajar en modo interactivo.

Vitest utiliza jsdom y carga [tests/setup.ts](./tests/setup.ts), que registra
los matchers de jest-dom y limpia el DOM despues de cada prueba.
Se detectan archivos `.test.ts`, `.test.tsx`, `.spec.ts` y `.spec.tsx`,
incluidos los ubicados en subcarpetas `__tests__`.

Para probar componentes, importa `render` y `screen` desde
[tests/test-utils.tsx](./tests/test-utils.tsx). Este render incluye
`MemoryRouter` y el `AuthProvider` real que proporciona `AuthContext`;
puedes pasar `{ initialEntries: ['/devices'] }` para elegir la ruta inicial.
La carga del contexto es asincrona: utiliza consultas `findBy*` o `waitFor`
cuando dependas de su estado final. Si la prueba almacena un token, simula
las llamadas del servicio de autenticacion y limpia el almacenamiento al terminar.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
