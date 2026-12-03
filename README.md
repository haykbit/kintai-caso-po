# Explorador local de monitorización

Interfaz local en español para explorar los CSV de `datos/` y calcular los estados documentales según `reglas-risk.md` v1.2.

## Arranque con Tilt

Requiere Node.js y Tilt instalados. Desde la raíz del proyecto:

```sh
tilt up
```

Tilt instala las dependencias con npm y levanta Vite en <http://127.0.0.1:5174>. No requiere Docker ni conecta servicios externos.

## Arranque directo

```sh
npm install
npm run dev
```

Abre <http://127.0.0.1:5174>. La app lee los cuatro archivos directamente desde `datos/`; no modifica los CSV originales.

Consulta [DECISIONES.md](DECISIONES.md) para los supuestos visibles del cálculo.
