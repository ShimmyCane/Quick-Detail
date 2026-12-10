# LA Lucas Museum, Exposition Park: traced AI draft

A traced draft of the site and the street elevation, from the 2017 site plan and rendering 1. Built by `tools/generator/lucas-traced.js` into `docs/examples/lucas-traced/`. An AI draft from published drawings. It is not a survey and it is not checked against a parcel record.

## Sources

| # | Source | What it gave |
|---|---|---|
| 1 | Los Angeles Theatres blog, Lucas Museum post (Bill Counter), https://losangelestheatres.blogspot.com/2025/01/lucas-museum.html | 2017 site plan (481 x 1200 px), rendering 1 (1580 x 620 px), building facts (five storeys, 115 ft, about 300,000 sf, parking) |
| 2 | ArchDaily, "First look at the completed Lucas Museum of Narrative Art", https://www.archdaily.com/1184508/first-look-at-the-completed-lucas-museum-of-narrative-art-opening-september-22-2026 | 185 ft arch span, 11-acre site inside a 13-acre campus |
| 3 | Lucas Museum, "Explore Our Campus", https://lucasmuseum.org/explore-our-campus | 13-acre campus, two cinemas, native planting (more than 200 trees; the other source says more than 300) |

The drawings and images are credited to their sources and are not licensed for republication. They are kept in the research folder of the Increment Viewer repository (`research/lucas-museum/images/`), not in this repo.

## Scale

- **Plan: 2.3 ft per plan pixel (0.70 m).** Taken from the soccer pitch on the 2017 plan. The pitch lines were measured by eye on a 4x enlargement: width 101 px against 68 m, length 147 px against 105 m, centre circle 26 px against 18.3 m, penalty area 55 px against 40.3 m. Each gives 2.2 to 2.4 ft per px.
- **Elevation: 0.48 ft per rendering pixel.** The 185 ft arch span is matched to the canopy opening in the rendering, and the 115 ft roof is checked against the lobe top. Perspective is not corrected. About +/-10%.
- **Working scale in the file:** `1/16"=1'-0"`, with coordinates in feet x 12 as in the other Quick Detail site specs. The sheet is drawn in real size; the app's scale does the reduction.

## What is drawn

| Spec | Content |
|---|---|
| `increment-01-park-and-streets.json` | Park strip (about 380 x 2,550 ft), ten street bands |
| `increment-02-buildings-plaza-and-field.json` | Two lobes and the neck, central plaza and oculus, pond, field, amphitheatre, dashed site block |
| `increment-03-walks-garage-and-notes.json` | Walks (approximated), garage zone, open conflicts noted on the sheet |
| `elevation-01-west-massing.json` | Street elevation: the form traced from rendering 1, canopy opening, grade |
| `elevation-02-west-roof-and-trees.json` | As elevation 1, with roof trees and height marks (grade, L1 to L4, roof at 115 ft) |

Every spec is tagged `AI` and `draft` and has `ai_inferred: true`.

## Assumptions (numbered, weakest first)

1. The street elevation shows a side that is not confirmed. The rendering does not say whether it faces west or east, so the sheet calls it a street elevation.
2. Storey lines at 23 ft are assumed. The rendering shows no floors.
3. The walks are approximated polylines. The curves in the 2017 plan were not traced exactly.
4. The soccer field is the relocated Soboroff field. This is inferred from its position and the 2018 relocation (item 6 of the sources in the research folder), not confirmed.
5. The garage zone is drawn from the 2025 blog's description (three storeys under the south garden). Its capacity is unconfirmed.

## Open conflicts (kept on the sheet, not hidden)

- **Site area:** the dashed block is about 7 ac at scale B against the published 11 ac. The block is hand-drawn, so its outline is about +/-20%.
- **Trees:** more than 200 in one source, more than 300 in another.
- **Garage:** 2,425 spaces (2018 report, unconfirmed) against two levels plus a three-storey garage (2025 blog).
- **Scale A:** the older working scale (4.6 ft per px, from the 185 ft arch) is about twice the soccer-pitch scale. The plan drawings here use the soccer scale. The V2 and V3 review labels in the Increment Viewer still use the older scale and have not been regenerated.
- **Park area:** the 160 ac figure covers all of Exposition Park, so it is not a check on the strip.

## Not done

- The Quick Detail viewer export and the lane tree (the CAAM and Rand Hall pattern). These drawings are specs only.
- A render review in the app. The specs were checked for geometry and finite values, and the geometry was checked on a plain drawing. Note placement has not been checked in the app, and some callouts may overlap.
- A link from the Increment Viewer review. The viewer's images and the Quick Detail files are separate.
