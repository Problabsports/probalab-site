"""Build data/desks-summary.json: the public, aggregate-only record of each members desk for the home page's
Live Member Desks strip (free-board.js).

Reads the desk snapshot files the desk jobs already write on the mini PC (no Supabase, no network) and keeps only
totals: open tips, W-L and units. No pick, team, price or time leaves the snapshot.

Run:  python tools/build_desks_summary.py [--root C:/Users/jwcob/ClosingLine] [--out data/desks-summary.json]

Hourly: the mini's site-data job (site_data/scripts/site_data/run_site_data.py) runs a copy of this file from
site_data/tools and commits data/desks-summary.json with its other data files. To keep that from committing every hour
just because the clock moved, the file is left as it is when no desk changed and it is under KEEP_HOURS old. The
home strip treats a file over 48 hours old as stale, so KEEP_HOURS must stay well under 48.
"""
from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
DEFAULT_ROOT = REPO.parents[1]  # .../ClosingLine (repo lives at ClosingLine/site_data/repo)
KEEP_HOURS = 12

# id (matches free-board.js DESKS), display name, snapshot path under the root, summary key (None = top level)
DESKS = [
    ("probalab", "ProbaLab", "john_desk/ledger/tips_page/probalab.json", None),
    ("john", "John's Tips", "john_desk/ledger/tips_page/tips.json", "all"),
    ("sniper", "Closing Line Sniper", "john_desk/ledger/tips_page/sniper.json", None),
    ("nfl-totals", "NFL Totals", "nfl_totals/ledger/tips_page/nfl-totals.json", None),
]


def _num(v, default=0):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else default


def desk_row(desk_id: str, name: str, snap: dict, key: str | None) -> dict:
    s = snap.get("summary") or {}
    if key:
        s = s.get(key) or {}
    w, l, units = _num(s.get("wins")), _num(s.get("losses")), _num(s.get("units"), None)
    # Some snapshots keep the settled totals only per sport: fall back to the per-sport sum when it is bigger.
    by = s.get("by_sport") or {}
    if isinstance(by, dict) and by:
        bw = sum(_num((v or {}).get("wins")) for v in by.values())
        bl = sum(_num((v or {}).get("losses")) for v in by.values())
        if bw + bl > w + l:
            w, l = bw, bl
            units = sum(_num((v or {}).get("units")) for v in by.values())
    # ROI on staked units (13 Dec 2026, for the single ProbaLab Members record): from the desk's own summary when it has
    # one, else units / stakes; null when neither is on file.
    roi = _num(s.get("roi"), None)
    stakes = _num(s.get("stakes_units"), None)
    if roi is None and units is not None and stakes:
        roi = float(units) / float(stakes)
    open_n = _num(s.get("open_bets"), None)
    if open_n is None:
        open_n = len(snap.get("open_bets") or [])
    return {
        "id": desk_id, "name": name, "open": int(open_n), "w": int(w), "l": int(l),
        "units": round(float(units), 2) if units is not None else None,
        "roi_pct": round(100 * float(roi), 1) if roi is not None else None,
        "updated": snap.get("generated_at"),
    }


def build(root: Path) -> dict:
    rows = []
    for desk_id, name, rel, key in DESKS:
        p = root / rel
        try:
            snap = json.loads(p.read_text(encoding="utf-8"))
        except (OSError, ValueError) as e:
            print(f"skip {desk_id}: {e}", file=sys.stderr)
            continue
        rows.append(desk_row(desk_id, name, snap, key))
    return {
        "schema_version": 1,
        "generated_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "note": "Aggregate desk records only (open tips, W-L, units at 1u flat). Full records are on /members.",
        "desks": rows,
    }


def unchanged(path: Path, new: dict) -> bool:
    """True when the file on disk has the same desks and is younger than KEEP_HOURS."""
    try:
        old = json.loads(path.read_text(encoding="utf-8"))
        age = datetime.now(timezone.utc) - datetime.fromisoformat(old["generated_at"])
    except (OSError, ValueError, KeyError, TypeError):
        return False
    return old.get("desks") == new["desks"] and age < timedelta(hours=KEEP_HOURS)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--root", type=Path, default=DEFAULT_ROOT)
    ap.add_argument("--out", type=Path, default=REPO / "data" / "desks-summary.json")
    a = ap.parse_args(argv)
    out = build(a.root)
    if not out["desks"]:
        print("no desk snapshots found; not writing", file=sys.stderr)
        return 1
    if unchanged(a.out, out):
        print(f"desks unchanged and under {KEEP_HOURS}h old; kept {a.out}")
        return 0
    a.out.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {a.out} ({len(out['desks'])} desks)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
