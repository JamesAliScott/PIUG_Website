#!/usr/bin/env python3
"""Convert local sampling sources into four-column public CSV files."""

import csv
import math
import sqlite3
from datetime import datetime
from pathlib import Path


DATA = Path(__file__).resolve().parent.parent / "data"
FIELDS = ("institute", "datetime", "lat", "lon")


def coordinates(latitude, longitude):
    try:
        latitude, longitude = float(latitude), float(longitude)
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(latitude) and math.isfinite(longitude)):
        return None
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        return None
    if abs(latitude) <= 0.001 and abs(longitude) <= 0.001:
        return None
    return latitude, longitude


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as source:
        yield from csv.DictReader(source)


def formatted_date(value, formats):
    for date_format in formats:
        try:
            return datetime.strptime(value.strip(), date_format).isoformat(sep=" ")
        except ValueError:
            continue
    return ""


def write_points(institute, rows, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("x", encoding="utf-8", newline="") as destination:
        writer = csv.writer(destination)
        writer.writerow(FIELDS)
        for timestamp, latitude, longitude in rows:
            point = coordinates(latitude, longitude)
            if point:
                writer.writerow((institute, timestamp, *point))


def main():
    cefas = ((row["bin_datetime"], row["start_lat"], row["start_lon"])
             for row in csv_rows(DATA / "cefas_sampling_points.csv"))
    vliz = ((formatted_date(f'{row["date"]} {row["time"]}'.strip(),
                            ("%m/%d/%Y %H:%M:%S", "%m/%d/%Y %H:%M", "%m/%d/%Y")),
             row["lat_mean"], row["lon_mean"])
            for row in csv_rows(DATA / "biometrics_inventory.csv"))
    bas = ((formatted_date(row["date_time"], ("%d/%m/%Y %H:%M:%S", "%d/%m/%Y %H:%M", "%d/%m/%Y")),
            row["lat"], row["lon"])
           for row in csv_rows(DATA / "bas_data" / "hits_misses_pi_SD043_SD044_BAS.csv"))
    with sqlite3.connect(f"file:{(DATA / 'wur_survey_locations_public.gpkg').as_posix()}?mode=ro", uri=True) as database:
        wmr = database.execute("SELECT timestamp, latitude, longitude FROM surveys")
        write_points("WMR", wmr, DATA / "wur_data" / "sampling_points.csv")
    write_points("Cefas", cefas, DATA / "cefas_data" / "sampling_points.csv")
    write_points("VLIZ", vliz, DATA / "vliz_data" / "sampling_points.csv")
    write_points("BAS", bas, DATA / "bas_data" / "sampling_points.csv")


if __name__ == "__main__":
    main()