"""Make web/static/world.json: country outlines as ready-to-draw SVG paths.

    python3 web/tools/make_world_map.py path/to/countries-110m.json

Input is the public-domain Natural Earth 1:110m country file as packaged by world-atlas
(https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-110m.json). The outlines are
projected once here (Equal Earth, an equal-area projection), so the page needs no map
library. Country names are changed to the ones used in web.v_incidents.
"""
import json
import math
import sys
from pathlib import Path

RENAME = {"United States of America": "United States", "Dem. Rep. Congo": "Democratic Republic Of The Congo",
          "Palestine": "West Bank", "Czechia": "Czech Republic", "Bosnia and Herz.": "Bosnia And Herzegovina",
          "Dominican Rep.": "Dominican Republic", "Côte d'Ivoire": "Ivory Coast"}
WIDTH = 1000
A1, A2, A3, A4, M = 1.340264, -0.081106, 0.000893, 0.003796, math.sqrt(3) / 2


def equal_earth(lon, lat):
    t = math.asin(M * math.sin(math.radians(lat)))
    t2 = t * t
    t6 = t2 * t2 * t2
    x = math.radians(lon) * math.cos(t) / (M * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)))
    y = t * (A1 + A2 * t2 + t6 * (A3 + A4 * t2))
    return x, y


def main():
    topo = json.loads(Path(sys.argv[1]).read_text())
    (sx, sy), (tx, ty) = topo["transform"]["scale"], topo["transform"]["translate"]
    arcs = []
    for arc in topo["arcs"]:  # each arc is delta-encoded
        x = y = 0
        pts = []
        for dx, dy in arc:
            x, y = x + dx, y + dy
            pts.append(equal_earth(x * sx + tx, y * sy + ty))
        arcs.append(pts)
    x0, y1 = equal_earth(-180, 0)[0], equal_earth(0, 84)[1]
    x1, y0 = -x0, equal_earth(0, -58)[1]          # crop Antarctica
    k = WIDTH / (x1 - x0)
    height = round((y1 - y0) * k)

    def ring(indexes):
        pts = []
        for i in indexes:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts.extend(a[1:] if pts else a)
        # a ring that crosses the date line (Russia, Fiji) jumps from one edge to the other:
        # start a new piece there, so no line is drawn across the whole map
        pieces, piece = [], []
        for x, y in pts:
            px = (x - x0) * k
            if piece and abs(px - piece[-1][0]) > WIDTH / 2:
                pieces.append(piece)
                piece = []
            piece.append((px, (y1 - y) * k))
        pieces.append(piece)
        return "".join("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in pc) + "Z" for pc in pieces if len(pc) > 2)

    countries = []
    for g in topo["objects"]["countries"]["geometries"]:
        name = g["properties"]["name"]
        if name == "Antarctica":
            continue
        polygons = [g["arcs"]] if g["type"] == "Polygon" else g["arcs"]
        countries.append({"name": RENAME.get(name, name), "d": "".join(ring(r) for poly in polygons for r in poly)})
    out = Path(__file__).resolve().parents[1] / "static" / "world.json"
    out.write_text(json.dumps({"width": WIDTH, "height": height, "countries": countries}, separators=(",", ":")))
    print(f"{out}: {len(countries)} countries, {WIDTH}x{height}, {out.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
