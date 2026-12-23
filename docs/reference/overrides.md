# Overrides

Each table in [`pipeline/overrides.toml`](../../pipeline/overrides.toml) is one linked area. Its key becomes the area's id.

| Field | Meaning |
|---|---|
| `at` | List of `[longitude, latitude]` points. Each takes the whole automatic linked area nearest it, so several points merge areas. |
| `ski_areas` | List of OpenSkiMap ski area ids. Their runs and lifts move into this area, out of their automatic one. |
| `name` | Replaces the automatic display name. |
| `villages` | Sets the member villages. Nothing else provides them. |

A table needs `at`, `ski_areas` or both. `ski_areas` claims win over `at` claims, so one override can split part of an area out while another takes the rest.
