# Sistema visual de TaxiTrack

- `design.css` recupera la paleta gris/pizarra, los acentos esmeralda y las superficies translúcidas de antes del punto 9. Mantiene las clases semánticas actuales. Tema claro u oscuro según preferencia del dispositivo al primer uso; `ThemeButton` conserva la elección en el navegador y la aplica en todas las rutas.
- Usar `ui-panel` como contenedor, `ui-card` para un ítem, `ui-toolbar` para filtros y `ui-empty` para listas sin datos. Los fallos y reintentos usan `RequestFeedback`.
- Controles: `ui-field` con etiqueta visible, `ui-button`, `ui-primary` para la acción principal, `ui-danger` para una acción destructiva, `ui-icon` con nombre accesible y `ui-tab` con su estado seleccionado explícito. Usar `ui-badge` con texto; `TripStatusBadge` es la referencia para estados de viajes.
- `ModalDialog` gestiona Escape, foco inicial y vuelta al control que lo abrió; `ConfirmAction` lo reutiliza. No reemplazar botones con elementos de icono clicables. Evitar poner estados sólo en un color.
- Revisar cada vista en ambos temas, desde 360 px, con teclado y contenido ficticio. El fondo animado es opcional; no interfiere con la navegación.
