(() => {
  const colors = { BAS: "#865488", Cefas: "#12677a", WMR: "#dd7559", VLIZ: "#89752a" };
  const sources = [
    ["BAS", "data/bas_data/sampling_points.csv"],
    ["Cefas", "data/cefas_data/sampling_points.csv"],
    ["WMR", "data/wur_data/sampling_points.csv"],
    ["VLIZ", "data/vliz_data/sampling_points.csv"]
  ];
  const integer = new Intl.NumberFormat("en-GB");
  const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  const escapeHtml = (value) => window.piugEscape ? window.piugEscape(value) : String(value ?? "");

  document.addEventListener("DOMContentLoaded", () => {
    const element = document.getElementById("sampling-map");
    if (!element) return;
    const status = document.getElementById("sampling-status");
    const loading = document.getElementById("sampling-loading");
    const empty = document.getElementById("sampling-empty");
    if (!window.L || !window.Papa) {
      status.dataset.state = "error";
      status.textContent = "A map or data library could not load. Check your connection and reload.";
      loading.hidden = true;
      return;
    }

    const map = L.map(element, { preferCanvas: true, scrollWheelZoom: false, worldCopyJump: true }).setView([53, 5], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    const renderer = L.canvas({ padding: 0.3 });
    const points = L.layerGroup().addTo(map);
    let records = [];
    let filtered = [];

    const render = () => {
      points.clearLayers();
      const bounds = map.getBounds().pad(0.1);
      filtered.forEach((record) => {
        if (!bounds.contains([record.lat, record.lon])) return;
        const point = L.circleMarker([record.lat, record.lon], {
          renderer, radius: 3, color: colors[record.institute], weight: 1,
          fillColor: colors[record.institute], fillOpacity: 0.7
        });
        point.bindPopup(`<div class="popup-title">${escapeHtml(record.institute)}</div><div class="popup-meta"><strong>Date:</strong> ${escapeHtml(record.datetime || "Not available")}<br><strong>Coordinates:</strong> ${record.lat}, ${record.lon}</div>`);
        points.addLayer(point);
      });
    };

    const applyFilters = () => {
      const from = document.getElementById("filter-from").value;
      const to = document.getElementById("filter-to").value;
      const selectedInstitutes = new Set([...document.querySelectorAll('#filter-institutes input:checked')].map((control) => control.value));
      const selectedYears = new Set([...document.querySelectorAll('#filter-years input:checked')].map((control) => Number(control.value)));
      const fromTime = from ? Date.parse(`${from}T00:00:00Z`) : -Infinity;
      const toTime = to ? Date.parse(`${to}T23:59:59.999Z`) : Infinity;
      filtered = records.filter((record) => selectedInstitutes.has(record.institute)
        && (record.year === null ? !from && !to : selectedYears.has(record.year) && record.time >= fromTime && record.time <= toTime));
      document.getElementById("stat-bins").textContent = integer.format(filtered.length);
      const times = filtered.map((record) => record.time).filter(Number.isFinite);
      const earliest = times.reduce((min, time) => Math.min(min, time), Infinity);
      const latest = times.reduce((max, time) => Math.max(max, time), -Infinity);
      document.getElementById("stat-dates").textContent = times.length ? `${dateFormat.format(new Date(earliest))} – ${dateFormat.format(new Date(latest))}` : "—";
      empty.hidden = filtered.length !== 0;
      status.textContent = filtered.length ? `${integer.format(filtered.length)} matching displayed records.` : "No records match the current filters.";
      render();
    };

    map.on("moveend", render);
    document.getElementById("filter-years").addEventListener("change", applyFilters);
    document.getElementById("filter-institutes").addEventListener("change", applyFilters);
    ["filter-from", "filter-to"].forEach((id) => document.getElementById(id).addEventListener("change", applyFilters));
    document.getElementById("sampling-reset").addEventListener("click", () => {
      ["filter-from", "filter-to"].forEach((id) => { document.getElementById(id).value = ""; });
      document.querySelectorAll('#filter-years input[type="checkbox"]').forEach((control) => { control.checked = true; });
      document.querySelectorAll('#filter-institutes input[type="checkbox"]').forEach((control) => { control.checked = control.defaultChecked; });
      applyFilters();
    });
    document.getElementById("sampling-fit").addEventListener("click", () => {
      if (filtered.length) map.fitBounds(L.latLngBounds(filtered.map((record) => [record.lat, record.lon])).pad(0.12), { maxZoom: 10 });
    });

    const load = ([institute, path]) => new Promise((resolve, reject) => {
      Papa.parse(path, {
        download: true, header: true, skipEmptyLines: "greedy",
        error: reject,
        complete: (result) => {
          if (result.errors.length || !["institute", "datetime", "lat", "lon"].every((field) => result.meta.fields?.includes(field))) {
            reject(new Error(`Invalid sampling data: ${path}`));
            return;
          }
          const valid = result.data.filter((row) => row.institute === institute && row.lat !== "" && row.lon !== "")
            .map((row) => {
              const time = Date.parse(row.datetime.replace(" ", "T") + (/[zZ]|[+-]\d\d:\d\d$/.test(row.datetime) ? "" : "Z"));
              return { institute, datetime: row.datetime, lat: Number(row.lat), lon: Number(row.lon), time, year: Number.isFinite(time) ? new Date(time).getUTCFullYear() : null };
            }).filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lon) && Math.abs(row.lat) <= 90 && Math.abs(row.lon) <= 180);
          resolve(valid.length > 20000 ? valid.filter((_, index) => index % 2 === 0) : valid);
        }
      });
    });

    Promise.all(sources.map(load)).then((datasets) => {
      records = datasets.flat();
      if (!records.length) throw new Error("No usable sampling records.");
      const years = [...new Set(records.map((record) => record.year).filter(Number.isFinite))].sort((a, b) => b - a);
      years.forEach((year) => {
        const label = document.createElement("label");
        label.className = "year-option";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.value = String(year);
        checkbox.checked = true;
        label.append(checkbox, document.createTextNode(String(year)));
        document.getElementById("filter-years").append(label);
      });
      loading.hidden = true;
      applyFilters();
      if (filtered.length) map.fitBounds(L.latLngBounds(filtered.map((record) => [record.lat, record.lon])).pad(0.12), { maxZoom: 5 });
    }).catch((error) => {
      loading.hidden = true;
      status.dataset.state = "error";
      status.textContent = "Sampling data could not be loaded. Check the data files and preview the site over HTTP.";
      console.error("Unable to load sampling data:", error);
    });
  });
})();