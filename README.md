<div align="center">

<img src="docs/banner.svg" alt="MicroSCZ" width="100%">

### ¿Qué micro me lleva? Las líneas de Santa Cruz de la Sierra en un mapa.

<a href="https://neckhurtttt.github.io/MicroSCZ/"><img src="https://img.shields.io/badge/▶_ABRIR-EL_MAPA-ffe14d?style=for-the-badge&labelColor=07070d" alt="Abrir"></a>
<img src="https://img.shields.io/badge/líneas-61-22e6ff?style=for-the-badge&labelColor=07070d" alt="61 líneas">
<img src="https://img.shields.io/badge/datos-OpenStreetMap-3dff8a?style=for-the-badge&labelColor=07070d" alt="OpenStreetMap">

<img src="docs/captura.png" alt="MicroSCZ" width="860">

</div>

## 🚌 Qué hace

1. **Toca el mapa** en dónde estás (A) y a dónde vas (B).
2. Te dice qué **líneas directas** pasan cerca de los dos puntos, ordenadas por lo que tienes que caminar.
3. Si no hay directa, busca **combinaciones con un transbordo** y te marca dónde cambiar de micro.

También puedes buscar una línea por número o nombre y ver su recorrido. Los puntos A y B se arrastran, y el enlace guarda tu viaje para compartirlo.

## 🗺️ Los datos

Los recorridos salen de **OpenStreetMap**: 61 líneas (micros y trufis) que la comunidad ya mapeó en Santa Cruz. `scripts/extraer.py` lee el extracto de Bolivia de Geofabrik con `pyosmium`, se queda con las rutas dentro de la ciudad, une los tramos y los simplifica (Douglas-Peucker). Una GitHub Action lo vuelve a hacer cada semana.

```sh
curl -LO https://download.geofabrik.de/south-america/bolivia-latest.osm.pbf
uv run --with osmium python scripts/extraer.py bolivia-latest.osm.pbf datos/rutas.json
python3 -m http.server 8000
```

> **Faltan líneas.** Si tu micro no está o cambió de recorrido, se puede agregar en [openstreetmap.org](https://www.openstreetmap.org) y aparece aquí en la siguiente actualización.

Recorridos © colaboradores de OpenStreetMap (ODbL) · mapa base © Esri · Leaflet (BSD-2).

<div align="center"><sub>MICROSCZ · hecho por <a href="https://github.com/NeckHurtttt">NeckHurtttt</a></sub></div>
