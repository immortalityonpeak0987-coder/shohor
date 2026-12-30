"""Fetch OpenStreetMap data for Park Street (Kolkata) and export park_street.json."""

from __future__ import annotations

import hashlib
import json
import math
import pathlib
import re
import urllib.parse
import urllib.request

SOUTH, WEST, NORTH, EAST = 22.548, 88.348, 22.558, 88.360
ORIGIN_LAT = (SOUTH + NORTH) * 0.5
ORIGIN_LON = (WEST + EAST) * 0.5
METERS_PER_DEG_LAT = 111320.0
METERS_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_PATH = ROOT / "data" / "raw" / "park_street_osm.json"
OUT_PATH = ROOT / "public" / "tiles" / "park_street.json"

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
USER_AGENT = "ShohorGame/0.3 (Kolkata open-world browser prototype)"

QUERY = f"""[out:json][timeout:60];
(
  way["highway"]({SOUTH},{WEST},{NORTH},{EAST});
  way["building"]({SOUTH},{WEST},{NORTH},{EAST});
  relation["building"]({SOUTH},{WEST},{NORTH},{EAST});
  way["leisure"="park"]({SOUTH},{WEST},{NORTH},{EAST});
  relation["leisure"="park"]({SOUTH},{WEST},{NORTH},{EAST});
  way["landuse"~"^(grass|recreation_ground)$"]({SOUTH},{WEST},{NORTH},{EAST});
  way["natural"="water"]({SOUTH},{WEST},{NORTH},{EAST});
  relation["natural"="water"]({SOUTH},{WEST},{NORTH},{EAST});
  way["waterway"="riverbank"]({SOUTH},{WEST},{NORTH},{EAST});
);
out body;
>;
out skel qt;"""


def to_local(lat: float, lon: float) -> list[float]:
    x = (lon - ORIGIN_LON) * METERS_PER_DEG_LON
    z = -(lat - ORIGIN_LAT) * METERS_PER_DEG_LAT  # +z south
    return [round(x, 2), round(z, 2)]


def fetch_raw() -> dict:
    if RAW_PATH.exists():
        print(f"Reusing cached raw OSM: {RAW_PATH}")
        return json.loads(RAW_PATH.read_text(encoding="utf-8"))
    RAW_PATH.parent.mkdir(parents=True, exist_ok=True)
    body = urllib.parse.urlencode({"data": QUERY}).encode("utf-8")
    last_err: Exception | None = None
    for url in OVERPASS_URLS:
        try:
            print(f"Fetching Overpass from {url} ...")
            req = urllib.request.Request(url, data=body, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=90) as resp:
                raw_text = resp.read().decode("utf-8")
            RAW_PATH.write_text(raw_text, encoding="utf-8")
            return json.loads(raw_text)
        except Exception as err:
            last_err = err
            print(f"Failed {url}: {err}")
    raise RuntimeError(f"All Overpass endpoints failed: {last_err}")


def parse_height(tags: dict, osm_id: int) -> tuple[float, str]:
    h_raw = tags.get("height", "")
    if isinstance(h_raw, str) and h_raw.strip():
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", h_raw)
        if m:
            val = float(m.group(1))
            if "ft" in h_raw.lower():
                val *= 0.3048
            if 2.0 <= val <= 180.0:
                return round(val, 2), "height"
    lvl_raw = tags.get("building:levels", "")
    if isinstance(lvl_raw, str) and lvl_raw.strip():
        m = re.search(r"([0-9]+(?:\.[0-9]+)?)", lvl_raw)
        if m:
            lvls = float(m.group(1))
            if 0.5 <= lvls <= 60.0:
                return round(lvls * 3.2, 2), "levels"
    digest = hashlib.sha256(str(osm_id).encode("ascii")).digest()
    seeded = 9.0 + (digest[0] / 255.0) * 9.0
    return round(seeded, 2), "seeded"


def ring_from_refs(refs: list[int], nodes: dict[int, tuple[float, float]]) -> list[list[float]]:
    pts = [to_local(*nodes[r]) for r in refs if r in nodes]
    if len(pts) >= 4 and pts[0] == pts[-1]:
        pts.pop()
    return pts


def stitch_ways(way_lists: list[list[int]]) -> list[list[int]]:
    remaining = [w[:] for w in way_lists if len(w) >= 2]
    rings: list[list[int]] = []
    while remaining:
        chain = remaining.pop(0)
        changed = True
        while changed and chain[0] != chain[-1]:
            changed = False
            for i, w in enumerate(remaining):
                if w[0] == chain[-1]:
                    chain.extend(w[1:])
                elif w[-1] == chain[-1]:
                    chain.extend(reversed(w[:-1]))
                elif w[-1] == chain[0]:
                    chain = w[:-1] + chain
                elif w[0] == chain[0]:
                    chain = list(reversed(w[1:])) + chain
                else:
                    continue
                remaining.pop(i)
                changed = True
                break
        if len(chain) >= 4:
            rings.append(chain)
    return rings


def pick_spawn(roads: list[dict]) -> dict:
    # Prefer a point on Park Street closest to tile origin (0, 0)
    best = None
    best_dist = float("inf")
    for prefer_named in (True, False):
        for r in roads:
            if prefer_named and "park street" not in r.get("name", "").lower():
                continue
            if not prefer_named and r["type"] not in ("primary", "secondary", "tertiary"):
                continue
            pts = r["pts"]
            for i in range(len(pts) - 1):
                ax, az = pts[i]
                bx, bz = pts[i + 1]
                mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
                d = mx * mx + mz * mz
                if d < best_dist and (bx - ax) ** 2 + (bz - az) ** 2 > 16.0:
                    best_dist = d
                    best = {"x": round(mx, 2), "z": round(mz, 2), "yaw": round(math.atan2(bx - ax, bz - az), 4)}
        if best is not None:
            return best
    return {"x": 0.0, "z": 0.0, "yaw": 0.0}


def build_tile(data: dict) -> dict:
    nodes: dict[int, tuple[float, float]] = {}
    ways: dict[int, dict] = {}
    rels: list[dict] = []
    for el in data.get("elements", []):
        t = el.get("type")
        if t == "node":
            nodes[el["id"]] = (el["lat"], el["lon"])
        elif t == "way":
            ways[el["id"]] = el
        elif t == "relation":
            rels.append(el)

    roads, buildings, parks, water = [], [], [], []
    counts = {"height": 0, "levels": 0, "seeded": 0}

    for w in ways.values():
        tags = w.get("tags", {})
        refs = w.get("nodes", [])
        if "highway" in tags and len(refs) >= 2:
            pts = [to_local(*nodes[r]) for r in refs if r in nodes]
            if len(pts) >= 2:
                roads.append({"type": tags["highway"], "name": tags.get("name", ""), "pts": pts})
        if "building" in tags and len(refs) >= 4:
            outer = ring_from_refs(refs, nodes)
            if len(outer) >= 3:
                h, src = parse_height(tags, w["id"])
                counts[src] += 1
                buildings.append({"outer": outer, "holes": [], "height": h, "src": src})
        if tags.get("leisure") == "park" or tags.get("landuse") in ("grass", "recreation_ground"):
            outer = ring_from_refs(refs, nodes)
            if len(outer) >= 3:
                parks.append(outer)
        if tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
            outer = ring_from_refs(refs, nodes)
            if len(outer) >= 3:
                water.append(outer)

    for rel in rels:
        tags = rel.get("tags", {})
        members = rel.get("members", [])
        outers = [ways[m["ref"]]["nodes"] for m in members if m.get("type") == "way" and m.get("role") in ("outer", "") and m["ref"] in ways]
        inners = [ways[m["ref"]]["nodes"] for m in members if m.get("type") == "way" and m.get("role") == "inner" and m["ref"] in ways]
        outer_rings = [ring_from_refs(r, nodes) for r in stitch_ways(outers)]
        inner_rings = [ring_from_refs(r, nodes) for r in stitch_ways(inners)]
        if "building" in tags and outer_rings:
            h, src = parse_height(tags, rel["id"])
            for o in outer_rings:
                if len(o) >= 3:
                    counts[src] += 1
                    buildings.append({"outer": o, "holes": [ir for ir in inner_rings if len(ir) >= 3], "height": h, "src": src})
        elif tags.get("leisure") == "park":
            parks.extend(o for o in outer_rings if len(o) >= 3)
        elif tags.get("natural") == "water":
            water.extend(o for o in outer_rings if len(o) >= 3)

    width = round((EAST - WEST) * METERS_PER_DEG_LON, 1)
    depth = round((NORTH - SOUTH) * METERS_PER_DEG_LAT, 1)
    tile = {
        "bounds": {"width": width, "depth": depth},
        "spawn": pick_spawn(roads),
        "roads": roads,
        "buildings": buildings,
        "parks": parks,
        "water": water,
        "stats": {"buildingCount": len(buildings), "heights": counts},
    }
    print(f"Tile: {width}x{depth}m | roads={len(roads)} buildings={len(buildings)} ({counts}) parks={len(parks)} water={len(water)}")
    return tile


def main() -> None:
    data = fetch_raw()
    tile = build_tile(data)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(tile, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({OUT_PATH.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
