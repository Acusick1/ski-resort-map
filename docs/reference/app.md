# App

What the app at <https://acusick1.github.io/ski-resort-map/> shows and how it responds.

## Pins

| Element | Behaviour |
|---|---|
| Size | A pin's area is in proportion to its piste km. All pins scale together with the zoom. |
| Overlaps | A pin that would overlap a larger one is hidden until you zoom in. Its area stays in the list, and pointing at or opening its row shows the pin. |
| Names | Up to 25 areas in view are named where there is room: the open area first, then the largest. |
| Grey dots | Areas that don't match the filters. They have a tooltip, but clicking one doesn't open it. |

Hovering a pin or a list row shows the area's outline.

Hovering a pin or grey dot with a mouse shows a tooltip, unless the area is open. It has the name, countries, piste km, vertical and difficulty bar.

## List

The list shows the matching areas in view and follows the map as it moves. It has at most 100 rows, and sorts by:

- piste km
- vertical
- km of piste above the chosen altitude
- snow reliability
- name

## Area detail

The detail opens under the area's row, or above the list when the area has no row there. It shows:

- countries, when it is above the list; otherwise the row has them
- glacier terrain and the levels the area is good for
- member villages
- piste km, km above the chosen altitude, vertical, lifts and freeride km
- snow reliability
- piste km per altitude band, with the summit and base elevations
- piste km by difficulty
- a link to the area on OpenSkiMap

### Open, zoom and close

| Action | How | Effect on the map |
|---|---|---|
| Open | Click a pin or row, or pick a search result | Pans only if the pin is out of sight |
| Zoom | Click the open area's pin, or press <kbd>Z</kbd> in its row or detail | Fits the outline into the part the panel leaves visible |
| Close | Click the row again or an empty part of the map, or use Escape, Back or the × that a detail above the list has | After a zoom, returns to the earlier view unless you have moved the map since |

A double click on a pin opens the area and zooms to it.

While an area is open, the list keeps its areas until you move the map or zoom to the area.

## Search

The search box finds an area by its name or the name of one of its villages, and opens its detail.

## Filters

Each filter has a row that shows what it is set to.

| Row | Filters by |
|---|---|
| Altitude | Km of piste above a chosen altitude |
| Size | Piste km and vertical |
| Good for | Beginner, intermediate and expert. An area must suit every level chosen. |
| Snow | Snow reliability and glacier terrain |
| Country | Countries. An area must be in at least one of those chosen. |

- **Good for** has its toggles in the row. The other rows expand to their controls, one at a time, and have a × once set.
- **The Filters heading** collapses the section to one line that lists the active filters.
- **Sliders** draw a histogram of all areas. Those for altitude and size step through non-linear stops, and their boxes take values between the stops.
- **The altitude histogram** leaves out areas with nothing above the chosen altitude. Those areas still match until you set a minimum.

## Phones

On a screen up to 640 px wide, the panel is a bottom sheet that rests at peek, half or full height. Drag its header, or tap the grabber to step through the heights.

- The filters start collapsed, and stay collapsed unless the sheet is full.
- The list keeps its map view while the sheet is full.
- The search box, filters and sort are hidden while an area is open.

## Shared links

The URL carries the filters, the sort, the open area and the map view. A link to an area frames that area's outline, whatever map view it carries.
