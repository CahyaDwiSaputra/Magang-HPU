# Changelog

All notable changes to the HPU Dashcam & Telemetry Monitoring System are documented here.

---

## [Unreleased]

## [2026-11-29]

### Changed
- Updated `README.md` to reflect all current features including Geofence Spatial Dispatch and Fleet Cycle Dashboard

## [2026-11-27]

### Fixed
- Synchronized full 137 fleet units from CMSV6 between Dashcam and Fleet Cycle with identical site counts and device details

### Chore
- Removed 16 obsolete one-off refactor scripts from root directory
- Organized CMSV6 vendor files into `tools/cmsv6_reference`
- Consolidated backup folders for cleaner project structure
- Archived 28 legacy CMSV6 testing scripts into `tools/legacy_tests` with documentation

## [2026-11-26]

### Refactored
- Eliminated AI-generated artifacts on fleet cycle dashboard (clean road stationing milestones, realistic mining operator credentials and ID badge, removed consumer star rating)

### Changed
- Moved geofence overspeed violation cards to Dashcam safety alarm under overspeed tab per supervisor instructions

## [2026-11-20]

### Added
- Dedicated Geofence & Spatial Dispatch page at `/dashboard/geofence` with full-width satellite map
- Zone categorization system: Pit Loading (8), Disposal (11), Fasilitas (8), Infrastruktur (21)
- Individual zone show/hide visibility toggle per zone (👁️ button)
- Mass show/hide all zones control in slide-over drawer
- Zone edit modal: name, site, type, radius, color, material
- Draw-on-map mode for creating new polygon zones directly on satellite imagery
- Site filter: HPA (Berau) and BDA (Barito)
- Layer toggles: Rute Hauling, Poligon, Label Nama
- Tile switcher: Google Earth satellite vs Peta Jalan
- Slide-over Drawer for zone management (replaces static sidebar)

### Changed
- Replaced GPS Satellite count metric with Cycle Time average below map
- Removed telemetry strip and map container from Dashcam page (moved to Geofence page)
- Renamed "Hazard" zone category to "Infrastruktur" (more accurate — WMP ponds, checkpoints, towers, emergency posts)
- Removed all "GIS" terminology from UI labels (replaced with plain operational language)
- Changed page background from dark to clean white matching Dashcam theme

### Fixed
- Restored real coordinates for PORT HPA (Lat: 2.1008394, Long: 117.244699, Radius: 300m) after accidental manual redraw

### Deployment
- Deployed full release to on-premise server 10.10.0.54 (Ubuntu 24.04 LTS, Docker)
- Transfer method: local Vite build → tarball via SFTP → extract to Docker volume mount
- Synced 1,450 geofence perimeter points via GeofenceSeeder to production database
- Cleared Laravel route/view/config cache (`php artisan optimize:clear`)

## [2026-11-20] - Geofence Page (Earlier Session)

### Added
- Navbar route `dashboard/geofence` registered in `routes/dashboard.php`
- Controller method `DashboardController@geofence` returning Inertia view
- API endpoints: `GET /api/dashcam/geofences`, `POST`, `PUT /{id}`, `DELETE /{id}`
- GeoJSON endpoint: `GET /api/dashcam/geofences-geojson`
