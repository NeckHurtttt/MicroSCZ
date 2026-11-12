#!/usr/bin/env python3
"""Saca las rutas de micro de Santa Cruz de la Sierra de un extracto de OpenStreetMap.
Uso:
  curl -LO https://download.geofabrik.de/south-america/bolivia-latest.osm.pbf
  uv run --with osmium python scripts/extraer.py bolivia-latest.osm.pbf datos/rutas.json
Datos © colaboradores de OpenStreetMap, licencia ODbL.
"""
import json, sys
import osmium

CAJA = (-63.40, -18.05, -62.95, -17.55)  # lon/lat de Santa Cruz y alrededores
TIPOS = {'bus', 'minibus', 'share_taxi', 'trolleybus'}


class Rutas(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.rel, self.ways, self.paradas = [], set(), set()

    def relation(self, r):
        t = r.tags
        if t.get('type') == 'route' and t.get('route') in TIPOS:
            miembros = [(m.type, m.ref, m.role) for m in r.members]
            self.rel.append({'id': r.id, 'tags': dict(t), 'm': miembros})
            for ty, ref, role in miembros:
                if ty == 'w' and role in ('', 'forward', 'backward', 'route'):
                    self.ways.add(ref)
                if ty == 'n' and ('stop' in role or 'platform' in role):
                    self.paradas.add(ref)


class Geo(osmium.SimpleHandler):
    def __init__(self, ways, paradas):
        super().__init__()
        self.want, self.wp = ways, paradas
        self.geom, self.nodos = {}, {}

    def node(self, n):
        if n.id in self.wp and n.location.valid():
            self.nodos[n.id] = (round(n.location.lat, 5), round(n.location.lon, 5), n.tags.get('name', ''))

    def way(self, w):
        if w.id in self.want:
            try:
                self.geom[w.id] = [(round(n.lat, 5), round(n.lon, 5)) for n in w.nodes]
            except osmium.InvalidLocationError:
                pass


def km(a, b):
    import math
    dx = (b[1] - a[1]) * 111.32 * math.cos(math.radians(a[0])); dy = (b[0] - a[0]) * 110.57
    return (dx * dx + dy * dy) ** .5


def dentro(lat, lon):
    return CAJA[0] <= lon <= CAJA[2] and CAJA[1] <= lat <= CAJA[3]


def unir(segmentos):
    """Une los tramos en líneas continuas (dando vuelta los que vienen al revés)."""
    lineas = []
    for s in segmentos:
        if not s:
            continue
        if lineas:
            u = lineas[-1]
            if u[-1] == s[0]: u.extend(s[1:]); continue
            if u[-1] == s[-1]: u.extend(s[-2::-1]); continue
            if len(lineas) == 1 and u[0] in (s[0], s[-1]):  # el primer tramo venía al revés
                u.reverse(); u.extend(s[1:] if u[-1] == s[0] else s[-2::-1]); continue
        lineas.append(list(s))
    return lineas


def simplificar(p, tol=0.00006):
    """Douglas-Peucker (grados ≈ 6 m)."""
    if len(p) < 3:
        return p
    a, b = p[0], p[-1]
    dx, dy = b[1] - a[1], b[0] - a[0]
    L = (dx * dx + dy * dy) ** .5 or 1e-12
    dmax, i = 0, 0
    for k in range(1, len(p) - 1):
        d = abs(dy * (p[k][1] - a[1]) - dx * (p[k][0] - a[0])) / L
        if d > dmax:
            dmax, i = d, k
    if dmax > tol:
        return simplificar(p[:i + 1], tol)[:-1] + simplificar(p[i:], tol)
    return [a, b]


def main():
    pbf, salida = sys.argv[1], sys.argv[2]
    r = Rutas(); r.apply_file(pbf)
    print('relaciones de transporte en Bolivia:', len(r.rel))
    g = Geo(r.ways, r.paradas); g.apply_file(pbf, locations=True)
    rutas = []
    for rel in r.rel:
        segs = [g.geom.get(ref) for ty, ref, role in rel['m'] if ty == 'w' and ref in g.geom]
        puntos = [p for s in segs for p in s]
        if not puntos or sum(dentro(*p) for p in puntos) < .6 * len(puntos):
            continue
        t = rel['tags']
        lineas = [simplificar(l) for l in unir(segs)]
        largo = sum(km(a, b) for l in lineas for a, b in zip(l, l[1:]))
        if largo < 1.5:  # trozos sueltos: no sirven para viajar
            continue
        paradas = [g.nodos[ref][:2] for ty, ref, role in rel['m'] if ty == 'n' and ref in g.nodos]
        rutas.append({
            'id': rel['id'], 'ref': t.get('ref', ''), 'nombre': t.get('name', ''),
            'desde': t.get('from', ''), 'hasta': t.get('to', ''), 'operador': t.get('operator', ''),
            'tipo': t.get('route'), 'color': t.get('colour', ''), 'km': round(largo, 1), 'lineas': lineas, 'paradas': paradas,
        })
    rutas.sort(key=lambda x: (x['ref'].zfill(6), x['nombre']))
    json.dump({'fuente': 'OpenStreetMap (ODbL)', 'rutas': rutas}, open(salida, 'w'), ensure_ascii=False, separators=(',', ':'))
    print('rutas en Santa Cruz:', len(rutas), '· líneas distintas:', len({x['ref'] or x['nombre'] for x in rutas}))


if __name__ == '__main__':
    main()
