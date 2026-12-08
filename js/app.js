(() => {
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);

  window.piugEscape = escapeHtml;

  const loadCards = async (path, targetId, renderer) => {
    const target = document.getElementById(targetId);
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      const records = await response.json();
      target.innerHTML = records.map(renderer).join("");
    } catch (error) {
      target.textContent = "This list could not be loaded. Please try again later.";
      target.setAttribute("role", "status");
      console.error(`Unable to load ${path}:`, error);
    }
  };

  const setupNavigation = () => {
    const toggle = document.querySelector(".menu-toggle");
    const navigation = document.getElementById("primary-nav");
    if (!toggle || !navigation) return;
    toggle.addEventListener("click", () => {
      const open = toggle.getAttribute("aria-expanded") !== "true";
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
      navigation.classList.toggle("is-open", open);
    });
    navigation.addEventListener("click", (event) => {
      if (event.target.closest("a")) {
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Open navigation");
        navigation.classList.remove("is-open");
      }
    });
  };

  const loadConfiguration = async () => {
    const contact = document.getElementById("contact-reveal");
    try {
      const response = await fetch("data/site-config.json", { cache: "no-cache" });
      if (!response.ok) throw new Error(`Request failed (${response.status})`);
      const config = await response.json();
      const draftNote = document.getElementById("draft-data-note");
      if (contact && config.contact_email) {
        contact.disabled = false;
        contact.addEventListener("click", () => {
          const link = document.createElement("a");
          link.className = "button button-light";
          link.href = `mailto:${config.contact_email}`;
          link.textContent = config.contact_email;
          contact.replaceWith(link);
          link.focus();
        });
      }
      if (contact && !config.contact_email) contact.textContent = "Contact email unavailable";
      if (draftNote) draftNote.textContent = config.draft_data_note || "Draft data note to be confirmed.";
    } catch (error) {
      if (contact) contact.textContent = "Contact email unavailable";
      console.error("Unable to load site configuration:", error);
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    setupNavigation();
    loadConfiguration();
    loadCards("data/publications.json", "publication-grid", (publication) => {
      const hasUrl = typeof publication.url === "string" && /^https:\/\//i.test(publication.url);
      const link = hasUrl
        ? `<a class="resource-link" href="${escapeHtml(publication.url)}" target="_blank" rel="noopener noreferrer">Read publication <span aria-hidden="true">↗</span></a>`
        : `<span class="resource-link is-placeholder">Link unavailable</span>`;
      return `<article class="resource-card">
        <span class="resource-category">${escapeHtml(publication.source)}</span>
        <h3>${escapeHtml(publication.title)}</h3>
        <p>${escapeHtml(publication.authors)}</p>
        ${link}
      </article>`;
    });
  });
})();