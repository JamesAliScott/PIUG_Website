(() => {
  const escapeHtml = (value) => window.piugEscape ? window.piugEscape(value) : String(value ?? "");
  const statusNames = { operational: "Operational", planned: "Planned", interested: "Interested", unknown: "To be confirmed" };

  const showError = (message) => {
    const error = document.getElementById("institutions-error");
    if (!error) return;
    error.textContent = message;
    error.hidden = false;
  };

  document.addEventListener("DOMContentLoaded", async () => {
    const mapElement = document.getElementById("institutions-map");
    if (!mapElement) return;
    if (!window.L) {
      showError("The map library did not load. Check your connection and reload the page.");
      return;
    }

    const map = L.map(mapElement, { scrollWheelZoom: false, worldCopyJump: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    map.setView([53.1, 4.7], 5);

    const markers = new Map();
    const rows = new Map();
    const markerLayer = L.featureGroup().addTo(map);
    const countryFilter = document.getElementById("institution-country");
    const statusFilter = document.getElementById("institution-status");
    const searchInput = document.getElementById("institution-search");
    const list = document.getElementById("institution-list");

    try {
      const response = await fetch("data/institutions.json");
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      const payload = await response.json();
      const institutions = (payload.institutions || []).filter((institution) => institution.country !== "Germany");
      if (!institutions.length) throw new Error("No institution records were found.");
      window.piugInstitutions = institutions;
      window.dispatchEvent(new CustomEvent("piug:institutions-loaded", { detail: institutions }));

      const countries = [...new Set(institutions.map((item) => item.country).filter(Boolean))].sort();
      const statuses = [...new Set(institutions.map((item) => item.instrument_status).filter(Boolean))].sort();
      countries.forEach((country) => countryFilter.add(new Option(country, country)));
      statuses.forEach((status) => statusFilter.add(new Option(statusNames[status] || status, status)));

      institutions.forEach((institution, index) => {
        const color = institution.status === "partner" ? "#de7558" : institution.status === "involved" ? "#e8bb67" : "#168d8a";
        const icon = L.divIcon({
          className: "",
          html: `<span style="--marker-color:${color}" class="piug-map-marker" aria-hidden="true"></span>`,
          iconSize: [21, 21],
          iconAnchor: [10, 10]
        });
        const platformText = institution.platforms?.length ? institution.platforms.join(", ") : "To be confirmed";
        const marker = L.marker([institution.latitude, institution.longitude], {
          icon,
          title: `${institution.short_name}: ${institution.city}, ${institution.country}`,
          alt: `${institution.institution} marker`,
          keyboard: true
        });
        marker.bindPopup(`<div class="popup-title">${escapeHtml(institution.institution)}</div>
          <div class="popup-meta"><strong>Location:</strong> ${escapeHtml(institution.city)}, ${escapeHtml(institution.country)}<br>
          <strong>Group status:</strong> ${escapeHtml(institution.status)}<br>
          <strong>Instrument:</strong> ${escapeHtml(statusNames[institution.instrument_status] || "To be confirmed")}<br>
          <strong>Known platform:</strong> ${escapeHtml(platformText)}</div>`);
        marker.addTo(markerLayer);
        markers.set(institution.id, marker);

        const row = document.createElement("button");
        row.type = "button";
        row.className = "institution-row";
        row.dataset.id = institution.id;
        row.dataset.search = `${institution.institution} ${institution.short_name} ${institution.city} ${institution.country}`.toLowerCase();
        row.innerHTML = `<span class="row-index">${String(index + 1).padStart(2, "0")}</span>
          <span><strong>${escapeHtml(institution.institution)}</strong><small>${escapeHtml(institution.city)}, ${escapeHtml(institution.country)} · ${escapeHtml(statusNames[institution.instrument_status] || "To be confirmed")}</small></span>
          <span class="status-tag">${escapeHtml(institution.status)}</span>`;
        row.addEventListener("click", () => {
          const target = markers.get(institution.id);
          map.setView(target.getLatLng(), Math.max(map.getZoom(), 7));
          target.openPopup();
        });
        rows.set(institution.id, row);
        list.append(row);
      });

      const allBounds = markerLayer.getBounds();
      if (allBounds.isValid()) map.fitBounds(allBounds.pad(0.18), { maxZoom: 6 });

      const applyFilters = () => {
        const query = searchInput.value.trim().toLowerCase();
        const country = countryFilter.value;
        const status = statusFilter.value;
        markerLayer.clearLayers();
        institutions.forEach((institution) => {
          const matches = (!country || institution.country === country)
            && (!status || institution.instrument_status === status)
            && (!query || rows.get(institution.id).dataset.search.includes(query));
          rows.get(institution.id).hidden = !matches;
          if (matches) markers.get(institution.id).addTo(markerLayer);
        });
        if (markerLayer.getLayers().length) map.fitBounds(markerLayer.getBounds().pad(0.18), { maxZoom: 7 });
      };

      countryFilter.addEventListener("change", applyFilters);
      statusFilter.addEventListener("change", applyFilters);
      searchInput.addEventListener("input", applyFilters);
      document.getElementById("institution-reset").addEventListener("click", () => {
        countryFilter.value = "";
        statusFilter.value = "";
        searchInput.value = "";
        applyFilters();
        if (allBounds.isValid()) map.fitBounds(allBounds.pad(0.18), { maxZoom: 6 });
      });
      window.piugInstitutionMap = map;
      window.piugInstitutionLayer = markerLayer;
      window.piugInstitutionRecords = institutions;
    } catch (error) {
      showError("The institution directory could not be loaded. Please check the data file and reload.");
      console.error("Unable to load institution map data:", error);
    }
  });
})();