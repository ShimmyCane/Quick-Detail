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

## How each element was traced

Measured from the pixels (scripts run on the source images; the data is in `trace-plan.json` and `trace-elevation.json`):

- **Park strip, x 158 to 321, y 61 to 1146** (colour profile across the park edges).
- **Vermont Ave (x 136 to 158), Bill Robertson Ln (x 321 to 341), Exposition Blvd (y 14 to 60), MLK Jr Blvd (y 1146 to 1199)**: road bands from the same profiles.
- **Pond**: the blue-green mask, as a polygon.
- **Soccer field**: the green mask, as a polygon. This is the green block around the pitch, not the pitch lines alone.
- **Upper lobe**: the outline of the black ink, as a polygon (52 points).
- **Lower lobe**: an ellipse fitted to the ink in its band, centred at (252, 534).
- **Oculus**: the white disc in the neck, centred at (248, 477).
- **Street elevation top edge, x 450 to 1280**: the building against the dark sky, column by column, with a running median to remove the palm and roof-tree spikes.
- **Canopy arch, x 900 to 1266**: the dark opening under the body, column by column (the people and trees inside the arch were too noisy for x 910 to 1000, so those points are interpolated).

Estimated by eye (flagged in the data files):

- The right-hand top edge in shadow, past x 1280.
- The underside of the body, left of the arch (the nose) and right of the arch.
- The arch feet at grade.

Not traced: the walks and paths, the tree rows, the dashed site block, the grey landform mound, the neck between the lobes and any garage. The earlier hand-placed walks, garage and amphitheatre have been removed, because they were not in the source.

Checked by drawing the measured geometry over the source images (not by eye): the plan overlay and the elevation overlay both sit on the drawn features.

## Floor plans (added)

The five 2017 floor plans are in the research folder (`images/plans/`). The blog post captions them as the 1st to 5th floor (`Lucas-plan-3d-2017.jpg` is the 3rd floor). Their printed dimensions are the scale: each floor is calibrated against its own dimension lines, and the traced outlines are checked against the printed dimensions below.

| Floor | Level label | Scale (ft per px) | Traced outline vs printed dimension |
|---|---|---|---|
| 1st | ground (label not read) | 0.69, **not verified** | no legible dimensions |
| 2nd | +15'-0" (Education) | 0.576 | pod 165.9 x 223.5 ft vs 165'-8" x 225'-1"; egg 123 ft tall vs 126'-6" |
| 3rd | +30'-0" (Library) | 0.695 | pod 165.4 x 218.2 ft vs 165'-11" x 218'-5"; library 155.7 x 144.6 ft vs 156'-5" x 145'-4" |
| 4th | +49'-0" (Gallery) | 0.689 | bean 225.3 x 659.4 ft vs 224'-10" x 664'-3" |
| 5th | +71'-6" (Event Space) | 0.71 | restaurant 328 ft tall vs 323'; exhibition 120.7 ft vs 117'-5" |

How they were traced: each plan was rotated 90 degrees (the blog says north is at the right on these plans), the printed dimension lines were removed, and the outer wall outline was taken as the largest remaining contour. Only the outer envelope is traced. Interior walls, rooms and stairs are not.

Known gaps:
- The 1st floor's dimensions are not legible at source resolution, so its scale is a placeholder and the sheet says so.
- The 2nd floor's egg and pod disagree with each other by about 4 %, so one scale was chosen between them.
- The 1st-floor archive block is traced from thinner lines and may be incomplete.
- The floor levels come from labels on the plans (+15, +30, +49, +71.5 ft). The site ground level has not been established from the sources.

Layout: the floors are placed in a row east of the site in increment 4 (`increment-04-floors-beside-site.json`). This is a layout for comparison, not their true position on the site.

## What is drawn

| Spec | Content |
|---|---|
| `increment-01-park-and-streets.json` | Park strip and the four road bands |
| `increment-02-buildings-plaza-and-field.json` | Pond, field, upper and lower lobes, oculus |
| `increment-03-not-traced-and-conflicts.json` | As increment 2, with the list of what was not traced and the open conflicts |
| `elevation-01-west-massing.json` | Street elevation: skyline, body underside, canopy opening, grade |
| `increment-04-floors-beside-site.json` | As increment 3, with the five floor outlines in a row east of the site |
| `elevation-02-west-roof-and-trees.json` | As elevation 1, with roof trees and height marks (grade, L1 to L4, roof at 115 ft) |

Every spec is tagged `AI` and `draft` and has `ai_inferred: true`.

## Assumptions (numbered, weakest first)

1. The street elevation shows a side that is not confirmed. The rendering does not say whether it faces west or east, so the sheet calls it a street elevation.
2. The right end of the roof is clamped at 120 ft, because the rendering shows it rising only because it is nearer the camera. The rendering also runs past its right edge, so the elevation is open there.
3. Storey lines at 23 ft are assumed. The rendering shows no floors.
4. The soccer field is the relocated Soboroff field. This is inferred from its position and the 2018 relocation, not confirmed.
5. The scale on the plan comes from the soccer pitch markings. The elevation scale comes from the 185 ft arch span (measured at about 176 ft here) and the 115 ft roof.

## Open conflicts (kept on the sheet, not hidden)

- **Site area:** the traced lower dashed block is about 1.7 ac at scale B, against the published 11 ac. The upper dashed area around the pond is not traced, so the gap is not explained by it alone. The dashed lines were read at 4x, so the outline is about +/-5 px.
- **Trees:** more than 200 in one source, more than 300 in another.
- **Garage:** 2,425 spaces (2018 report, unconfirmed) against two levels plus a three-storey garage (2025 blog).
- **Scale A:** the older working scale (4.6 ft per px, from the 185 ft arch) is about twice the soccer-pitch scale. The plan drawings here use the soccer scale. The V2 and V3 review labels in the Increment Viewer still use the older scale and have not been regenerated.
- **Park area:** the 160 ac figure covers all of Exposition Park, so it is not a check on the strip.

## Not done

- The walks, tree rows, the dashed site block and the neck are not traced (see above). They need a higher-resolution source or the planning case drawings.

- The Quick Detail viewer export and the lane tree (the CAAM and Rand Hall pattern). These drawings are specs only.
- A render review in the app. The specs were checked for geometry and finite values, and the geometry was checked on a plain drawing. Note placement has not been checked in the app, and some callouts may overlap.
- A link from the Increment Viewer review. The viewer's images and the Quick Detail files are separate.
