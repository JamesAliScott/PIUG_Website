import csv
import math
from datetime import datetime
from pathlib import Path


def main():
    data_dir = Path(__file__).resolve().parent.parent / "data"
    locations = set()
    with (data_dir / "biometrics_inventory.csv").open(newline="", encoding="utf-8-sig") as source:
        for row in csv.DictReader(source):
            try:
                latitude = float(row["lat_mean"])
                longitude = float(row["lon_mean"])
                year = datetime.strptime(row["date"], "%m/%d/%Y").year
            except (KeyError, TypeError, ValueError):
                continue
            if (math.isfinite(latitude) and math.isfinite(longitude)
                    and -90 <= latitude <= 90 and -180 <= longitude <= 180
                    and (latitude != 0 or longitude != 0)):
                locations.add((year, latitude, longitude))

    with (data_dir / "vliz_sampling_locations.csv").open("w", newline="", encoding="utf-8") as destination:
        writer = csv.writer(destination)
        writer.writerow(("year", "latitude", "longitude"))
        writer.writerows(sorted(locations))


if __name__ == "__main__":
    main()