# Identity Attribute Dashboard - SailPoint IdentityIQ Plugin

A drag-and-drop IdentityIQ plugin that adds a dashboard for analysing
identities by a configurable identity attribute (for example `type`:
employee / contractor / service, or `category`, `employeeType`, ...).

**Version 1.0.4** &nbsp;|&nbsp; **IdentityIQ 9.0+** (Jakarta EE, Java 17/21 runtime)

![Dashboard overview](docs/screenshots/dashboard-overview.jpg)

> **A note on naming.** The product name is **Identity Attribute Dashboard**.
> The internal plugin name is still `IdentityTypeDashboard` (plugin zip name,
> `pluginPage.jsf?pn=IdentityTypeDashboard`, REST base path
> `/plugin/rest/identityTypeDashboard`, Java package `...identitytype`).
> It was deliberately not renamed so existing installs, bookmarks and API
> callers keep working. Everything a user sees says *Identity Attribute
> Dashboard*.

---

## Contents

* [What's new in 1.0.4](#whats-new-in-104)
* [Features](#features)
* [Requirements and compatibility](#requirements-and-compatibility)
* [Install](#install)
* [Configuration](#configuration)
* [Using the dashboard](#using-the-dashboard)
* [Security model](#security-model)
* [REST API reference](#rest-api-reference)
* [Building from source](#building-from-source)
* [Project layout](#project-layout)
* [Troubleshooting](#troubleshooting)
* [Removing the plugin](#removing-the-plugin)
* [References](#references)

---

## What's new in 1.0.4

**New features**

* **Click a chart to drill down.** Click a donut slice or a bar to open that
  type's identity list. Clicking the green *Active* or red *Inactive* bar opens
  the list already filtered to that status.
* **"No value" card.** Shows how many identities have *no value* for the
  configured attribute. They are not part of any per-type chart, so this makes
  the gap visible instead of leaving the totals looking inconsistent.
* **Search and sort in the drill-down.** A search box and click-to-sort column
  headers, with a "3 of 20 on this page match" counter. They work on the page
  currently loaded, because the server returns one page at a time.
* **Identity names are links** that open the identity's IdentityIQ page.
* **Download charts as PNG** (button on each chart card).
* **"Updated hh:mm" stamp** in the header. Data is cached on the server (see
  `cacheTtlSeconds`); *Refresh* clears the cache and reloads.

**Redesign**

* Navy / orange theme with the same soft grey page background used by the
  IdentityIQ 9.0 Application page.
* KPI cards with icons and a "% of all identities" caption.
* Segmented pill selectors for the chart type; brand colour palette.
* Statistics table and drill-down table styled like the standard 9.0
  datatables; a coloured dot per type that matches the chart colour; a slim
  active / inactive bar with a percentage.
* Proper icons instead of emoji; keyboard-accessible table rows and sortable
  headers; reduced-motion support; light and dark theme.

**Platform**

* **IdentityIQ 9.0 / Jakarta EE.** REST resources use `jakarta.ws.rs.*`.
  `minSystemVersion` is now `9.0`. For IdentityIQ 8.x use the code from commit
  `56eccf1` (the last `javax.ws.rs` version).
* Includes the earlier hardening: CSV export columns are restricted to the
  configured allow-list, spreadsheet formula-injection characters are neutralised,
  and `totalIdentities` always counts every identity.

---

## Features

| Area | Feature |
|---|---|
| Summary | Total / active / inactive identities, number of types, identities with no value |
| Charts | Distribution (Donut, Pie, Polar) and Active vs Inactive (Column, Bar, Stacked, Line, Area); click to drill down; PNG download |
| Statistics table | Per-type totals with active / inactive bar; click a row to drill down |
| Drill-down | Paged identity list, status filter, page size, column chooser, search, sort, identity links |
| Export | Streamed CSV (UTF-8 with BOM), memory safe, formula-injection safe |
| Theme | Light and dark mode (remembered in the browser) |
| Navigation | Navbar icon on every IdentityIQ page for users who hold the right |
| Server | Configurable attribute, in-memory cache with TTL, health endpoint |
| Security | SPRight `ViewIdentityAttributeDashboard` on the page, snippet and REST endpoints |

---

## Requirements and compatibility

| | |
|---|---|
| IdentityIQ | **9.0 or later** (Jakarta EE namespace) |
| Runtime Java | Whatever your IdentityIQ 9.0 server runs (17 / 21) |
| Build | Apache Ant 1.10+, JDK 17 or 21 (bytecode target is Java 8) |
| Browser | Current Chrome / Edge / Firefox (the segmented chart selector uses CSS `:has()`) |

The plugin ships its own Chart.js (`ui/js/vendor/chart.umd.min.js`); it does not
depend on IdentityIQ's Angular and needs no internet access.

> **Important on 9.0:** all plugin REST resources are served by one shared
> servlet. If *any* installed plugin still contains `javax.ws.rs` classes, that
> servlet fails to start and **every** plugin's REST calls return 404. See
> [Troubleshooting](#troubleshooting).

---

## Install

1. Build the zip (see [Building from source](#building-from-source)) or use a
   release zip.
2. In IdentityIQ: **gear icon > Plugins > New**, upload
   `IdentityTypeDashboard.<version>.zip`.
3. On the plugin card click **Configure** and set the identity attribute
   (default `type`). Other settings can stay at their defaults.
4. Give users the SPRight `ViewIdentityAttributeDashboard` (or the bundled
   capability `IdentityAttributeDashboardUser`).
5. Open it from the navbar icon, or go to
   `/identityiq/plugins/pluginPage.jsf?pn=IdentityTypeDashboard`.

To upgrade, uninstall the previous version (or install a higher version number)
and hard-refresh the browser (Ctrl+F5) so cached CSS / JS is replaced.

---

## Configuration

Settings live in `manifest.xml` and are edited with **Configure** on the plugin
card.

| Setting | Type | Default | Notes |
|---|---|---|---|
| `identityTypeAttribute` | string | `type` | Identity attribute used to group identities. Must exist in the Identity object configuration. |
| `pageSize` | int | `50` | Default drill-down page size (hard maximum 500). |
| `cacheTtlSeconds` | int | `300` | Server-side cache for summary / distribution. `0` disables caching. |
| `includeInactiveByDefault` | boolean | `true` | When `false` the per-type distribution counts active identities only. |
| `maxExportRows` | int | `50000` | Hard cap on rows in one CSV export. |
| `displayColumns` | string | *(empty)* | Comma-separated Identity attributes for the drill-down table **and the CSV export**, for example `name,email,title,location`. |

**About `displayColumns`.** It is an allow-list. When empty, the drill-down and
the export use `name, displayName, email, status, department, manager`. The
*Columns* chooser in the UI can only hide / show columns from this list, and a
caller cannot request other attributes through the export endpoint. To show more
columns, add them to this setting.

---

## Using the dashboard

* **KPI cards** - total, active, inactive, number of types, and (when present)
  identities with no value for the configured attribute.
* **Charts** - pick the chart type with the pill selector. Click a slice or bar to
  drill down. The download icon saves the chart as a PNG.
* **Statistics table** - one row per type with the active / inactive split.
  Click a row to open its identities.
* **Drill-down**
  * filter by *All / Active only / Inactive only* and set the page size;
  * **Columns** shows or hides columns;
  * the search box filters the loaded page; click a header to sort it;
  * click an identity name to open that identity;
  * **Export CSV** downloads the whole filtered set (up to `maxExportRows`),
    using the columns currently visible.
* **Refresh** clears the server cache and reloads all data.
* The moon / sun button switches theme.

![Drill-down with search and sort](docs/screenshots/drilldown-search-sort.jpg)

![Dark mode](docs/screenshots/dark-mode-drilldown.jpg)

---

## Security model

* The full page, the navbar snippet and every REST endpoint (except `/health`)
  require the SPRight **`ViewIdentityAttributeDashboard`**
  (`import/install/IdentityTypeRights.xml`, which also defines the capability
  `IdentityAttributeDashboardUser`).
* Queries use IdentityIQ `Filter` / `QueryOptions`; no SQL string building.
* CSV export columns are restricted to the `displayColumns` allow-list, and cell
  values starting with `=`, `+`, `-`, `@`, tab or CR are prefixed with `'` so
  spreadsheets treat them as text.
* The JavaScript client sends IdentityIQ's `X-XSRF-TOKEN` header, and all
  server-supplied values are HTML-escaped before they are rendered.
* `/health` is intentionally open for monitoring.

---

## REST API reference

Base path (every endpoint):

```
/identityiq/plugin/rest/identityTypeDashboard
```

| Method | Path | Right | Returns |
|---|---|---|---|
| GET  | `/summary` | required | totals + per-type distribution |
| GET  | `/distribution` | required | per-type statistics (drives the charts) |
| GET  | `/types` | required | distinct values of the configured attribute |
| GET  | `/types/{type}/identities` | required | one page of identities |
| GET  | `/types/{type}/export` | required | streamed CSV |
| GET  | `/config` | required | current settings + available attributes |
| GET  | `/health` | none | liveness check |
| POST | `/refresh` | required | clears the cache |

### GET /summary

```json
{
  "attributeName": "type",
  "totalIdentities": 464,
  "activeIdentities": 447,
  "inactiveIdentities": 17,
  "distributionByType": [
    { "identityType": "employee",   "totalCount": 170, "activeCount": 153, "inactiveCount": 17, "activePercentage": 90.0 },
    { "identityType": "contractor", "totalCount": 75,  "activeCount": 75,  "inactiveCount": 0,  "activePercentage": 100.0 }
  ]
}
```

`totalIdentities` always counts **all** identities. The per-type rows only cover
identities that have a value for the attribute, so
`totalIdentities - sum(totalCount)` is the number of identities without one (the
"No value" card).

### GET /distribution

The `distributionByType` array on its own, sorted by total descending.

### GET /types

```json
{ "attributeName": "type", "types": ["contractor", "employee", "service"] }
```

### GET /types/{type}/identities

| Query | Default | Description |
|---|---|---|
| `page` | `1` | 1-based page number |
| `pageSize` | `pageSize` setting | Rows per page (maximum 500) |
| `status` | *(none)* | `active` or `inactive` |

Returns `identityType`, `attributeName`, `totalCount`, `pageNumber`, `pageSize`,
`totalPages`, `displayColumns` and `identities[]`. Each identity has `id`, `name`,
`displayName`, `firstName`, `lastName`, `email`, `department`, `manager`,
`identityType`, `inactive`, `status` and an `attributes` map.

### GET /types/{type}/export

Streams `text/csv` (UTF-8 with BOM). Query parameters: `status`
(`active` / `inactive`) and `columns` (comma separated; values outside the
`displayColumns` allow-list are ignored, and the full allow-list is used when
omitted). The file is named `identities-<type>.csv`.

### GET /config

```json
{
  "identityTypeAttribute": "type",
  "pageSize": 50,
  "cacheTtlSeconds": 300,
  "includeInactiveByDefault": true,
  "maxExportRows": 50000,
  "displayColumns": ["name", "displayName", "email", "status", "department", "manager"],
  "availableAttributes": ["name", "displayName", "email", "..."]
}
```

### GET /health  &  POST /refresh

`/health` returns `{ "status": "healthy", "plugin": "IdentityTypeDashboard", ... }`.
`POST /refresh` returns `{ "status": "ok", "timestamp": ... }` after clearing the
cache.

---

## Building from source

Prerequisites: Apache Ant 1.10+, a JDK, and an exploded IdentityIQ 9.0 webapp on
disk (compile-time classpath).

```bash
# one-time: point the build at your IdentityIQ install
#   iiq.home=/path/to/identityiq
# (put it in user.build.properties, or pass it on the command line)

ant clean package -Diiq.home=/path/to/identityiq
```

Output: `build/IdentityTypeDashboard/dist/IdentityTypeDashboard.<version>.zip`.

* The version comes from `build.properties` (`version=`). Keep it equal to the
  `version` attribute in `manifest.xml` when you release.
* While iterating, append `-dev` (for example `1.0.5-dev`) so IdentityIQ accepts
  re-installing the same version.
* Java sources compile to Java 8 bytecode (`javac.source` / `javac.target`),
  which runs fine on the Java 17/21 that IdentityIQ 9.0 uses.
* `build/` and `dist/` are git-ignored.

The 1.0.4 sources were compiled and packaged with this Ant build against an
IdentityIQ 9.0 install (`BUILD SUCCESSFUL`).

---

## Project layout

```
identity-type-dashboard-plugin/
├── manifest.xml                 Plugin manifest (settings, snippet, REST resource, full page)
├── build.xml / build.properties Ant build
├── import/install/
│   └── IdentityTypeRights.xml   SPRight + Capability
├── src/com/sailpoint/plugin/identitytype/
│   ├── rest/IdentityTypeResource.java   REST endpoints (BasePluginResource)
│   ├── cache/DashboardCache.java        in-memory cache with TTL
│   ├── dto/                             summary / stats / identity DTOs
│   └── util/
│       ├── AttributeUtil.java           lists attributes available on Identity
│       └── CsvExporter.java             streaming CSV writer
├── test/.../IdentityTypeResourceTest.java   JUnit stub
├── ui/
│   ├── page.xhtml                       full-page entry (JSF facelet)
│   ├── css/
│   │   ├── dashboard.css                dashboard styles (light + dark)
│   │   ├── stats-table-visualization.css  active / inactive bar
│   │   └── IdentityTypeDashboardPlugin.css  snippet stylesheet
│   └── js/
│       ├── api-client.js                REST client
│       ├── charts.js                    Chart.js helpers (click-through, PNG)
│       ├── dashboard.js                 dashboard controller
│       ├── snippets/headerInject.js     navbar icon
│       └── vendor/chart.umd.min.js      Chart.js (bundled)
└── docs/screenshots/                    images used in this README
```

`ui/css/styles.css` and `ui/css/fa-solid-900.*` (Font Awesome 6) are present in the
repository but are not referenced by the plugin; IdentityIQ's own Font Awesome
icons are used instead.

---

## Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Dashboard loads, but charts and numbers never appear; REST calls return 404 (and redirect to the exception page) | On 9.0 one plugin with `javax.ws.rs` classes breaks the shared plugin REST servlet, so *every* plugin's REST returns 404. Check `tomcat*-stderr.log` for `Servlet.init() for servlet [JAX-RS Plugin REST Servlet] threw exception ... NoClassDefFoundError: javax/ws/rs/...`. Disable or replace the plugin that still uses `javax`, then restart. |
| HTTP 403 on REST calls / page not visible | The user does not hold the SPRight `ViewIdentityAttributeDashboard`. |
| Navbar icon missing | The user lacks the right, or the browser has cached old JS. Hard-refresh (Ctrl+F5). |
| "No data" / empty charts | The configured attribute is not populated. Check `GET /types`, and the `identityTypeAttribute` setting. |
| Totals look larger than the charts | Identities without a value for the attribute are counted in the totals but not in the per-type charts (see the "No value" card). |
| Drill-down shows fewer columns than expected | `displayColumns` is empty, so only the default six columns are used. Set `displayColumns` in the plugin settings. |
| Old styling after an upgrade | Browser cache. Ctrl+F5. |
| Slow first load, fast afterwards | The first call fills the cache (default TTL 5 minutes). |
| Build fails: `package sailpoint.* does not exist` or `jakarta.ws.rs does not exist` | `iiq.home` does not point at an exploded IdentityIQ 9.0 webapp. |

---

## Removing the plugin

1. **gear icon > Plugins**, click the **X** on the Identity Attribute Dashboard card.
2. The SPRight and Capability from `import/install/IdentityTypeRights.xml` stay in
   the database. To remove them, use the IdentityIQ console:
   ```
   iiq console
   > delete SPRight ViewIdentityAttributeDashboard
   > delete Capability IdentityAttributeDashboardUser
   ```

---

## References

* IdentityIQ Plugin Developer Guide - https://developer.sailpoint.com/docs/iiq/plugin-developer-guide/
* Plugin build file / versioning - https://developer.sailpoint.com/docs/iiq/plugin-developer-guide/build-file/
* Plugin manifest - https://developer.sailpoint.com/docs/iiq/plugin-developer-guide/manifest/
* IdentityIQ REST API - https://developer.sailpoint.com/docs/api/iiq/
* Chart.js - https://www.chartjs.org/docs/latest/
* Apache Ant - https://ant.apache.org/manual/

## Feedback

Bugs, enhancement requests and questions:

* LinkedIn - https://www.linkedin.com/in/rakeshvadnala/
* Email - rakeshvadnala@gmail.com

## License

Provided as a reference implementation. Adapt to your organisation's licensing
requirements before redistributing. See `LICENSE`.
