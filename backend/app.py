from flask import Flask, jsonify, request
from flask_cors import CORS
import requests
import traceback
import json
import csv
import pickle
import struct
import os
import time
import binascii

app = Flask(__name__)
CORS(app)

COUNTRIES_API = "https://restcountries.com/v3.1/all?fields=name,population,area,flags,cca2,region"

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
os.makedirs(DATA_DIR, exist_ok=True)

JSON_FILE    = os.path.join(DATA_DIR, "dados.json")
CSV_FILE     = os.path.join(DATA_DIR, "dados.csv")
PKL_FILE     = os.path.join(DATA_DIR, "dados.pkl")
BIN_FILE     = os.path.join(DATA_DIR, "dados.bin")
HISTORY_FILE = os.path.join(DATA_DIR, "historico.json")

# ─── Struct layout ────────────────────────────────────────────────────────────
STRUCT_FMT  = "!64s4s20sQdd"
STRUCT_SIZE = struct.calcsize(STRUCT_FMT)

def country_to_struct(c):
    return struct.pack(
        STRUCT_FMT,
        c["name"].encode("utf-8")[:64].ljust(64, b"\x00"),
        c["code"].encode("utf-8")[:4].ljust(4, b"\x00"),
        c["region"].encode("utf-8")[:20].ljust(20, b"\x00"),
        int(c["population"]),
        float(c["area"]),
        float(c["density"]),
    )

def struct_to_country(raw):
    name, code, region, pop, area, density = struct.unpack(STRUCT_FMT, raw)
    return {
        "name":       name.rstrip(b"\x00").decode("utf-8", errors="replace"),
        "code":       code.rstrip(b"\x00").decode("utf-8", errors="replace"),
        "region":     region.rstrip(b"\x00").decode("utf-8", errors="replace"),
        "population": pop,
        "area":       round(area, 2),
        "density":    round(density, 2),
        "flag": "", "flagSvg": "",
    }

# ─── Helper ───────────────────────────────────────────────────────────────────
def fetch_from_api():
    resp = requests.get(COUNTRIES_API, timeout=15)
    data = resp.json()
    countries = []
    for c in data:
        try:
            pop  = c.get("population", 0) or 0
            area = c.get("area", 0) or 0
            name_obj = c.get("name", {})
            name = name_obj.get("common", "") if isinstance(name_obj, dict) else str(name_obj)
            flags = c.get("flags", {}) or {}
            countries.append({
                "name":       name,
                "population": pop,
                "area":       round(float(area), 2) if area else 0,
                "density":    round(pop / float(area), 2) if area and float(area) > 0 else 0,
                "flag":       flags.get("png", "") if isinstance(flags, dict) else "",
                "flagSvg":    flags.get("svg", "") if isinstance(flags, dict) else "",
                "code":       c.get("cca2", ""),
                "region":     c.get("region", ""),
            })
        except Exception as inner:
            print(f"Erro ao processar país: {inner}")
    countries.sort(key=lambda x: x["name"])
    return countries

def _count_regions(countries):
    counts = {}
    for c in countries:
        r = c.get("region", "Unknown")
        counts[r] = counts.get(r, 0) + 1
    return counts

def _load_history():
    if not os.path.exists(HISTORY_FILE):
        return []
    try:
        with open(HISTORY_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []

def _save_history(history):
    with open(HISTORY_FILE, "w", encoding="utf-8") as f:
        json.dump(history, f, ensure_ascii=False, indent=2)

# ─── /api/countries ───────────────────────────────────────────────────────────
@app.route("/api/countries")
def get_countries():
    force = request.args.get("force", "false").lower() == "true"
    if not force and os.path.exists(JSON_FILE):
        try:
            t0 = time.perf_counter()
            with open(JSON_FILE, "r", encoding="utf-8") as f:
                countries = json.load(f)
            elapsed = round((time.perf_counter() - t0) * 1000, 3)
            return jsonify({"countries": countries, "source": "cache", "load_ms": elapsed})
        except Exception as e:
            print(f"Falha ao ler cache: {e}")
    try:
        countries = fetch_from_api()
        with open(JSON_FILE, "w", encoding="utf-8") as f:
            json.dump(countries, f, ensure_ascii=False, indent=2)
        return jsonify({"countries": countries, "source": "api"})
    except Exception as e:
        print("ERRO:", traceback.format_exc())
        return jsonify({"error": str(e)}), 500

# ─── /api/salvar ──────────────────────────────────────────────────────────────
@app.route("/api/salvar", methods=["POST"])
def salvar():
    body      = request.json or {}
    countries = body.get("countries", [])
    label     = body.get("label", "")
    # formatos escolhidos pelo usuário; se vazio salva todos
    chosen    = body.get("formats", ["json", "csv", "pickle", "struct"])

    results = {}

    if "json" in chosen:
        t0 = time.perf_counter()
        with open(JSON_FILE, "w", encoding="utf-8") as f:
            json.dump(countries, f, ensure_ascii=False, indent=2)
        sz = os.path.getsize(JSON_FILE)
        prev = ""
        with open(JSON_FILE, "r", encoding="utf-8") as f:
            prev = f.read(300)
        with open(JSON_FILE, "rb") as f:
            hx = binascii.hexlify(f.read(64)).decode()
        results["json"] = {
            "time_ms": round((time.perf_counter() - t0) * 1000, 3),
            "size_kb": round(sz / 1024, 2),
            "size_bytes": sz,
            "preview": prev,
            "hexdump": hx,
            "readable": True,
        }

    if "csv" in chosen:
        t0 = time.perf_counter()
        fields = ["name","code","region","population","area","density","flag","flagSvg"]
        with open(CSV_FILE, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
            w.writeheader()
            w.writerows(countries)
        sz = os.path.getsize(CSV_FILE)
        with open(CSV_FILE, "r", encoding="utf-8") as f:
            prev = f.read(300)
        with open(CSV_FILE, "rb") as f:
            hx = binascii.hexlify(f.read(64)).decode()
        results["csv"] = {
            "time_ms": round((time.perf_counter() - t0) * 1000, 3),
            "size_kb": round(sz / 1024, 2),
            "size_bytes": sz,
            "preview": prev,
            "hexdump": hx,
            "readable": True,
        }

    if "pickle" in chosen:
        t0 = time.perf_counter()
        with open(PKL_FILE, "wb") as f:
            pickle.dump(countries, f)
        sz = os.path.getsize(PKL_FILE)
        with open(PKL_FILE, "rb") as f:
            hx = binascii.hexlify(f.read(64)).decode()
        results["pickle"] = {
            "time_ms": round((time.perf_counter() - t0) * 1000, 3),
            "size_kb": round(sz / 1024, 2),
            "size_bytes": sz,
            "preview": "(binário — ilegível como texto)",
            "hexdump": hx,
            "readable": False,
        }

    if "struct" in chosen:
        t0 = time.perf_counter()
        with open(BIN_FILE, "wb") as f:
            for c in countries:
                f.write(country_to_struct(c))
        sz = os.path.getsize(BIN_FILE)
        with open(BIN_FILE, "rb") as f:
            hx = binascii.hexlify(f.read(64)).decode()
        results["struct"] = {
            "time_ms": round((time.perf_counter() - t0) * 1000, 3),
            "size_kb": round(sz / 1024, 2),
            "size_bytes": sz,
            "preview": "(binário — ilegível como texto)",
            "hexdump": hx,
            "readable": False,
        }

    _append_history(countries, results, chosen, label)
    return jsonify({"ok": True, "formats": results})

# ─── Histórico ────────────────────────────────────────────────────────────────
def _append_history(countries, formats, chosen_formats, label=""):
    history = _load_history()
    entry = {
        "id":              len(history) + 1,
        "timestamp":       time.strftime("%Y-%m-%dT%H:%M:%S"),
        "label":           label or f"Salvamento #{len(history) + 1}",
        "total":           len(countries),
        "regions":         _count_regions(countries),
        "chosen_formats":  chosen_formats,
        "formats":         formats,
        "countries":       countries,   # lista completa para exibir no histórico
    }
    history.append(entry)
    _save_history(history)

@app.route("/api/historico")
def historico():
    history = _load_history()
    # Retorna sem a lista completa de países para não pesar — só metadados
    slim = []
    for h in reversed(history):
        e = {k: v for k, v in h.items() if k != "countries"}
        # amostra: primeiros 10 países com nome, código, bandeira, região
        sample = []
        for c in h.get("countries", [])[:10]:
            sample.append({
                "name":   c.get("name", ""),
                "code":   c.get("code", ""),
                "flag":   c.get("flag", ""),
                "region": c.get("region", ""),
                "population": c.get("population", 0),
                "area":   c.get("area", 0),
            })
        e["sample"] = sample
        slim.append(e)
    return jsonify(slim)

@app.route("/api/historico/<int:entry_id>", methods=["DELETE"])
def delete_historico(entry_id):
    history = _load_history()
    history = [h for h in history if h.get("id") != entry_id]
    _save_history(history)
    return jsonify({"ok": True})

@app.route("/api/historico", methods=["DELETE"])
def clear_historico():
    _save_history([])
    return jsonify({"ok": True})

# ─── /api/offline ─────────────────────────────────────────────────────────────
@app.route("/api/offline")
def offline():
    fmt = request.args.get("fmt", "json")
    if fmt == "json":
        if not os.path.exists(JSON_FILE):
            return jsonify({"error": "Arquivo JSON não encontrado. Salve primeiro."}), 404
        t0 = time.perf_counter()
        with open(JSON_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        elapsed = round((time.perf_counter() - t0) * 1000, 3)
    elif fmt == "csv":
        if not os.path.exists(CSV_FILE):
            return jsonify({"error": "Arquivo CSV não encontrado. Salve primeiro."}), 404
        t0 = time.perf_counter()
        data = []
        with open(CSV_FILE, "r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                row["population"] = int(row["population"]) if row["population"] else 0
                row["area"]       = float(row["area"]) if row["area"] else 0
                row["density"]    = float(row["density"]) if row["density"] else 0
                data.append(row)
        elapsed = round((time.perf_counter() - t0) * 1000, 3)
    elif fmt == "pickle":
        if not os.path.exists(PKL_FILE):
            return jsonify({"error": "Arquivo Pickle não encontrado. Salve primeiro."}), 404
        t0 = time.perf_counter()
        with open(PKL_FILE, "rb") as f:
            data = pickle.load(f)
        elapsed = round((time.perf_counter() - t0) * 1000, 3)
    elif fmt == "struct":
        if not os.path.exists(BIN_FILE):
            return jsonify({"error": "Arquivo binário não encontrado. Salve primeiro."}), 404
        t0 = time.perf_counter()
        data = []
        with open(BIN_FILE, "rb") as f:
            while True:
                raw = f.read(STRUCT_SIZE)
                if not raw or len(raw) < STRUCT_SIZE:
                    break
                data.append(struct_to_country(raw))
        elapsed = round((time.perf_counter() - t0) * 1000, 3)
    else:
        return jsonify({"error": "Formato inválido"}), 400
    return jsonify({"countries": data, "count": len(data), "load_ms": elapsed, "fmt": fmt})

# ─── /api/comparar ────────────────────────────────────────────────────────────
@app.route("/api/comparar")
def comparar():
    formats = {}
    files = {"json": JSON_FILE, "csv": CSV_FILE, "pickle": PKL_FILE, "struct": BIN_FILE}
    for name, path in files.items():
        if not os.path.exists(path):
            formats[name] = {"available": False}
            continue
        size_kb = round(os.path.getsize(path) / 1024, 2)
        if name == "json":
            t0 = time.perf_counter()
            with open(path, "r", encoding="utf-8") as f: json.load(f)
            load_ms = round((time.perf_counter() - t0) * 1000, 3)
            with open(path, "r", encoding="utf-8") as f: preview = f.read(300)
            with open(path, "rb") as f: hexdump = binascii.hexlify(f.read(64)).decode()
        elif name == "csv":
            t0 = time.perf_counter()
            with open(path, "r", encoding="utf-8") as f: list(csv.DictReader(f))
            load_ms = round((time.perf_counter() - t0) * 1000, 3)
            with open(path, "r", encoding="utf-8") as f: preview = f.read(300)
            with open(path, "rb") as f: hexdump = binascii.hexlify(f.read(64)).decode()
        elif name == "pickle":
            t0 = time.perf_counter()
            with open(path, "rb") as f: pickle.load(f)
            load_ms = round((time.perf_counter() - t0) * 1000, 3)
            preview = "(binário — não legível como texto)"
            with open(path, "rb") as f: hexdump = binascii.hexlify(f.read(64)).decode()
        elif name == "struct":
            t0 = time.perf_counter()
            with open(path, "rb") as f:
                while True:
                    raw = f.read(STRUCT_SIZE)
                    if not raw or len(raw) < STRUCT_SIZE: break
                    struct_to_country(raw)
            load_ms = round((time.perf_counter() - t0) * 1000, 3)
            preview = "(binário — não legível como texto)"
            with open(path, "rb") as f: hexdump = binascii.hexlify(f.read(64)).decode()
        formats[name] = {"available": True, "size_kb": size_kb, "load_ms": load_ms, "preview": preview, "hexdump": hexdump}
    return jsonify(formats)

# ─── Search endpoints ──────────────────────────────────────────────────────────
@app.route("/api/search/linear", methods=["POST"])
def linear_search():
    body = request.json
    countries = body.get("countries", [])
    query = body.get("query", "").lower()
    key   = body.get("key", "name")
    steps = []
    found_index = -1
    for i, country in enumerate(countries):
        value = str(country.get(key, "")).lower()
        match = query in value
        steps.append({"index": i, "current": i, "comparisons": i + 1, "found": match, "country": country})
        if match:
            found_index = i
            break
    return jsonify({"steps": steps, "found": found_index, "totalComparisons": len(steps)})

@app.route("/api/search/binary", methods=["POST"])
def binary_search():
    body = request.json
    countries = body.get("countries", [])
    query = body.get("query", "").lower()
    key   = body.get("key", "name")
    steps = []
    low, high = 0, len(countries) - 1
    found_index = -1
    comparisons = 0
    while low <= high:
        mid = (low + high) // 2
        value = str(countries[mid].get(key, "")).lower()
        comparisons += 1
        step = {
            "low": low, "mid": mid, "high": high,
            "comparisons": comparisons, "current": mid,
            "country": countries[mid],
            "discarded_left":  list(range(0, low)),
            "discarded_right": list(range(high + 1, len(countries))),
        }
        if value == query:
            step["found"] = True; steps.append(step); found_index = mid; break
        elif value < query:
            step["found"] = False; step["direction"] = "right"; steps.append(step); low = mid + 1
        else:
            step["found"] = False; step["direction"] = "left"; steps.append(step); high = mid - 1
    return jsonify({"steps": steps, "found": found_index, "totalComparisons": comparisons})

if __name__ == "__main__":
    app.run(debug=True, port=5000)
