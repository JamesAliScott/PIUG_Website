# Plankton Imager User Group

A static, GitHub Pages-ready website for the international community using and developing methods for the Pi-10 Plankton Imager. It includes an editable institution directory, a sampling-data map, membership terms, publication listings, and public-data notes.

## Preview locally

From the project directory, start Python's static-file server:

```powershell
python -m http.server 8000
```

Open <http://localhost:8000>. Opening `index.html` directly with a `file://` URL can fail because browsers restrict `fetch()` and CSV/JSON requests across local files. The website has no Node or application-server requirement. Leaflet, Papa Parse, map tiles and fonts are loaded from pinned/public external services, so an internet connection is needed for those features.

## Sampling data

The map reads `sampling_points.csv` in each of `data/bas_data`, `data/cefas_data`, `data/wur_data` and `data/vliz_data`. Each file contains only `institute`, `datetime`, `lat` and `lon`. Invalid, out-of-range and near-zero coordinate pairs are excluded. Cefas coordinates are metadata-bin start locations, WMR coordinates are survey locations, and VLIZ coordinates are file-level means. These are sampling records, not individual plankton organisms.

The public CSVs contain all valid source records. For browser performance the map displays every second record from a dataset with more than 20,000 valid records (currently Cefas and WMR); filters and counts apply to the displayed sample. Dates without an explicit time zone are interpreted as UTC by the map. Confirm date/time conventions and obtain data-owner approval for the fields and coordinates before publication.

While the local source files are available, prepare new files with:

```powershell
python scripts/prepare_public_sampling.py
```

The converter refuses to overwrite an existing public CSV. It uses the local Cefas prepared points, WMR GeoPackage, VLIZ inventory and BAS CSV; it will no longer be able to regenerate these files after those sources are removed. Original and legacy data files are ignored by Git, but remain accessible to a local static server while present. Never deploy or share the whole local data directory without checking its contents. The earlier preparation scripts create legacy formats and are not used by the map.

## Editing public content

- Add or edit organizations in `data/institutions.json`. Coordinates are approximate institution locations, not instrument or sampling locations. Keep the `review_note`; obtain PIUG approval before publication.
- Add publications in `data/publications.json`, including their source, authors and HTTPS link. Label preprints as such.
- Update the membership terms placeholders in `index.html` when agreed by the group.
- Edit contact and draft-data text in `data/site-config.json`. Do not add a personal address without explicit approval.
- Update the activities and explanatory copy in `index.html`; site styles are in `css/styles.css` and browser behavior is in `js/`.

## GitHub Pages deployment

1. Review the release checklist below and commit the approved static files to the repository.
2. Push the repository to GitHub. Keep all site paths relative so the project site works below `/website/`.
3. In the repository, open **Settings → Pages**.
4. Choose **Deploy from a branch**, select the intended branch (usually `main`) and the repository root (`/`), then save.
5. Wait for the Pages deployment workflow to finish. The expected project-site URL is <https://planktonimagerusergroup.github.io/website> when the repository is named `website` under the `planktonimagerusergroup` account.

## Pre-publication review

- Obtain PIUG approval for institution participation, group status, organisation names, coordinates and public URLs.
- Confirm instrument-status labels and all listed vessel, site and container associations. Unknown activity is deliberately labelled “To be confirmed”.
- Obtain each data owner's approval for the prepared sampling points, date coverage and draft-data statement.
- Confirm the derivative contains no personal data, private email addresses, internal paths, Azure identifiers, credentials, or operational details that are not cleared for release.
- Confirm resource links, contact arrangements, partner wording, and any meeting/publication materials are approved for public use.
- Keep the prepared points out of the public branch until data governance approval is complete, if approval is pending.

Institution names, locations and platform associations are drawn from the supplied project brief and still require partner review. Institution public URLs are left blank unless supplied directly; the Plankton Analytics link was supplied in the brief. No PIUG public contact address was present in the supplied materials, so the editable contact configuration remains a placeholder.