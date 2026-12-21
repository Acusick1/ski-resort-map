# Map + list search UX: established patterns (travel, property, ski)

Date: 2026-12-21

## Summary

Map + list search is mostly a settled pattern, and our draft gets most of it right. On desktop the norm is a **split view**: a scrollable list and an interactive map side by side, with the list showing what the map shows. Baymard's testing backs split view as the default. Filters split into **a few quick filters always visible** (chips or dropdowns above the results) plus an **"All filters" / "Filters" modal**. Sites with many filter types use a persistent sidebar instead. The modal ends with a **"Show N results" button**. Range filters show **the actual values** (min/max boxes, or value bubbles on the handles), never "Any". Airbnb puts a histogram behind its price slider. Pins are **label pins** (price or name tags) for a limited set of prominent results, and the rest get small **dots/mini-pins**. That decluttering by prominence, not numbered clusters, is how Airbnb, Google Hotels and Google Flights Explore cope with density. The list and the map **highlight each other on hover**. On mobile the default is **list-first, with a floating "Map" / "List" toggle**. A map-first app instead puts a **persistent bottom sheet** over the map (Google Maps / Apple Maps). Ski sites are weaker than travel sites. They filter on a few coarse facets (size, summit height, rating), show piste km split by colour, and none we checked offers a usable map-plus-filter discovery tool. That gap is the space this app fills.

Evidence tags: **Observed** = seen on the live site by this agent on 2026-12-21, in the Claude desktop browser pane (desktop widths around 1211 px and 1600 px, plus an emulated 375×812 mobile viewport). **Documented** = the company's or standards body's own docs or blog. **Reported** = third party (research firm or press).

---

## 1. Map/list split

**Desktop: dominant convention = split view, list on the left, map on the right, about 50/50 to 60/40.**

- Airbnb: card list on the left (about 45% of width, two-column card grid) with the map on the right in a rounded panel. The header reads "Over 1,000 homes in Chamonix". Observed ([airbnb.co.uk search](https://www.airbnb.co.uk/s/Chamonix/homes)). On a later reload at a similar width the map was absent and a 4-column grid filled the page. Map visibility depends on breakpoints and possibly on experiments. Observed.
- Airbnb's own paper describes desktop web as a grid of 18 listing cards on the left with a map on the right, where every card has a matching pin. Documented ([Learning to Rank for Maps at Airbnb, arXiv 2407.00091](https://arxiv.org/html/2407.00091v1), 2024).
- Google Hotels: at 1600 px it shows the list on the left (about 60%) and the map on the right. At about 1211 px the map is hidden and the page is list-only. Observed ([google.com/travel/search](https://www.google.com/travel/search?q=hotels%20in%20Chamonix)).
- Google Flights Explore: a **narrow** list column (about 25%) on the left and a **dominant map** (about 75%). This is the closest analogue to "where should I go". Observed ([google.com/travel/explore](https://www.google.com/travel/explore)).
- Zillow: **reversed**, with the map on the left (about 60%) and the list on the right. Observed ([zillow.com/denver-co](https://www.zillow.com/denver-co/)).
- Booking.com: **list-first**. A thumbnail map sits at the top of the filter sidebar with a "Show on map" button. That button opens a full-screen overlay with three columns: filter sidebar, compact list, large map. Observed ([booking.com search](https://www.booking.com/searchresults.en-gb.html?ss=Chamonix)).
- Rightmove: list by default with a "Map view" link. Map view is a separate full-screen map with a "List view" button. Observed ([rightmove.co.uk](https://www.rightmove.co.uk/property-for-sale/Bath.html)).
- Research: Baymard recommends split view as the default for accommodation search. In its data, 70% of OTA/hotel sites defaulted to list view, and 65% of users on those sites never used the map. A separate map view that drops the map-narrowed results when users return to the list "defies users' expectations". Expedia lost the map narrowing for 75% of users who went back to the list. Reported/Documented by Baymard ([The Optimal Layout for Hotel & Property Rental Search Results](https://baymard.com/blog/accommodations-split-view), Feb 2022).

**Mobile: dominant convention = list first, with a floating pill button to switch to the map.**

- Google Hotels on a 375 px viewport: the list is the default, with a floating "View map" pill at the bottom. The map view has a floating "View list" pill, and the filter chips stay on top of the map. Observed.
- Airbnb mobile web (emulated 375 px): list of cards. In this emulation I found no map toggle in the page. The native app was not tested. Observed (with caveat).
- Airbnb's paper says that on its mobile apps "users cannot interact with both list-results and map-results at the same time". That confirms mobile uses separate views rather than a split. Documented ([arXiv 2407.00091](https://arxiv.org/html/2407.00091v1)).
- NN/g (2014, older) found mobile maps on location results slowed users down. Map panning hijacked page scrolling and pins were too small to tap. NN/g recommended list as the default with a map toggle. Documented ([Maps and Location Finders on Mobile Devices](https://www.nngroup.com/articles/mobile-maps-locations/), Jan 2014).
- Map-first apps (Google Maps, Apple Maps) put a persistent sheet over the map rather than a toggle. See section 7.

## 2. Filters placement

**Dominant convention (travel): a row of quick-filter chips/dropdowns plus a "Filters" / "All filters" button that opens a modal. Booking.com and ecommerce sites with many facets use a persistent left sidebar.**

- Airbnb: a "Filters" button followed by a horizontally scrolling row of one-tap amenity chips (Kitchen, Allows pets, Wifi…). The Filters modal groups sections: Recommended, Type of place, Price, Rooms and beds, Amenities, Booking options, Standout stays, then collapsed Property type / Accessibility / Host language. The footer has "Clear all" and **"Show 1,000+ places"**. Observed.
- Google Hotels: an "All filters" button plus chips. Some chips are toggles (Spa, 4+ rating, Under £100, Pool). Others are dropdowns (Price, Property type) that open a small popover with a slider and a "Clear" link. Observed.
- Google Flights Explore: "All filters" plus Stops / Price / Airlines dropdown chips above the list column. Observed.
- Zillow and Rightmove: a top bar of dropdowns (For sale, Price, Beds & baths, then "Filters"; Rightmove has Min/Max Price, Min/Max Beds, Property Type, Filters). Observed.
- Booking.com: a persistent left sidebar of checkbox facets, each with a **match count**. It includes ski-relevant facets: "Distance to nearest ski lift", "Max 1/2 mile", and Landmarks such as ski schools. It also has a free-text "Smart filters" box. Observed.
- Result count: Airbnb puts it in the heading ("Over 1,000 homes"), switching to "…within map area" after a map move, and on the modal's apply button. Google: "Chamonix · 5,999 results". Zillow: "500 of 2,780 homes" overlaid on the map. Rightmove: "Showing 95 out of 623 properties" on the map. Booking: "1,549 properties found". Observed.
- Research:
  - Baymard: horizontal filter toolbars are used on 24% of ecommerce sites and work when there are only a few filter types. With more than 6–8 types, the extras hide behind "All filters", which some users overlook. Documented ([Horizontal vs sidebar filtering](https://baymard.com/research-articles/horizontal-filtering-sorting-design), updated Mar 2025).
  - In accommodation split views specifically, Baymard found a vertical filter sidebar crowded the layout. Plum Guide's horizontal bar tested better. Documented ([accommodations split view](https://baymard.com/blog/accommodations-split-view)).
  - Baymard: always show applied filters in an overview with a per-filter "x". 28% of sites don't. On mobile use a horizontally scrolling chip row with a faded or truncated edge, and don't show only a count. Documented ([Display Applied Filters in an Overview](https://baymard.com/blog/how-to-design-applied-filters), updated May 2026).
  - NN/g: batch (Apply button) suits mobile and goal-driven users. Interactive (live) filtering suits exploratory users when results update instantly. Facet counts help users avoid zero results. Documented ([Applying Filters](https://www.nngroup.com/articles/applying-filters/), 2016).

Active filter display in the wild: Airbnb shows a count badge on the Filters button and a highlighted chip state rather than a chip row. Google shows chip toggles highlighted (e.g. "✕ Nightly total price"). Zillow put a "Remove Boundary ✕" chip on the map. Observed.

## 3. Range sliders

- Airbnb price: a **histogram of the price distribution** behind a dual-handle slider, with editable **Minimum / Maximum** boxes (£40 to £3200+). The histogram carries an accessible text summary ("Most stays cost more than £800 per night."). There's a Total/Nightly toggle. The default is the full range with values shown, never "Any". Observed. Airbnb's 2023 release mentions a "price range graph" in the filter that adapts to the chosen category. Documented ([2023 Summer Release](https://news.airbnb.com/2023-summer-release/)).
- Google Hotels price: a dual slider with **value bubbles above each handle** (£0, £350+) and a faint histogram behind the track. Observed.
- skiresort.info "Mountain height": a dual slider labelled with endpoint values (−1 m to 3899 m), no histogram, and an "Apply" button. Observed ([skiresort.com Europe list](https://www.skiresort.com/en/ski-resorts/europe/)).
- Zillow/Rightmove avoid sliders for price and use min/max dropdowns. Observed.
- Research (Baymard): always pair sliders with text inputs. More than 50% of test users misread dual-handle sliders as single-handle. Use a non-linear scale when the data is skewed, which applies to piste km. Show live value labels. Update results within about 250–500 ms while dragging. A click on the track shouldn't jump a handle. Documented ([Slider interfaces](https://baymard.com/blog/slider-interfaces)). I found no Baymard or NN/g study testing histograms specifically.

## 4. Map pins

- **Label pins for prominent results, dots for the rest (decluttering by prominence):**
  - Airbnb shows oval **price pins** plus smaller unpriced **mini-pins**. Mini-pins get about 8× fewer clicks. Airbnb assigns full pins to listings likely to be booked, and showing fewer pins on mobile raised bookings. Documented ([Improving Search Ranking for Maps](https://airbnb.tech/?p=683), Feb 2026; [arXiv 2407.00091](https://arxiv.org/html/2407.00091v1)). Observed: price pins plus small blank ovals.
  - Google Hotels: price-tag pins for some hotels, small pink dots for others. Observed.
  - Google Flights Explore at Europe zoom: **every destination is a small dot, unclustered**. A subset carries a name + price label, and more prominent places (Rome, Lisbon, Mykonos) get larger label text. Observed.
  - Zillow: dense red dots with price labels on some. Observed.
- **Clustering:** none of the travel sites we observed used numbered cluster bubbles at these zooms. They cap the pin count instead (Airbnb's fixed 18 pins; Rightmove "95 of 623"; Zillow "500 of 2,780"). NN/g found Redfin's numbered cluster icons confused users. Documented ([NN/g mobile maps](https://www.nngroup.com/articles/mobile-maps-locations/)).
- **Hover sync:** hovering a Google Flights Explore list card outlines that destination's label on the map and draws a dashed route from the origin. Observed. Baymard lists sync between list and map as a core benefit of split view. Documented.
- **Selected state:** in Google Hotels mobile, a tapped pin turns filled, enlarged and brand-coloured. Observed. Airbnb's paper notes pins near the map centre get more attention, so Airbnb re-centres the map on the most bookable listings. Documented.
- **Visited state:** commonly cited for Airbnb (visited pins greyed), but **not verified** here.
- **Area outline:** Rightmove and Zillow draw the searched region's boundary polygon. Observed. OpenSkiMap highlights the selected ski area's runs in yellow. Observed.

## 5. Viewport-scoped results

- Airbnb: the list **follows the map automatically**. After a pan or zoom the heading became "Over 1,000 homes within map area", the search box changed to "Homes in map area", and the URL gained `search_by_map=true`. There was no checkbox. Observed. (A "Search as I move the map" checkbox existed in older versions. Reported, [ClickZ](https://clickz.com/?p=94783), undated.)
- Google Hotels: an **"Update list when map moves"** checkbox on the map, **off by default**. When it's off, a prompt offers "Update list to match adjusted map?". Observed.
- Zillow: the list follows the map. Observed (count changes with bounds; "500 of 2,780 homes").
- Google Flights Explore: prices and destinations update as the map moves. Reported ([Going](https://going.com/guides/how-to-use-google-flights-explore), secondary).
- Zoomed out: sites cap or thin the pins rather than show everything (see section 4). Booking and Rightmove keep a separate list view whose scope is the searched place, not the map.

## 6. Detail behaviour and shortlist

- Selecting a result on all the travel/property sites eventually **navigates to a detail page**. Pins first show a small card: Airbnb and Google show a preview card on the map. That preview is commonly reported but not re-verified here. On Google Hotels mobile, tapping a pin only highlighted it in my session.
- OpenSkiMap is the closest ski analogue. Clicking an area opens a **left side panel** with the name, region breadcrumb, vertical with base–summit range, downhill km with a **difficulty colour bar**, nordic km, lift counts and a slope-aspect rose. The area's runs highlight on the map, and the URL updates (`?obj=`) so the view is shareable. Observed ([openskimap.org](https://openskimap.org/)).
- Shortlists: a heart/save icon on every card is universal (Airbnb, Booking, Zillow, Rightmove "Save"). Observed. Airbnb mobile has a "Wishlists" tab in the bottom nav. Observed. Side-by-side compare is **rare** on travel sites. skiresort.info has a "Comparison" section and a tick on each list row, but its mechanics weren't checked.

## 7. Mobile bottom sheet details

- Apple HIG: resizable sheets rest at **detents**. System detents are medium (about half height) and large (full). Custom detents are allowed. Include a **grabber**, which can be tapped to cycle detents and works with VoiceOver. Supporting medium gives progressive disclosure. A nonmodal sheet lets people keep interacting with the parent view. Documented ([HIG: Sheets](https://developer.apple.com/design/human-interface-guidelines/sheets), changelog to Mar 2026).
- Material (M1 spec): use a **persistent bottom sheet** so place details stay visible while the user pans the map. Users can swipe it to full screen, where its content scrolls. Documented ([Material bottom sheets](https://m1.material.io/components/bottom-sheets.html)). The M3 page wasn't readable by fetch. Compose's sheet states are Hidden / PartiallyExpanded / Expanded. Documented ([Android Compose docs](https://developer.android.com/develop/ui/compose/components/bottom-sheets)).
- NN/g: map sheets (Google Maps) start nonmodal and often turn modal when fully expanded. Support Back to dismiss and show a visible close X, because grab handles get ignored. Don't stack sheets. Keep sheet content short. Documented ([Bottom Sheets: Definition and UX Guidelines](https://www.nngroup.com/articles/bottom-sheet/), Jun 2023).
- Google Maps' place sheet: the peek state shows the name, half shows photos and rating, full shows details. A sliver of map stays visible at full height (2025 redesign). Reported ([9to5Google](https://9to5google.com/2025/01/21/google-maps-redesign-sheets/); developer write-ups). Not an official Google spec.

## 8. Published UX research (index)

| Source | Finding relevant to us |
|---|---|
| [Baymard: split view](https://baymard.com/blog/accommodations-split-view) (2022) | Default to list+map split view; map narrowing must persist; avoid vertical filter sidebars and overlays inside split view |
| [Baymard: sliders](https://baymard.com/blog/slider-interfaces) | Pair with inputs, non-linear scale for skewed data, live labels, fast updates |
| [Baymard: applied filters](https://baymard.com/blog/how-to-design-applied-filters) (2026) | Always show removable applied-filter chips; on mobile, a scrolling chip row |
| [Baymard: horizontal vs sidebar](https://baymard.com/research-articles/horizontal-filtering-sorting-design) (2025) | Toolbar works for 6–8 or fewer filter types; beyond that, sidebar |
| [NN/g: applying filters](https://www.nngroup.com/articles/applying-filters/) (2016) | Batch vs live filtering; counts prevent zero results |
| [NN/g: bottom sheets](https://www.nngroup.com/articles/bottom-sheet/) (2023) | Close X + Back, no stacked sheets, short content |
| [NN/g: mobile maps](https://www.nngroup.com/articles/mobile-maps-locations/) (2014) | Scroll-vs-pan conflicts, tiny pins, avoid numbered clusters, list default on mobile web |
| [Airbnb Tech: maps ranking](https://airbnb.tech/?p=683) (2026) and [arXiv](https://arxiv.org/html/2407.00091v1) | Attention is by map position, not rank; fewer pins help; tiered pins (price vs mini) |
| [Apple HIG: sheets](https://developer.apple.com/design/human-interface-guidelines/sheets) | Detents, grabber, nonmodal sheets |
| [Material bottom sheets](https://m1.material.io/components/bottom-sheets.html) | Persistent sheet over a map |

## 9. Ski-specific sites

- **skiresort.info (now redirects to skiresort.com):** each list row gives a test-rating score, **vertical with base–summit** ("1778 m (600 m – 2378 m)"), **total piste km plus blue/red/black km** as coloured segments, lift count and day-pass price. Filters are Rating, Size, Mountain height (a summit-range slider) and Ski pass. Sort options include "Best results". There are canned rankings (Biggest, Highest ski resorts, **Highest base stations**, Glacier ski resorts, Biggest elevation difference). There's also a "Map view" link and a "Comparison" section. Observed. Its test reports rate "Snow reliability" as a category. Documented on site. Good: dense comparable stats per row, km split by colour. Bad: ad-heavy, paginated (50 per page), and the map is separate from the filters. It has no filter for piste km at altitude.
- **OnTheSnow:** ranked "Top Rated" lists by category tabs (Overall, Beginner, Intermediate, Expert, Family…) built from user ratings, plus browse by region and pass. No faceted filter or compare tool was evident on the compare page. Documented/observed by fetch ([onthesnow.com/myresorts/compare](https://www.onthesnow.com/myresorts/compare)).
- **Ski Club of Great Britain:** resort list filters are Country/Continent, Suitability (Beginner Friendly, Great for Intermediates, Plenty of Advanced Terrain, Experts Only!), Fast Lifts, Green credentials and **"Good Snow Reliability"** (a binary flag), applied with an "Apply filters" button. Results are cards with a count ("Showing 353 resorts"). No map and no altitude or size filter were seen. Observed by fetch ([skiclub.co.uk resorts](https://www.skiclub.co.uk/?p=6921)). Resort pages show "Altitude: base m – top m". Observed by fetch.
- **PeakRankings:** a 100-point Mountain Score from 10 equally weighted categories: Snow, Resiliency, Size, Terrain Diversity, Challenge, Lifts, Crowd Flow, Facilities, Navigation, Aesthetic. Snow covers accumulation, density, how fast it gets tracked out, thin cover and preservation, and excludes snowmaking. Results come as ranked regional lists, including Europe. Documented ([methodology](https://www.peakrankings.com/content/unpacking-our-rankings-methodology-the-peakrankings-mountain-score)).
- **Snow-Forecast:** not verified. Search returned nothing from the site.
- **Fatmap:** shut down on 1 Oct 2024. Only 3D maps and basic route info moved into Strava (paid). Reported ([TechCrunch](https://techcrunch.com/2024/06/26/strava-to-shutter-3d-mapping-platform-fatmap-18-months-after-acquisition), Jun 2024). It is no longer a reference point.
- **OpenSkiMap:** a full-screen terrain map with every ski area's runs drawn, plus a search box and nothing else: no filters, no list. The area panel is described in section 6. Observed. It treats Méribel as its own area rather than part of Les 3 Vallées. Observed. This is the same area-identity problem our "linked areas" solve.
- **Booking.com** (not a ski site) is the only mainstream site we saw with a ski-relevant facet ("Distance to nearest ski lift"). Observed.

How ski sites handle the key dimensions:
- **Size:** total piste km, often split by colour.
- **Altitude:** base–summit range, and skiresort.info adds a summit slider and a "highest base stations" ranking.
- **Snow-sureness:** an editorial rating or a binary flag (Ski Club "Good Snow Reliability", skiresort.info "Snow reliability" stars, PeakRankings Snow score).

No site we checked offers **"km of piste above X m"**. That is a genuine differentiator, not a deviation from convention.

---

## Implications for ski-resort-map

| Draft element | Convention | Verdict |
|---|---|---|
| Desktop left panel (search + Filters/Results tabs) beside the map | Split view: list left, map right (Airbnb, Google, Explore) | **Matches** the layout. **Deviates** in putting filters and results behind tabs: travel sites show filters (chips/bar) *and* the list at the same time. Hiding the list while filtering breaks the "see results change as I filter" loop that Baymard and NN/g favour. Change: put a compact filter bar or chips at the top of the panel, results below, and "All filters" as a full panel or modal with a "Show N areas" button. |
| Panel width | Explore uses about 25% list / 75% map for discovery; hotels use 40–60% | Prefer a **narrow panel (about 360–420 px)**. Our job is discovery across the Alps, like Explore. |
| Filters grouped: Altitude / Size / Level / Snow | Grouped sections in a modal (Airbnb); 6–8 or fewer types is fine for a toolbar | **Matches.** We have about 6 filter types, within Baymard's toolbar range. Promote the 2–3 most used (e.g. Altitude km-above-X, Piste km, Level) to inline chips. Keep the rest in the full panel. |
| Histogram sliders always showing values | Airbnb histogram plus min/max inputs; Google value bubbles | **Matches.** Add **editable min/max inputs** (Baymard) and a **non-linear scale** for piste km, which is heavily skewed. |
| Altitude as "km of piste above X m" | Not offered anywhere; sites use summit range or a base ranking | **Justified deviation**, since the convention (summit/base) is what the owner found misleading. Show base–summit on the card as familiar context, as skiresort.info and Ski Club do. |
| Active filters as removable chips | Baymard: always show an applied-filter overview with an x, plus Clear all | **Matches.** Add "Clear all". On mobile, use a scrolling chip row with a faded edge. |
| Results scoped to map viewport | Airbnb and Zillow auto-follow; Google uses an opt-in checkbox | **Matches** the Airbnb model. Change the heading to make the scope explicit, e.g. "42 areas in map view (of 312 matching)", like Airbnb's "within map area" and Zillow's "500 of 2,780". |
| Sortable rows: name, country, piste km, vertical, difficulty bar | skiresort.info rows: vertical with base–summit, km with colour split, lifts | **Matches**, and the difficulty bar is the established ski idiom. Add a **hover sync** between row and pin (Explore). Consider a save/heart later, since it is universal, but a "not now" decision on shortlists is defensible for a prototype. |
| Unclustered pins sized by piste km | Explore: unclustered dots at continent zoom; Airbnb/Google: tiered label pins vs dots; NN/g: avoid numbered clusters | **Matches** the direction. Add **tiers**: labels only for the top N matching areas in view (by piste km or the current sort), dots for the rest, and cap the number of labels. Sizing by km is our own addition and is reasonable. Keep the size range modest so small areas stay tappable. |
| Colour by match state only (grey = non-match) | Travel sites usually *hide* non-matches; ours keeps them as context | **Acceptable deviation.** Keeping greyed non-matches suits discovery ("what's near"). Make grey dots small and non-interactive or low-priority so they don't compete. Add a clear **selected** state (filled, enlarged, raised above other pins), per Google. |
| Clicking an area replaces the panel with a detail card + outline on the map | Travel: preview card then a detail page. OpenSkiMap: left panel plus highlighted runs, with a URL | **Matches** OpenSkiMap, the closest analogue. Keep a visible **Back to results** and preserve scroll position (Baymard: don't lose narrowing). Put the area in the URL. On desktop hover, consider a lightweight pin preview (name + 3 stats) before the click. |
| Mobile 3-snap bottom sheet (peek/half/full) | Map-first apps (Google/Apple Maps) use a persistent sheet with detents; travel sites mostly use a list/map toggle | **Justified**, because our product is map-first. Follow HIG/NN/g: a grabber, a visible close on the detail state, Back closes detail, no stacked sheets, and the map stays pannable at peek and half. Peek should show the **result count + active filter chips** (e.g. "42 areas · ≥30 km above 2,000 m"). Half shows the list. Full shows list or filters. Put a "Filters" button on the sheet header, not hidden at full. |
| No shortlist/compare | Hearts are universal; compare is rare | Fine for now. Hearts are the cheapest next step if the owner wants it. |

**Top recommendations**
1. Show filters and results together. Replace the Filters|Results tabs with inline chips at the top of the panel, results below, and an "All filters" panel with a "Show N areas" button.
2. Tier the map pins: labels for the top N matches in view, dots for everything else, and a strong selected state. Add hover sync between rows and pins.
3. Give sliders editable min/max inputs and a non-linear scale for skewed stats (piste km, vertical).
4. Make the scope explicit in the results heading ("N in view of M matching") and in the mobile sheet's peek.
5. Area detail: Back preserves list state, the URL reflects the selected area, and on mobile the detail gets a visible close and Back-to-dismiss.

## Gaps / couldn't verify

- Airbnb native app map/list behaviour and its bottom-sheet snap points. Not tested, and no primary source was found.
- Airbnb "visited pin" state and its desktop map preview card. Commonly reported, not re-verified.
- Expedia/Hotels.com, Vrbo, Hostelworld, Komoot and Skyscanner Explore weren't observed. Skyscanner is described only from its own tips pages ([Everywhere search](https://www.skyscanner.com/tips-and-inspiration/choose-your-next-adventure-skyscanner-everywhere-search)): a dot map coloured by direct vs connecting flight, with boxes highlighting the best deals.
- The Material 3 bottom-sheet guidelines page could not be fetched (JS-rendered). The M1 spec and Compose docs were used instead.
- No primary research found that tests **histogram** sliders specifically.
- The Snow-Forecast resort finder was not checked. The skiresort.info Comparison mechanics and its "Size" filter options weren't explored.
- Airbnb's desktop map visibility varied between two loads at similar widths (split view once, grid-only once), likely a breakpoint or an experiment. Layouts on all these sites are A/B tested, so observations are a snapshot from 2026-12-21.
