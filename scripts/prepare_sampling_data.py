#!/usr/bin/env python3
"""Create a public-safe, coordinate-validated Pi-10 sampling data derivative."""

from __future__ import annotations

import argparse
import csv
import math
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any


DEFAULT_SOURCE = (
    Path.home()
    / "Local"
    / "PI10_Metadata"
    / "AzureDLS"
    / "combined_metadata_2026-10-20.csv"
)
POINT_FIELDS = [
    "record_id",
    "bin_datetime",
    "source_container",
    "source_type",
    "start_lat",
    "start_lon",
    "end_lat",
    "end_lon",
    "distance_travelled_km",
    "hits",
    "misses",
    "total_hits_misses",
    "hit_proportion",
]
REQUIRED_FIELDS = {
    "bin_datetime",
    "source_container",
    "source_type",
    "first_image_datetime",
    "first_image_lat",
    "first_image_lon",
    "last_image_lat",
    "last_image_lon",
    "distance_travelled_km",
    "hits_sum",
    "misses_sum",
}
NEAR_ZERO_TOLERANCE = 0.001
SUMMARY_THRESHOLD = 20_000
SUMMARY_GRID_DEGREES = 0.25


def parse_number(value: Any) -> float | None:
    """Return a finite numeric value or None for blank/invalid values."""
    if value is None or str(value).strip() == "":
        return None
    try:
        parsed = float(str(value).strip())
    except (TypeError, ValueError):
        return None
    return parsed if math.isfinite(parsed) else None


def parse_datetime(value: Any, source_date: Any = "", source_time: Any = "") -> datetime | None:
    """Parse common ISO and metadata date/time representations."""
    text = str(value or "").strip()
    if text:
        normalized = text.replace("Z", "+00:00")
        try:
            return datetime.fromisoformat(normalized)
        except ValueError:
            pass
        for date_format in (
            "%Y-%m-%d_%H%M",
            "%Y-%m-%d %H%M",
            "%Y-%m-%d %H:%M:%S",
            "%Y-%m-%d %H:%M",
            "%Y-%m-%d",
        ):
            try:
                return datetime.strptime(text, date_format)
            except ValueError:
                continue

    date_text = str(source_date or "").strip()
    time_text = str(source_time or "").strip()
    if date_text:
        for date_format in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y"):
            try:
                parsed_date = datetime.strptime(date_text, date_format)
                if time_text:
                    for time_format in ("%H%M", "%H:%M", "%H:%M:%S"):
                        try:
                            parsed_time = datetime.strptime(time_text, time_format).time()
                            return parsed_date.replace(
                                hour=parsed_time.hour,
                                minute=parsed_time.minute,
                                second=parsed_time.second,
                            )
                        except ValueError:
                            continue
                return parsed_date
            except ValueError:
                continue
    return None


def valid_coordinate_pair(latitude: float | None, longitude: float | None) -> bool:
    return (
        latitude is not None
        and longitude is not None
        and -90 <= latitude <= 90
        and -180 <= longitude <= 180
    )


def is_near_zero(latitude: float, longitude: float) -> bool:
    return abs(latitude) <= NEAR_ZERO_TOLERANCE and abs(longitude) <= NEAR_ZERO_TOLERANCE


def format_number(value: float | None) -> str:
    return "" if value is None else format(value, ".12g")


def format_datetime(value: datetime | None) -> str:
    return "" if value is None else value.isoformat(sep=" ", timespec="seconds")


def read_source(source: Path) -> tuple[list[dict[str, str]], list[str]]:
    with source.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        columns = reader.fieldnames or []
        missing = sorted(REQUIRED_FIELDS.difference(columns))
        if missing:
            raise ValueError(f"Source CSV is missing required columns: {', '.join(missing)}")
        rows = []
        for source_row_id, row in enumerate(reader, start=2):
            row["_source_row_id"] = str(source_row_id)
            rows.append(row)
    return rows, columns


def prepare(source: Path, output_dir: Path) -> dict[str, Any]:
    rows, source_columns = read_source(source)
    input_rows = len(rows)
    seen: set[tuple[str, ...]] = set()
    unique_rows: list[dict[str, str]] = []
    duplicates_removed = 0
    for row in rows:
        signature = tuple(row.get(column, "") or "" for column in source_columns)
        if signature in seen:
            duplicates_removed += 1
            continue
        seen.add(signature)
        unique_rows.append(row)

    valid_rows: list[dict[str, Any]] = []
    invalid_coordinate_rows = 0
    near_zero_rows = 0
    source_containers = sorted(
        {str(row.get("source_container", "")).strip() for row in unique_rows if str(row.get("source_container", "")).strip()}
    )
    container_aliases = {name: f"Dataset {index:02d}" for index, name in enumerate(source_containers, start=1)}

    for row in unique_rows:
        start_lat = parse_number(row.get("first_image_lat"))
        start_lon = parse_number(row.get("first_image_lon"))
        if not valid_coordinate_pair(start_lat, start_lon):
            invalid_coordinate_rows += 1
            continue
        if is_near_zero(start_lat, start_lon):
            near_zero_rows += 1
            continue

        end_lat = parse_number(row.get("last_image_lat"))
        end_lon = parse_number(row.get("last_image_lon"))
        if not valid_coordinate_pair(end_lat, end_lon) or is_near_zero(end_lat, end_lon):
            end_lat = None
            end_lon = None

        timestamp = parse_datetime(
            row.get("bin_datetime") or row.get("first_image_datetime"),
            row.get("source_date"),
            row.get("source_time"),
        )
        distance = parse_number(row.get("distance_travelled_km"))
        hits = parse_number(row.get("hits_sum"))
        misses = parse_number(row.get("misses_sum"))
        total = hits + misses if hits is not None and misses is not None else None
        proportion = hits / total if hits is not None and total is not None and total > 0 else None
        container = str(row.get("source_container", "")).strip()

        valid_rows.append(
            {
                "record_id": f"source-row-{row['_source_row_id']}",
                "bin_datetime": format_datetime(timestamp),
                "source_container": container_aliases.get(container, "To be confirmed"),
                "source_type": str(row.get("source_type", "")).strip(),
                "start_lat": start_lat,
                "start_lon": start_lon,
                "end_lat": end_lat,
                "end_lon": end_lon,
                "distance_travelled_km": distance,
                "hits": hits,
                "misses": misses,
                "total_hits_misses": total,
                "hit_proportion": proportion,
            }
        )

    output_dir.mkdir(parents=True, exist_ok=True)
    points_path = output_dir / "cefas_sampling_points.csv"
    with points_path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=POINT_FIELDS, extrasaction="ignore")
        writer.writeheader()
        for row in valid_rows:
            writer.writerow(
                {
                    key: format_number(value) if isinstance(value, float) or value is None else value
                    for key, value in row.items()
                }
            )

    summary_path: Path | None = None
    if len(valid_rows) > SUMMARY_THRESHOLD:
        grouped: dict[tuple[str, float, float, str, str], dict[str, float]] = defaultdict(
            lambda: {"bin_count": 0, "total_distance_km": 0, "hits": 0, "misses": 0}
        )
        for row in valid_rows:
            timestamp = parse_datetime(row["bin_datetime"])
            month = timestamp.strftime("%Y-%m") if timestamp else "unknown"
            grid_lat = round(round(row["start_lat"] / SUMMARY_GRID_DEGREES) * SUMMARY_GRID_DEGREES, 3)
            grid_lon = round(round(row["start_lon"] / SUMMARY_GRID_DEGREES) * SUMMARY_GRID_DEGREES, 3)
            key = (month, grid_lat, grid_lon, row["source_container"], row["source_type"])
            group = grouped[key]
            group["bin_count"] += 1
            group["total_distance_km"] += row["distance_travelled_km"] or 0
            group["hits"] += row["hits"] or 0
            group["misses"] += row["misses"] or 0

        summary_path = output_dir / "cefas_sampling_summary.csv"
        summary_fields = ["month", "grid_lat", "grid_lon", "source_container", "source_type", "bin_count", "total_distance_km", "hits", "misses"]
        with summary_path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=summary_fields)
            writer.writeheader()
            for key, totals in sorted(grouped.items()):
                writer.writerow(
                    {
                        "month": key[0],
                        "grid_lat": format_number(key[1]),
                        "grid_lon": format_number(key[2]),
                        "source_container": key[3],
                        "source_type": key[4],
                        "bin_count": int(totals["bin_count"]),
                        "total_distance_km": format_number(totals["total_distance_km"]),
                        "hits": format_number(totals["hits"]),
                        "misses": format_number(totals["misses"]),
                    }
                )

    dates = [parsed for row in valid_rows if (parsed := parse_datetime(row["bin_datetime"])) is not None]
    total_distance = sum(row["distance_travelled_km"] or 0 for row in valid_rows)
    total_hits = sum(row["hits"] or 0 for row in valid_rows)
    total_misses = sum(row["misses"] or 0 for row in valid_rows)
    result = {
        "input_rows": input_rows,
        "valid_coordinate_rows": len(valid_rows),
        "invalid_coordinate_rows": invalid_coordinate_rows,
        "near_zero_rows": near_zero_rows,
        "duplicates_removed": duplicates_removed,
        "output_rows": len(valid_rows),
        "earliest": min(dates) if dates else None,
        "latest": max(dates) if dates else None,
        "total_distance_km": total_distance,
        "total_hits": total_hits,
        "total_misses": total_misses,
        "points_path": points_path,
        "summary_path": summary_path,
    }
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, default=DEFAULT_SOURCE, help="Source metadata CSV")
    parser.add_argument("--output-dir", type=Path, default=Path(__file__).resolve().parents[1] / "data", help="Public output directory")
    arguments = parser.parse_args()

    if not arguments.input.is_file():
        raise SystemExit(f"Source CSV not found: {arguments.input}")
    result = prepare(arguments.input, arguments.output_dir)
    print("PI-10 public sampling data preparation")
    print(f"Input rows:                 {result['input_rows']:,}")
    print(f"Valid coordinate rows:      {result['valid_coordinate_rows']:,}")
    print(f"Invalid coordinate rows:    {result['invalid_coordinate_rows']:,}")
    print(f"Rows at/near 0,0:           {result['near_zero_rows']:,}")
    print(f"Exact duplicates removed:   {result['duplicates_removed']:,}")
    print(f"Output rows:                {result['output_rows']:,}")
    print(f"Earliest observation:       {result['earliest'] or 'To be confirmed'}")
    print(f"Latest observation:         {result['latest'] or 'To be confirmed'}")
    print(f"Total distance travelled:   {result['total_distance_km']:,.2f} km")
    print(f"Total hits:                 {result['total_hits']:,.0f}")
    print(f"Total misses:               {result['total_misses']:,.0f}")
    print(f"Points file:                {result['points_path'].name}")
    print(f"Summary file:               {result['summary_path'].name if result['summary_path'] else 'Not created (below threshold)'}")
    print("Public privacy:             source-container aliases used; filenames and path fields omitted")


if __name__ == "__main__":
    main()