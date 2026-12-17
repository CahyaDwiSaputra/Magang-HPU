import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Head } from '@inertiajs/react';
import Layout from '@/components/layout-navbar';
import { Map, Marker, Overlay, GeoJson, Draggable } from 'pigeon-maps';
import { useMasterSites } from '@/lib/master-sites';
import {
    MapPin,
    Map as MapIcon,
    Navigation,
    Layers,
    Plus,
    Trash2,
    Edit3,
    Search,
    SlidersHorizontal,
    Maximize2,
    Minimize2,
    ZoomIn,
    ZoomOut,
    Crosshair,
    RotateCcw,
    Undo2,
    CheckCircle2,
    AlertTriangle,
    X,
    LandPlot,
    Eye,
    EyeOff,
    Compass,
    Route,
    Truck,
    Info,
    Check,
    ChevronRight,
    Activity,
    Filter,
    Boxes,
    Building2,
    Flame,
    Radio,
} from 'lucide-react';

// ── TIPE DATA GEOFENCE ──
export type GeofenceItem = {
    id: number;
    name: string;
    site: string;
    type: 'loading' | 'dumping' | 'parking' | 'road' | 'custom';
    latitude: number;
    longitude: number;
    radius: number;
    color: string;
    address?: string;
    material?: string;
    geometry_type?: 'circle' | 'polygon' | 'line';
    coordinates_json?: string;
    created_at?: string;
    updated_at?: string;
};

// ── HELPER SPASIAL & GEODESI WGS84 ──
const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371e3; // Radius bumi (meter)
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
        Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};

const calculatePerimeter = (points: [number, number][]): number => {
    if (points.length < 2) return 0;
    let total = 0;
    for (let i = 0; i < points.length; i++) {
        const nextIdx = (i + 1) % points.length;
        total += calculateDistance(points[i][0], points[i][1], points[nextIdx][0], points[nextIdx][1]);
    }
    return Math.round(total);
};

const calculatePolygonArea = (points: [number, number][]): { m2: number; ha: number } => {
    if (points.length < 3) return { m2: 0, ha: 0 };
    const R = 6378137.0; // WGS84 Major Radius
    let area = 0;
    const len = points.length;
    for (let i = 0; i < len; i++) {
        const j = (i + 1) % len;
        const p1 = points[i];
        const p2 = points[j];
        const x1 = ((p1[1] * Math.PI) / 180.0) * R * Math.cos((p1[0] * Math.PI) / 180.0);
        const y1 = ((p1[0] * Math.PI) / 180.0) * R;
        const x2 = ((p2[1] * Math.PI) / 180.0) * R * Math.cos((p2[0] * Math.PI) / 180.0);
        const y2 = ((p2[0] * Math.PI) / 180.0) * R;
        area += x1 * y2 - x2 * y1;
    }
    const m2 = Math.round(Math.abs(area) / 2.0);
    const ha = Number((m2 / 10000.0).toFixed(2));
    return { m2, ha };
};

// Palet warna standar K3 & Operasional Tambang HPU
const MINING_COLOR_PALETTE = [
    { name: 'Loading Coal (Hitam Pekat)', hex: '#0F172A' },
    { name: 'Loading OB (Abu Tambang)', hex: '#475569' },
    { name: 'Dumping Port (Ungu)', hex: '#7C3AED' },
    { name: 'Disposal Timbunan (Biru)', hex: '#2563EB' },
    { name: 'Workshop & Parkir (Hijau K3)', hex: '#16A34A' },
    { name: 'Jalan Hauling (Oranye)', hex: '#EA580C' },
    { name: 'Infrastruktur & Khusus (Ungu)', hex: '#8B5CF6' },
    { name: 'Kolam WMP (Cyan)', hex: '#0891B2' },
];

export default function GeofencePage() {
    // ── STATE MASTER GEOFENCE & SPASIAL ──
    const [geofences, setGeofences] = useState<GeofenceItem[]>([]);
    // Poin 2 Revisi 1.1: State Master Pit Location untuk Penamaan Geofence
    interface PitLocationItem {
        id: number;
        location_name: string;
        site: string;
        parent_id?: number | null;
    }
    const [pitLocations, setPitLocations] = useState<PitLocationItem[]>([]);
    const [isLoadingGeofences, setIsLoadingGeofences] = useState<boolean>(true);
    const [haulingRoutes, setHaulingRoutes] = useState<any>(null);
    const [operationalPolygons, setOperationalPolygons] = useState<any>(null);

    // ── STATE TELEMETRI STRIP (DI BAWAH MAPS - POIN 2) ──
    const [fleetTelemetry, setFleetTelemetry] = useState({
        speed: 0,
        distance: 0.0,
        satellites: 18,
        cycleTimeMinutes: 24.5,
        status: 'ONLINE',
        totalRitasi: 0,
    });

    // ── STATE VIEWPORT PETA ──
    const [mapLayer, setMapLayer] = useState<'satellite' | 'street'>('satellite');
    const [mapZoom, setMapZoom] = useState<number>(13.5);
    const [mapCenter, setMapCenter] = useState<[number, number]>([2.045000, 117.200000]); // Default: HPA Berau
    const [isMapExpanded, setIsMapExpanded] = useState<boolean>(false);

    // ── STATE FILTER & SELEKSI ──
    const [selectedSiteFilter, setSelectedSiteFilter] = useState<string>('ALL');
    const siteOptions = useMasterSites();
    const [zoneFilterTab, setZoneFilterTab] = useState<'all' | 'loading' | 'dumping' | 'infrastructure' | 'road'>('all');
    const [zoneSearchQuery, setZoneSearchQuery] = useState<string>('');
    const [coordSearchInput, setCoordSearchInput] = useState<string>('');
    const [searchedCoordPin, setSearchedCoordPin] = useState<[number, number] | null>(null);
    const [focusedGeofenceId, setFocusedGeofenceId] = useState<number | null>(null);
    const [showZonesDrawer, setShowZonesDrawer] = useState<boolean>(false);

    // ── STATE VISIBILITAS LAYER (POIN 5) ──
    const [showHaulingRoutes, setShowHaulingRoutes] = useState<boolean>(true);
    const [showPolygons, setShowPolygons] = useState<boolean>(true);

    // ── STATE RIWAYAT OVERSPEED PADA GEOFENCE (POIN 12) ──
    interface OverspeedLogItem {
        id: string;
        unit_code: string;
        driver_name: string;
        site: string;
        geofence_id: number;
        geofence_name: string;
        geofence_type: string;
        speed: number;
        speed_limit: number;
        excess_speed: number;
        duration_seconds: number;
        duration_formatted: string;
        time: string;
        time_formatted: string;
        status: string;
        latitude: number;
        longitude: number;
    }
    const [overspeedLogs, setOverspeedLogs] = useState<OverspeedLogItem[]>([]);
    const [showOverspeedModal, setShowOverspeedModal] = useState<boolean>(false);
    const [overspeedSearchQuery, setOverspeedSearchQuery] = useState<string>('');
    const [showLabels, setShowLabels] = useState<boolean>(true);
    const [showStaMarkers, setShowStaMarkers] = useState<boolean>(false);
    const [hiddenZoneIds, setHiddenZoneIds] = useState<Set<number>>(new Set());

    // ── STATE MODE TARIK ZONA ──
    const [isDrawingMode, setIsDrawingMode] = useState<boolean>(false);
    const [drawShape, setDrawShape] = useState<'polygon' | 'line' | 'circle'>('polygon');
    const [drawnPoints, setDrawnPoints] = useState<[number, number][]>([]);

    // ── STATE MODAL KONFIGURASI / EDIT GEOFENCE (POIN 3) ──
    const [showGeofenceModal, setShowGeofenceModal] = useState<boolean>(false);
    const [editingGeofenceId, setEditingGeofenceId] = useState<number | null>(null);
    const [isSavingGeofence, setIsSavingGeofence] = useState<boolean>(false);
    const [geofenceNotice, setGeofenceNotice] = useState<string | null>(null);

    const [formGeofence, setFormGeofence] = useState<{
        name: string;
        site: string;
        type: 'loading' | 'dumping' | 'parking' | 'road' | 'custom';
        latitude: number;
        longitude: number;
        radius: number;
        color: string;
        address: string;
        material: string;
        geometry_type: 'circle' | 'polygon' | 'line';
        coordinates_json: string;
    }>({
        name: '',
        site: 'HPA',
        type: 'loading',
        latitude: 2.045000,
        longitude: 117.200000,
        radius: 250,
        color: '#16A34A',
        address: 'Area Konsesi Tambang PT HPU Site HPA',
        material: 'OB',
        geometry_type: 'circle',
        coordinates_json: '',
    });

    // ── FETCH DATA SPASIAL ──
    const fetchGeofences = async () => {
        try {
            setIsLoadingGeofences(true);
            const res = await fetch('/api/dashcam/geofences');
            const data = await res.json();
            if (data.status === 'ok' && Array.isArray(data.data)) {
                setGeofences(data.data);
            }
        } catch (e) {
            console.error('Error fetching geofences:', e);
        } finally {
            setIsLoadingGeofences(false);
        }
    };

    const fetchHaulingRoutes = async () => {
        try {
            const res = await fetch('/api/dashcam/hauling-routes');
            const data = await res.json();
            if (data.status === 'ok' && data.data) {
                setHaulingRoutes(data.data);
            }
        } catch (e) {
            console.error('Error fetching hauling routes:', e);
        }
    };

    const fetchOperationalPolygons = async () => {
        try {
            const res = await fetch('/api/dashcam/geofences-geojson');
            const data = await res.json();
            if (data.status === 'ok' && data.data) {
                setOperationalPolygons(data.data);
            }
        } catch (e) {
            console.error('Error fetching operational polygons:', e);
        }
    };

    // Fetch Riwayat Pelanggaran Overspeed pada Geofence (Poin 12)
    const fetchOverspeedLogs = async () => {
        try {
            const res = await fetch(`/api/dashcam/geofences/overspeed-history?site=${selectedSiteFilter}`);
            const data = await res.json();
            if (data.status === 'ok' && Array.isArray(data.data)) {
                setOverspeedLogs(data.data);
            }
        } catch (e) {
            console.error('Error fetching overspeed history:', e);
        }
    };

    // Poin 2 Revisi 1.1: Fetch Master Pit Locations dari API Backend
    const fetchPitLocations = async () => {
        try {
            const res = await fetch('/api/dashcam/geofences/pit-locations?site=ALL');
            const data = await res.json();
            if (data.status === 'ok' && Array.isArray(data.data)) {
                setPitLocations(data.data);
            }
        } catch (e) {
            console.error('Error fetching pit locations:', e);
        }
    };

    const fetchFleetTelemetry = async () => {
        try {
            const [ritasiRes, statusRes] = await Promise.allSettled([
                fetch('/api/dashcam/ritasi-today'),
                fetch('/api/cmsv6/status'),
            ]);

            let totalRitasi = 0;
            let distance = 0.0;
            let cycleTimeMinutes = 24.5;
            let speed = 0;
            let status = 'ONLINE';

            if (ritasiRes.status === 'fulfilled' && ritasiRes.value.ok) {
                const rData = await ritasiRes.value.json();
                if (rData.status === 'ok') {
                    totalRitasi = rData.count ?? 0;
                    distance = Number(rData.total_distance_km ?? 0);
                    if (rData.avg_cycle_time_minutes > 0) {
                        cycleTimeMinutes = Number(rData.avg_cycle_time_minutes);
                    }
                }
            }

            if (statusRes.status === 'fulfilled' && statusRes.value.ok) {
                const sData = await statusRes.value.json();
                if (sData.status === 'ok' && sData.data) {
                    speed = Math.round(Number(sData.data.speed || 0));
                    status = sData.data.online ? 'ONLINE' : 'OFFLINE';
                }
            }

            setFleetTelemetry(prev => ({
                ...prev,
                speed,
                distance,
                totalRitasi,
                cycleTimeMinutes,
                status,
            }));
        } catch (e) {
            console.error('Error fetching fleet telemetry:', e);
        }
    };

    useEffect(() => {
        fetchGeofences();
        fetchHaulingRoutes();
        fetchOperationalPolygons();
        fetchFleetTelemetry();
        fetchOverspeedLogs();
        fetchPitLocations();
    }, [selectedSiteFilter]);

    // ── TILE PROVIDER PETA ──
    const mapTileProvider = (x: number, y: number, z: number) => {
        if (mapLayer === 'satellite') {
            return `https://mt1.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}`;
        }
        return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    };

    // ── DATA FILTERING & PENGELOMPOKAN ZONA (POIN 4) ──
    const activeSpeedLimit = useMemo(() => {
        if (selectedSiteFilter === 'BDA') return 50;
        if (selectedSiteFilter === 'HPA') return 60;
        return 40;
    }, [selectedSiteFilter]);

    const activeZoneLabel = useMemo(() => {
        if (focusedGeofenceId) {
            const found = geofences.find(g => g.id === focusedGeofenceId);
            if (found) return found.name;
        }
        return 'Luar Area';
    }, [focusedGeofenceId, geofences]);

    const focusedGeofence = useMemo(() => {
        if (!focusedGeofenceId) return null;
        return geofences.find(g => g.id === focusedGeofenceId) || null;
    }, [focusedGeofenceId, geofences]);

    // Breakdown grup zona (Poin 4)
    const loadingGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type !== 'loading') return false;
            if (selectedSiteFilter !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSiteFilter) return false;
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const dumpingGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type !== 'dumping') return false;
            if (selectedSiteFilter !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSiteFilter) return false;
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const facilityGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type !== 'parking') return false;
            if (selectedSiteFilter !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSiteFilter) return false;
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const roadGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type !== 'road') return false;
            if (selectedSiteFilter !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSiteFilter) return false;
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const infrastructureGeofences = useMemo(() => {
        return geofences.filter(gf => {
            const isInfraOrFacility =
                gf.type === 'parking' ||
                gf.type === 'custom' ||
                gf.name.toLowerCase().includes('handak') ||
                gf.name.toLowerCase().includes('curam') ||
                gf.name.toLowerCase().includes('wmp');
            if (!isInfraOrFacility) return false;
            if (selectedSiteFilter !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSiteFilter) return false;
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const operationalGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type === 'road') return false;
            if (selectedSiteFilter !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSiteFilter) return false;
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const drawerZones = useMemo(() => {
        let list = geofences;
        if (selectedSiteFilter !== 'ALL') {
            list = list.filter(g => (g.site || 'HPA').toUpperCase() === selectedSiteFilter);
        }

        if (zoneFilterTab === 'loading') {
            list = list.filter(g => g.type === 'loading');
        } else if (zoneFilterTab === 'dumping') {
            list = list.filter(g => g.type === 'dumping');
        } else if (zoneFilterTab === 'infrastructure') {
            list = list.filter(
                g =>
                    g.type === 'parking' ||
                    g.type === 'custom' ||
                    g.name.toLowerCase().includes('handak') ||
                    g.name.toLowerCase().includes('curam') ||
                    g.name.toLowerCase().includes('wmp')
            );
        } else if (zoneFilterTab === 'road') {
            list = list.filter(g => g.type === 'road');
        } else {
            // Tab 'all': tampilkan semua fasilitas operasional
            list = list.filter(g => g.type !== 'road');
        }

        if (zoneSearchQuery.trim()) {
            const q = zoneSearchQuery.toLowerCase();
            list = list.filter(
                g =>
                    g.name.toLowerCase().includes(q) ||
                    (g.site && g.site.toLowerCase().includes(q)) ||
                    (g.type && g.type.toLowerCase().includes(q)) ||
                    (g.material && g.material.toLowerCase().includes(q)) ||
                    (g.address && g.address.toLowerCase().includes(q))
            );
        }
        return list;
    }, [geofences, selectedSiteFilter, zoneFilterTab, zoneSearchQuery]);

    // ── FITUR VISIBILITAS PER-ZONA & MASSAL (POIN 5) ──
    const toggleZoneVisibility = (id: number, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setHiddenZoneIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const handleHideAllDrawerZones = () => {
        const ids = drawerZones.map(z => z.id);
        setHiddenZoneIds(prev => {
            const next = new Set(prev);
            ids.forEach(id => next.add(id));
            return next;
        });
    };

    const handleShowAllDrawerZones = () => {
        const ids = drawerZones.map(z => z.id);
        setHiddenZoneIds(prev => {
            const next = new Set(prev);
            ids.forEach(id => next.delete(id));
            return next;
        });
    };

    // ── PERHITUNGAN GEODESI SAAT MENGGAMBAR DI PETA ──
    const drawnStats = useMemo(() => {
        if (!isDrawingMode || drawnPoints.length === 0) return null;
        if (drawShape === 'polygon') {
            const area = calculatePolygonArea(drawnPoints);
            const perimeter = calculatePerimeter(drawnPoints);
            return {
                areaHa: area.ha,
                areaM2: area.m2,
                perimeterM: perimeter,
                lengthM: null,
                radiusM: null,
            };
        } else if (drawShape === 'line') {
            let len = 0;
            for (let i = 0; i < drawnPoints.length - 1; i++) {
                len += calculateDistance(
                    drawnPoints[i][0],
                    drawnPoints[i][1],
                    drawnPoints[i + 1][0],
                    drawnPoints[i + 1][1]
                );
            }
            return {
                areaHa: null,
                areaM2: null,
                perimeterM: null,
                lengthM: Math.round(len),
                radiusM: null,
            };
        } else if (drawShape === 'circle') {
            if (drawnPoints.length >= 2) {
                const r = Math.round(
                    calculateDistance(
                        drawnPoints[0][0],
                        drawnPoints[0][1],
                        drawnPoints[1][0],
                        drawnPoints[1][1]
                    )
                );
                const areaM2 = Math.round(Math.PI * r * r);
                const areaHa = Number((areaM2 / 10000).toFixed(2));
                return {
                    areaHa,
                    areaM2,
                    perimeterM: Math.round(2 * Math.PI * r),
                    lengthM: null,
                    radiusM: r,
                };
            }
        }
        return null;
    }, [isDrawingMode, drawnPoints, drawShape]);

    const activeDrawingGeoJson = useMemo(() => {
        if (!isDrawingMode || drawnPoints.length === 0) return null;
        if (drawShape === 'line') {
            if (drawnPoints.length < 2) return null;
            return {
                type: 'FeatureCollection',
                features: [
                    {
                        type: 'Feature',
                        properties: { color: '#F59E0B' },
                        geometry: {
                            type: 'LineString',
                            coordinates: drawnPoints.map(p => [p[1], p[0]]),
                        },
                    },
                ],
            };
        } else if (drawShape === 'polygon') {
            if (drawnPoints.length < 3) return null;
            const ring = drawnPoints.map(p => [p[1], p[0]]);
            ring.push([drawnPoints[0][1], drawnPoints[0][0]]);
            return {
                type: 'FeatureCollection',
                features: [
                    {
                        type: 'Feature',
                        properties: { color: '#3B82F6' },
                        geometry: {
                            type: 'Polygon',
                            coordinates: [ring],
                        },
                    },
                ],
            };
        } else if (drawShape === 'circle') {
            if (drawnPoints.length < 2) return null;
            const center = drawnPoints[0];
            const r = calculateDistance(center[0], center[1], drawnPoints[1][0], drawnPoints[1][1]);
            const ring: [number, number][] = [];
            const R_EARTH = 6378137.0;
            for (let i = 0; i <= 36; i++) {
                const angle = (2 * Math.PI * i) / 36;
                const dLat = (r * Math.cos(angle)) / R_EARTH;
                const dLng = (r * Math.sin(angle)) / (R_EARTH * Math.cos((Math.PI * center[0]) / 180.0));
                ring.push([center[1] + (dLng * 180.0) / Math.PI, center[0] + (dLat * 180.0) / Math.PI]);
            }
            return {
                type: 'FeatureCollection',
                features: [
                    {
                        type: 'Feature',
                        properties: { color: '#10B981' },
                        geometry: {
                            type: 'Polygon',
                            coordinates: [ring],
                        },
                    },
                ],
            };
        }
        return null;
    }, [isDrawingMode, drawnPoints, drawShape]);

    // ── HANDLER KLIK PETA UNTUK DIGITASI ──
    const handleMapClick = ({ latLng }: { latLng: [number, number] }) => {
        if (!isDrawingMode) return;
        const newPt: [number, number] = [Number(latLng[0].toFixed(7)), Number(latLng[1].toFixed(7))];

        if (drawShape === 'circle') {
            if (drawnPoints.length === 0) {
                setDrawnPoints([newPt]);
                setGeofenceNotice(`Titik pusat: [${newPt[0]}, ${newPt[1]}]. Klik titik batas luar.`);
            } else {
                const rM = Math.round(calculateDistance(drawnPoints[0][0], drawnPoints[0][1], newPt[0], newPt[1]));
                setDrawnPoints([drawnPoints[0], newPt]);
                setGeofenceNotice(`Lingkaran terbentuk dengan radius ${rM}m. Klik 'Selesai & Simpan'.`);
            }
            return;
        }

        setDrawnPoints(prev => [...prev, newPt]);
        setGeofenceNotice(`Titik ke-${drawnPoints.length + 1} ditambahkan: [${newPt[0]}, ${newPt[1]}].`);
    };

    const handleResetDrawing = () => {
        setDrawnPoints([]);
        setGeofenceNotice('Semua titik gambar telah dihapus. Silakan klik pada peta satelit untuk menggambar ulang.');
    };

    const handleUndoPoint = () => {
        setDrawnPoints(prev => {
            const next = prev.slice(0, -1);
            if (next.length === 0) {
                setGeofenceNotice('Titik gambar di-reset.');
            } else {
                setGeofenceNotice(`Titik terakhir dihapus. Tersisa ${next.length} titik.`);
            }
            return next;
        });
    };

    const handleCancelDrawing = () => {
        setIsDrawingMode(false);
        setDrawnPoints([]);
        setGeofenceNotice('Mode Tarik Zona dibatalkan.');
        setTimeout(() => setGeofenceNotice(null), 3000);
    };

    const handleFinishDrawing = () => {
        if (drawnPoints.length === 0) {
            alert('Silakan tentukan minimal 1 titik di peta!');
            return;
        }

        let centerLat = drawnPoints[0][0];
        let centerLng = drawnPoints[0][1];
        if (drawnPoints.length > 1) {
            centerLat = Number(
                (drawnPoints.reduce((acc, p) => acc + p[0], 0) / drawnPoints.length).toFixed(7)
            );
            centerLng = Number(
                (drawnPoints.reduce((acc, p) => acc + p[1], 0) / drawnPoints.length).toFixed(7)
            );
        }

        const calculatedRadius =
            drawShape === 'circle' && drawnPoints.length >= 2
                ? Math.round(
                      calculateDistance(
                          drawnPoints[0][0],
                          drawnPoints[0][1],
                          drawnPoints[1][0],
                          drawnPoints[1][1]
                      )
                  )
                : drawShape === 'line'
                ? 50
                : 250;

        if (editingGeofenceId !== null) {
            setFormGeofence(prev => ({
                ...prev,
                latitude: centerLat,
                longitude: centerLng,
                radius: calculatedRadius,
                geometry_type: drawShape,
                coordinates_json: JSON.stringify(drawnPoints),
            }));
            setShowGeofenceModal(true);
            return;
        }

        const detectedSite =
            selectedSiteFilter !== 'ALL' ? selectedSiteFilter : centerLng < 116.0 ? 'BDA' : 'HPA';

        let defaultType: 'loading' | 'dumping' | 'parking' | 'road' | 'custom' = 'loading';
        let defaultName = `Area Tambang Baru (${detectedSite})`;
        if (drawShape === 'line') {
            defaultType = 'road';
            defaultName = `Jalur Hauling Baru (${detectedSite})`;
        } else if (drawShape === 'circle') {
            defaultType = 'loading';
            defaultName = `Pit Loading Buffer (${detectedSite})`;
        }

        setEditingGeofenceId(null);
        setFormGeofence({
            name: defaultName,
            site: detectedSite,
            type: defaultType,
            latitude: centerLat,
            longitude: centerLng,
            radius: calculatedRadius,
            color: drawShape === 'line' ? '#EA580C' : drawShape === 'circle' ? '#16A34A' : '#2563EB',
            address: `Area Konsesi Tambang PT HPU Site ${detectedSite}`,
            material: detectedSite === 'BDA' ? 'COAL' : (defaultType === 'road' ? 'OB' : 'COAL'),
            geometry_type: drawShape,
            coordinates_json: JSON.stringify(drawnPoints),
        });

        setShowGeofenceModal(true);
    };

    // ── MODAL CREATE / UPDATE GEOFENCE (POIN 3) ──
    const handleOpenCreateModal = () => {
        setEditingGeofenceId(null);
        const centerLat = mapCenter[0];
        const centerLng = mapCenter[1];
        const detectedSite = selectedSiteFilter !== 'ALL' ? selectedSiteFilter : centerLng < 116.0 ? 'BDA' : 'HPA';

        setFormGeofence({
            name: '',
            site: detectedSite,
            type: 'loading',
            latitude: Number(centerLat.toFixed(7)),
            longitude: Number(centerLng.toFixed(7)),
            radius: 250,
            color: '#16A34A',
            address: `Area Konsesi Tambang PT HPU Site ${detectedSite}`,
            material: detectedSite === 'BDA' ? 'COAL' : 'COAL',
            geometry_type: 'circle',
            coordinates_json: '',
        });
        setShowGeofenceModal(true);
    };

    const handleOpenEditModal = (gf: GeofenceItem, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        setEditingGeofenceId(gf.id);
        setFormGeofence({
            name: gf.name,
            site: gf.site || 'HPA',
            type: gf.type,
            latitude: Number(gf.latitude),
            longitude: Number(gf.longitude),
            radius: Number(gf.radius) || 150,
            color: gf.color || '#2563EB',
            address: gf.address || `Area Konsesi Tambang PT HPU Site ${gf.site || 'HPA'}`,
            material: gf.material || 'OB',
            geometry_type: (gf.geometry_type as any) || 'circle',
            coordinates_json: gf.coordinates_json || '',
        });
        setShowGeofenceModal(true);
    };

    const handleStartEditVerticesOnMap = (gf: GeofenceItem, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const lat = Number(gf.latitude);
        const lng = Number(gf.longitude);
        const shape = (gf.geometry_type as 'circle' | 'polygon' | 'line') || 'circle';

        setEditingGeofenceId(gf.id);
        setFormGeofence({
            name: gf.name,
            site: gf.site || 'HPA',
            type: gf.type,
            latitude: lat,
            longitude: lng,
            radius: Number(gf.radius) || 150,
            color: gf.color || '#2563EB',
            address: gf.address || `Area Konsesi Tambang PT HPU Site ${gf.site || 'HPA'}`,
            material: gf.material || 'OB',
            geometry_type: shape,
            coordinates_json: gf.coordinates_json || '',
        });

        let pts: [number, number][] = [];
        if (gf.coordinates_json) {
            try {
                const parsed = JSON.parse(gf.coordinates_json);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    pts = parsed.map((p: any) => [Number(p[0]), Number(p[1])]);
                }
            } catch {}
        }
        if (pts.length === 0) {
            const rad = Number(gf.radius) || 150;
            const dLng = (rad / (6378137.0 * Math.cos((Math.PI * lat) / 180.0))) * (180.0 / Math.PI);
            pts = [[lat, lng], [lat, Number((lng + dLng).toFixed(7))]];
        }

        setDrawShape(shape);
        setDrawnPoints(pts);
        setIsDrawingMode(true);
        setShowGeofenceModal(false);
        setShowZonesDrawer(false);
        setMapCenter([lat, lng]);
        setMapZoom(16);
        setGeofenceNotice(`✏️ Geser titik koordinat "${gf.name}" langsung di peta, lalu klik Simpan.`);
    };

    const handleDragVertex = (index: number, anchor: [number, number]) => {
        const updated: [number, number] = [Number(anchor[0].toFixed(7)), Number(anchor[1].toFixed(7))];
        setDrawnPoints(prev => prev.map((pt, idx) => (idx === index ? updated : pt)));
    };

    const handleSearchCoordinate = (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const raw = coordSearchInput.trim();
        if (!raw) return;

        // Cek apakah input berupa pasangan koordinat lat, lng (dipisah koma atau spasi)
        const match = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)\s*$/);
        if (match) {
            const lat = parseFloat(match[1]);
            const lng = parseFloat(match[2]);
            if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
                setGeofenceNotice('⚠️ Format koordinat tidak valid. Contoh: -1.130544, 115.161056');
                return;
            }
            const target: [number, number] = [Number(lat.toFixed(7)), Number(lng.toFixed(7))];
            setSearchedCoordPin(target);
            setMapCenter(target);
            setMapZoom(16);
            setGeofenceNotice(`📍 Peta diarahkan ke koordinat [${target[0]}, ${target[1]}].${isDrawingMode ? ' Klik "+ Titik" untuk menambahkannya ke geofence.' : ''}`);
            return;
        }

        // Fallback: cari nama zona geofence jika bukan angka koordinat
        const q = raw.toLowerCase();
        const found = geofences.find(g => g.name.toLowerCase().includes(q));
        if (found) {
            handleFocusGeofence(found);
        } else {
            setGeofenceNotice(`⚠️ Zona/koordinat "${raw}" tidak ditemukan. Masukkan format: lat, lng`);
        }
    };

    const handleAddSearchedPointToDrawing = () => {
        if (!searchedCoordPin) return;
        if (!isDrawingMode) {
            setIsDrawingMode(true);
            setDrawShape('polygon');
            setDrawnPoints([searchedCoordPin]);
            setGeofenceNotice(`📍 Mode digitasi dimulai dari titik [${searchedCoordPin[0]}, ${searchedCoordPin[1]}].`);
        } else {
            setDrawnPoints(prev => [...prev, searchedCoordPin]);
            setGeofenceNotice(`📍 Titik [${searchedCoordPin[0]}, ${searchedCoordPin[1]}] ditambahkan ke digitasi.`);
        }
    };

    const handleSaveGeofence = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formGeofence.name.trim()) {
            alert('Mohon isi nama geofence!');
            return;
        }

        const isEditing = editingGeofenceId !== null;
        const endpoint = isEditing ? `/api/dashcam/geofences/${editingGeofenceId}` : '/api/dashcam/geofences';
        const method = isEditing ? 'PUT' : 'POST';

        setIsSavingGeofence(true);
        try {
            const res = await fetch(endpoint, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    name: formGeofence.name.trim(),
                    site: formGeofence.site || 'HPA',
                    type: formGeofence.type,
                    latitude: Number(formGeofence.latitude),
                    longitude: Number(formGeofence.longitude),
                    radius: Number(formGeofence.radius) || 150,
                    color: formGeofence.color,
                    address: formGeofence.address,
                    material: formGeofence.material,
                    geometry_type: formGeofence.geometry_type,
                    coordinates_json: formGeofence.coordinates_json || undefined,
                }),
            });

            const data = await res.json();
            if (data.status === 'ok') {
                await fetchGeofences();
                await fetchOperationalPolygons();

                setIsDrawingMode(false);
                setDrawnPoints([]);
                setShowGeofenceModal(false);

                setGeofenceNotice(
                    `✓ Geofence "${data.data?.name || formGeofence.name}" berhasil ${isEditing ? 'diperbarui' : 'disimpan'} ke database!`
                );
                setTimeout(() => setGeofenceNotice(null), 5000);
            } else {
                alert(data.message || 'Gagal menyimpan geofence');
            }
        } catch (err) {
            console.error('Save geofence error:', err);
            alert('Terjadi kesalahan koneksi saat menyimpan geofence.');
        } finally {
            setIsSavingGeofence(false);
        }
    };

    const handleDeleteGeofence = async (id: number, name: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (!confirm(`Hapus geofence "${name}" secara permanen dari database?`)) return;

        try {
            const res = await fetch(`/api/dashcam/geofences/${id}`, {
                method: 'DELETE',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
            });
            const data = await res.json();
            if (data.status === 'ok') {
                await fetchGeofences();
                await fetchOperationalPolygons();
                if (focusedGeofenceId === id) setFocusedGeofenceId(null);
                setGeofenceNotice(`✓ Geofence "${name}" berhasil dihapus.`);
                setTimeout(() => setGeofenceNotice(null), 4000);
            } else {
                alert(data.message || 'Gagal menghapus geofence');
            }
        } catch (err) {
            console.error('Delete geofence error:', err);
            alert('Koneksi bermasalah saat menghapus geofence.');
        }
    };

    // ── FOCUS KE ZONA DI PETA ──
    const handleFocusGeofence = (gf: GeofenceItem) => {
        const lat = Number(gf.latitude);
        const lng = Number(gf.longitude);
        setMapCenter([lat, lng]);
        setMapZoom(16);
        setFocusedGeofenceId(gf.id);
        setGeofenceNotice(`🎯 Memusatkan peta ke: ${gf.name} (${gf.site})`);
        setTimeout(() => setGeofenceNotice(null), 4000);
    };

    // ── SITE FILTER SHORTCUTS ──
    const handleSiteSwitch = (site: string) => {
        setSelectedSiteFilter(site);
        if (site === 'BDA') {
            setMapCenter([-1.130544, 115.161056]); // Barito Selatan, Kalteng
            setMapZoom(11.5);
            setGeofenceNotice('🧭 Peta dipusatkan ke Koridor Hauling Site BDA Barito.');
        } else if (site === 'KJA') {
            setMapCenter([1.950000, 117.290000]); // Kaltim Jaya Bara, Berau
            setMapZoom(11.5);
            setGeofenceNotice('🧭 Peta dipusatkan ke Koridor Hauling Site KJA — Kaltim Jaya Bara.');
        } else if (site === 'HPA') {
            setMapCenter([2.025000, 117.125000]); // Berau, Kaltim
            setMapZoom(13.5);
            setGeofenceNotice('🧭 Peta dipusatkan ke Area Konsesi Site HPA Berau.');
        } else if (site === 'ALL') {
            setMapCenter([0.450000, 116.200000]); // Panorama Seluruh Konsesi
            setMapZoom(8.5);
            setGeofenceNotice('🧭 Peta menampilkan seluruh konsesi tambang PT HPU.');
        } else {
            const siteGf = geofences.find(g => (g.site || '').toUpperCase() === site.toUpperCase());
            if (siteGf) {
                setMapCenter([Number(siteGf.latitude), Number(siteGf.longitude)]);
                setMapZoom(13.5);
            }
            const siteObj = siteOptions.find(s => s.site_id === site);
            setGeofenceNotice(`🧭 Filter Site ${site}${siteObj ? ` — ${siteObj.site_name}` : ''} aktif.`);
        }
        setTimeout(() => setGeofenceNotice(null), 4000);
    };

    return (
        <Layout
            containerClassName="w-full max-w-[98%] 2xl:max-w-[1920px]"
            className="!bg-slate-100/70 rounded-2xl shadow-xl border border-slate-200/80 p-3.5 md:p-5"
        >
            <Head title="Geofance & Pemetaan Spasial Tambang - PT Harmoni Panca Utama" />

            <div className="space-y-4">
                {/* ── TOP HEADER (BERSIH, PUTIH & SELARAS SISTEM SMART FLEET) ── */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 md:p-4 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs shrink-0">
                            <LandPlot className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                                    GEOFANCE & SPATIAL DISPATCH
                                </h1>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 shrink-0">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Enterprise Spasial
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 font-medium truncate">
                                Membuat batas virtual peta lokasi PIT,DISPOSAL, RUTE HAULING &amp; INFRASTRUKTUR
                            </p>
                        </div>
                    </div>

                    {/* Quick Site Switcher Dropdown Only (Kelola Zona & Tambah Zona dipindah ke toolbar peta) */}
                    <div className="flex items-center gap-2 shrink-0 flex-nowrap self-start lg:self-center">
                        <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/90 rounded-xl px-2.5 py-1.5 shadow-xs">
                            <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider shrink-0">
                                Site:
                            </span>
                            <select
                                value={selectedSiteFilter}
                                onChange={(e) => handleSiteSwitch(e.target.value)}
                                className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer pr-1 max-w-[240px]"
                                title="Pilih Site Konsesi Tambang (Master Data mssite)"
                            >
                                <option value="ALL">Semua Site (ALL HPU)</option>
                                {siteOptions.map((s) => (
                                    <option key={s.site_id} value={s.site_id}>
                                        Site {s.site_id} — {s.site_name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* NOTIFIKASI / TOAST INFORMASI SPASIAL */}
                {geofenceNotice && (
                    <div className="p-3 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-xs flex items-center justify-between shadow-xs animate-fade-in font-medium">
                        <div className="flex items-center gap-2">
                            <Info className="w-4 h-4 text-blue-600 shrink-0" />
                            <span>{geofenceNotice}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setGeofenceNotice(null)}
                            className="text-blue-500 hover:text-blue-700 p-1"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                )}

                {/* ══════════════════════════════════════════════════════════════
                    PETA SPASIAL FULL-WIDTH EXPANSIVE CARD (TIDAK TERPISAH LIST BESAR)
                   ══════════════════════════════════════════════════════════════ */}
                <div
                    className={`bg-white border border-slate-200/90 rounded-xl overflow-hidden shadow-xs flex flex-col transition-all duration-300 ${
                        isMapExpanded ? 'fixed inset-4 z-50 shadow-2xl' : ''
                    }`}
                >
                    {/* Command Bar / Toolbar di atas Peta */}
                    <div className="p-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 bg-white">
                        {/* Left: Kelola Zona, Tambah Zona & Tarik Zona */}
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setShowZonesDrawer(true)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition flex items-center gap-1.5 cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
                                title="Buka daftar & pengaturan visibilitas zona"
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                <span>Kelola Zona ({operationalGeofences.length})</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleOpenCreateModal}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition flex items-center gap-1 cursor-pointer shadow-xs shrink-0 whitespace-nowrap"
                                title="Tambah Geofence Baru"
                            >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Tambah Zona</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    if (isDrawingMode) {
                                        handleCancelDrawing();
                                    } else {
                                        setEditingGeofenceId(null);
                                        setIsDrawingMode(true);
                                        setMapLayer('satellite');
                                        setDrawnPoints([]);
                                        setGeofenceNotice(
                                            '🖱️ Mode Tarik Zona Aktif: Klik pada peta atau cari koordinat, lalu geser titik sudut sesuka hati.'
                                        );
                                    }
                                }}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs ${
                                    isDrawingMode
                                        ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse'
                                        : 'bg-slate-800 hover:bg-slate-900 text-white'
                                }`}
                                title="Tarik perimeter geofence interaktif pada peta citra satelit"
                            >
                                <LandPlot className="w-3.5 h-3.5" />
                                <span>{isDrawingMode ? 'Keluar Tarik' : 'Tarik Zona'}</span>
                            </button>
                        </div>

                        {/* Center: Tab Filter Zona (Semua | Rute Hauling | PIT | Disposal | Infrastruktur) */}
                        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                            <button
                                type="button"
                                onClick={() => setZoneFilterTab('all')}
                                className={`px-2.5 py-1 rounded transition cursor-pointer ${
                                    zoneFilterTab === 'all'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Semua ({operationalGeofences.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoneFilterTab('road')}
                                className={`px-2.5 py-1 rounded transition cursor-pointer ${
                                    zoneFilterTab === 'road'
                                        ? 'bg-amber-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Rute Hauling
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoneFilterTab('loading')}
                                className={`px-2.5 py-1 rounded transition cursor-pointer ${
                                    zoneFilterTab === 'loading'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                PIT ({loadingGeofences.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoneFilterTab('dumping')}
                                className={`px-2.5 py-1 rounded transition cursor-pointer ${
                                    zoneFilterTab === 'dumping'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Disposal ({dumpingGeofences.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setZoneFilterTab('infrastructure')}
                                className={`px-2.5 py-1 rounded transition cursor-pointer ${
                                    zoneFilterTab === 'infrastructure'
                                        ? 'bg-blue-600 text-white shadow-xs'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                Infrastruktur ({infrastructureGeofences.length})
                            </button>
                        </div>

                        {/* Right: Searching Koordinat, Icon Layer Switcher & Expand */}
                        <div className="flex flex-wrap items-center gap-2">
                            <form onSubmit={handleSearchCoordinate} className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
                                <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <input
                                    type="text"
                                    value={coordSearchInput}
                                    onChange={e => setCoordSearchInput(e.target.value)}
                                    placeholder="Cari koordinat (-1.13, 115.16)"
                                    className="bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none w-44 font-mono"
                                    title="Masukkan latitude, longitude untuk melompat ke lokasi atau membuat geofence manual"
                                />
                                <button
                                    type="submit"
                                    className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-bold cursor-pointer"
                                    title="Cari lokasi koordinat di peta"
                                >
                                    Cari
                                </button>
                                {searchedCoordPin && (
                                    <button
                                        type="button"
                                        onClick={handleAddSearchedPointToDrawing}
                                        className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                                        title="Tambahkan koordinat hasil pencarian sebagai titik geofence"
                                    >
                                        + Titik
                                    </button>
                                )}
                            </form>

                            {/* Icon-only Google Earth vs Peta Jalan */}
                            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg gap-0.5">
                                <button
                                    type="button"
                                    onClick={() => setMapLayer('satellite')}
                                    className={`p-1.5 rounded-md transition cursor-pointer flex items-center justify-center ${
                                        mapLayer === 'satellite'
                                            ? 'bg-white text-amber-600 shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                    title="Citra Satelit Google Earth"
                                >
                                    <Compass className="w-4 h-4" />
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setMapLayer('street')}
                                    className={`p-1.5 rounded-md transition cursor-pointer flex items-center justify-center ${
                                        mapLayer === 'street'
                                            ? 'bg-white text-blue-600 shadow-xs'
                                            : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                    title="Peta Jalan"
                                >
                                    <MapIcon className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Maximize Toggle */}
                            <button
                                type="button"
                                onClick={() => setIsMapExpanded(!isMapExpanded)}
                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer shadow-xs"
                                title={isMapExpanded ? 'Perkecil Peta' : 'Perbesar Peta Layar Penuh'}
                            >
                                {isMapExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                            </button>
                        </div>
                    </div>

                    {/* Relative Map Canvas Container */}
                    <div className={`relative w-full ${isMapExpanded ? 'flex-1 h-full' : 'h-[580px] sm:h-[640px]'}`}>
                        {/* PRECISION DRAWING HUD OVERLAY (HANYA MUNCUL SAAT MODE GAMBAR AKTIF) */}
                        {isDrawingMode && (
                            <div className="absolute top-3 left-3 z-30 bg-white/95 border border-slate-200 backdrop-blur-md rounded-xl p-3 shadow-xl text-slate-900 max-w-xs animate-scale-up">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                                    <span className="font-bold text-xs text-blue-700 flex items-center gap-1.5">
                                        <Compass className="w-3.5 h-3.5" />
                                        Digitasi Geodesi WGS84
                                    </span>
                                    <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-mono font-bold">
                                        {drawnPoints.length} Titik
                                    </span>
                                </div>

                                {/* Shape Selector */}
                                <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-bold mb-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDrawShape('polygon');
                                            setDrawnPoints([]);
                                        }}
                                        className={`py-1 rounded text-center transition cursor-pointer ${
                                            drawShape === 'polygon'
                                                ? 'bg-blue-600 text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Poligon
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDrawShape('line');
                                            setDrawnPoints([]);
                                        }}
                                        className={`py-1 rounded text-center transition cursor-pointer ${
                                            drawShape === 'line'
                                                ? 'bg-amber-600 text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Jalur
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDrawShape('circle');
                                            setDrawnPoints([]);
                                        }}
                                        className={`py-1 rounded text-center transition cursor-pointer ${
                                            drawShape === 'circle'
                                                ? 'bg-emerald-600 text-white shadow-xs'
                                                : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Radius
                                    </button>
                                </div>

                                {/* Geodesic Real-Time Stats */}
                                {drawnStats && (
                                    <div className="bg-slate-50 border border-slate-200/80 p-2 rounded-lg font-mono text-[11px] space-y-1 mb-2">
                                        {drawnStats.areaHa !== null && (
                                            <div className="flex justify-between text-slate-700">
                                                <span>Luas:</span>
                                                <span className="font-bold text-emerald-600">
                                                    {drawnStats.areaHa} Ha ({drawnStats.areaM2?.toLocaleString('id-ID')} m²)
                                                </span>
                                            </div>
                                        )}
                                        {drawnStats.perimeterM !== null && (
                                            <div className="flex justify-between text-slate-700">
                                                <span>Keliling:</span>
                                                <span className="font-bold text-blue-600">{drawnStats.perimeterM} m</span>
                                            </div>
                                        )}
                                        {drawnStats.lengthM !== null && (
                                            <div className="flex justify-between text-slate-700">
                                                <span>Panjang:</span>
                                                <span className="font-bold text-amber-600">{drawnStats.lengthM} m</span>
                                            </div>
                                        )}
                                        {drawnStats.radiusM !== null && (
                                            <div className="flex justify-between text-slate-700">
                                                <span>Radius:</span>
                                                <span className="font-bold text-emerald-600">{drawnStats.radiusM} m</span>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Drawing Actions */}
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={handleUndoPoint}
                                        disabled={drawnPoints.length === 0}
                                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                                        title="Undo titik terakhir"
                                    >
                                        <Undo2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleResetDrawing}
                                        disabled={drawnPoints.length === 0}
                                        className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                                        title="Reset semua titik"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleCancelDrawing}
                                        className="px-2 py-1 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                                    >
                                        Batal
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleFinishDrawing}
                                        disabled={drawnPoints.length === 0}
                                        className="flex-1 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer disabled:opacity-40 flex items-center justify-center gap-1 shadow-xs"
                                    >
                                        <Check className="w-3.5 h-3.5" />
                                        <span>Simpan</span>
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* MAP CONTROLS OVERLAY (POJOK KANAN ATAS) */}
                        <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5">
                            <button
                                type="button"
                                onClick={() => setMapZoom(prev => Math.min(prev + 1, 18))}
                                className="w-8 h-8 rounded-lg bg-white/95 border border-slate-200 text-gray-800 flex items-center justify-center hover:bg-slate-50 transition cursor-pointer shadow-md"
                                title="Zoom In"
                            >
                                <ZoomIn className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => setMapZoom(prev => Math.max(prev - 1, 5))}
                                className="w-8 h-8 rounded-lg bg-white/95 border border-slate-200 text-gray-800 flex items-center justify-center hover:bg-slate-50 transition cursor-pointer shadow-md"
                                title="Zoom Out"
                            >
                                <ZoomOut className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    if (selectedSiteFilter === 'BDA') {
                                        setMapCenter([-1.130544, 115.161056]);
                                        setMapZoom(11.5);
                                    } else if (selectedSiteFilter === 'KJA') {
                                        setMapCenter([1.950000, 117.290000]);
                                        setMapZoom(11.5);
                                    } else if (selectedSiteFilter === 'HPA') {
                                        setMapCenter([2.025000, 117.125000]);
                                        setMapZoom(13.5);
                                    } else {
                                        setMapCenter([0.450000, 116.200000]);
                                        setMapZoom(8.5);
                                    }
                                }}
                                className="w-8 h-8 rounded-lg bg-white/95 border border-slate-200 text-gray-800 flex items-center justify-center hover:bg-slate-50 transition cursor-pointer shadow-md"
                                title="Pusatkan Peta"
                            >
                                <Crosshair className="w-4 h-4" />
                            </button>
                        </div>

                        {/* PIGEON MAPS CANVAS */}
                        <Map
                            center={mapCenter}
                            zoom={mapZoom}
                            onBoundsChanged={({ center, zoom }) => {
                                setMapCenter(center);
                                setMapZoom(zoom);
                            }}
                            provider={mapTileProvider}
                            onClick={handleMapClick}
                            attribution={false}
                        >
                            {/* 1. LAYER KORIDOR JALUR HAULING (Muncul saat tab Semua atau Rute Hauling aktif) */}
                            {(zoneFilterTab === 'all' || zoneFilterTab === 'road') && showHaulingRoutes && haulingRoutes && (
                                <GeoJson
                                    data={haulingRoutes}
                                    styleCallback={(feature: any) => {
                                        const featName = (feature.properties?.name || '').toUpperCase();
                                        const featSite = (feature.properties?.site || '').toUpperCase();
                                        const isSelectedSite =
                                            selectedSiteFilter === 'ALL' ||
                                            (featSite !== '' && featSite === selectedSiteFilter) ||
                                            (selectedSiteFilter === 'BDA' && featName.includes('BDA')) ||
                                            (selectedSiteFilter === 'KJA' && (featName.includes('KJA') || featName.includes('TAMBANG'))) ||
                                            (selectedSiteFilter === 'HPA' && featName.includes('HPA'));

                                        if (!isSelectedSite) {
                                            return { stroke: 'transparent', strokeWidth: 0 };
                                        }

                                        let strokeColor = '#F59E0B';
                                        if (featName.includes('BDA')) strokeColor = '#EA580C';
                                        if (featName.includes('TAMBANG UTAMA')) strokeColor = '#3B82F6';

                                        return {
                                            stroke: strokeColor,
                                            strokeWidth: 4,
                                            strokeLinecap: 'round',
                                            strokeLinejoin: 'round',
                                            strokeOpacity: 0.95,
                                        };
                                    }}
                                />
                            )}

                            {/* 2. LAYER POLIGON FISIK FASILITAS TAMBANG */}
                            {showPolygons && operationalPolygons && (
                                <GeoJson
                                    data={operationalPolygons}
                                    styleCallback={(feature: any) => {
                                        const featId = feature.properties?.id;
                                        // Sembunyikan jika dimatikan via Poin 5
                                        if (featId && hiddenZoneIds.has(featId)) {
                                            return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                        }

                                        const featSite = (feature.properties?.site || 'HPA').toUpperCase();
                                        if (selectedSiteFilter !== 'ALL' && featSite !== selectedSiteFilter) {
                                            return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                        }

                                        const featType = (feature.properties?.type || '').toLowerCase();
                                        if (zoneFilterTab !== 'all') {
                                            if (zoneFilterTab === 'loading' && featType !== 'loading') return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                            if (zoneFilterTab === 'dumping' && featType !== 'dumping') return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                            if (zoneFilterTab === 'infrastructure' && featType !== 'custom' && featType !== 'parking') return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                            if (zoneFilterTab === 'road' && featType !== 'road') return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                        }

                                        const color = feature.properties?.color || '#2563EB';
                                        const isFocused = featId === focusedGeofenceId;

                                        return {
                                            fill: color,
                                            fillOpacity: isFocused ? 0.35 : 0.18,
                                            stroke: isFocused ? '#FFFFFF' : color,
                                            strokeWidth: isFocused ? 3 : 1.5,
                                            strokeDasharray: '4 3',
                                        };
                                    }}
                                />
                            )}

                            {/* 3. ACTIVE DRAWING GEOJSON (SAAT DIGITASI) */}
                            {activeDrawingGeoJson && (
                                <GeoJson
                                    data={activeDrawingGeoJson}
                                    styleCallback={(feature: any) => ({
                                        fill: feature.properties?.color || '#3B82F6',
                                        fillOpacity: 0.25,
                                        stroke: feature.properties?.color || '#3B82F6',
                                        strokeWidth: 2.5,
                                        strokeDasharray: '6 3',
                                    })}
                                />
                            )}

                            {/* 4. PIN & PAPAN NAMA FASILITAS */}
                            {showLabels &&
                                (zoneFilterTab === 'road' ? roadGeofences : operationalGeofences).map(gf => {
                                    if (hiddenZoneIds.has(gf.id)) return null;
                                    if (zoneFilterTab !== 'all' && zoneFilterTab !== 'road') {
                                        if (zoneFilterTab === 'loading' && gf.type !== 'loading') return null;
                                        if (zoneFilterTab === 'dumping' && gf.type !== 'dumping') return null;
                                        if (zoneFilterTab === 'infrastructure' && gf.type !== 'custom' && gf.type !== 'parking') return null;
                                    }

                                    const lat = Number(gf.latitude);
                                    const lng = Number(gf.longitude);
                                    if (isNaN(lat) || isNaN(lng)) return null;

                                    const isFocused = gf.id === focusedGeofenceId;

                                    return (
                                        <Overlay key={`lbl-${gf.id}`} anchor={[lat, lng]} offset={[0, 0]}>
                                            <div className="relative group -translate-x-1/2 -translate-y-1/2 pointer-events-auto">
                                                <div
                                                    className={`px-2 py-0.5 rounded-lg border backdrop-blur-md text-[11px] font-bold shadow-md flex items-center gap-1.5 transition-all duration-200 cursor-pointer ${
                                                        isFocused
                                                            ? 'bg-blue-600 text-white border-white scale-110 ring-4 ring-blue-500/50'
                                                            : 'bg-white/95 text-slate-800 border-slate-300 hover:bg-slate-50'
                                                    }`}
                                                    onClick={() => handleFocusGeofence(gf)}
                                                >
                                                    <span
                                                        className="w-2 h-2 rounded-full shrink-0"
                                                        style={{ backgroundColor: gf.color || '#2563EB' }}
                                                    ></span>
                                                    <span className="truncate max-w-[140px] sm:max-w-[200px]">
                                                        {gf.name}
                                                    </span>
                                                    {gf.material && (
                                                        <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 text-slate-700 font-mono">
                                                            {gf.material}
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Hover Quick Card */}
                                                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:flex flex-col bg-white border border-slate-200 rounded-xl p-2.5 shadow-2xl text-xs w-48 z-40 text-slate-800">
                                                    <p className="font-bold text-gray-900 mb-1 truncate">{gf.name}</p>
                                                    <div className="space-y-0.5 text-[10px] text-gray-500 mb-2 font-mono">
                                                        <p>Site: <strong className="text-gray-900">{gf.site}</strong> • Tipe: <strong className="text-gray-900">{gf.type}</strong></p>
                                                        <p>Radius: <strong>{gf.radius}m</strong></p>
                                                    </div>
                                                    <div className="flex items-center gap-1 pt-1 border-t border-slate-100">
                                                        <button
                                                            type="button"
                                                            onClick={e => handleOpenEditModal(gf, e)}
                                                            className="flex-1 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                                                        >
                                                            <Edit3 className="w-3 h-3" />
                                                            <span>Edit (Poin 3)</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={e => toggleZoneVisibility(gf.id, e)}
                                                            className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] cursor-pointer"
                                                            title="Sembunyikan dari peta"
                                                        >
                                                            <EyeOff className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </Overlay>
                                    );
                                })}

                            {/* 5. CHECKPOINT STA MARKERS (Poin 5) */}
                            {showStaMarkers &&
                                roadGeofences.map(gf => {
                                    if (hiddenZoneIds.has(gf.id)) return null;
                                    const lat = Number(gf.latitude);
                                    const lng = Number(gf.longitude);
                                    if (isNaN(lat) || isNaN(lng)) return null;

                                    return (
                                        <Overlay key={`sta-${gf.id}`} anchor={[lat, lng]} offset={[0, 0]}>
                                            <div
                                                className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-white shadow-xs cursor-pointer hover:scale-150 transition -translate-x-1/2 -translate-y-1/2"
                                                onClick={() => handleFocusGeofence(gf)}
                                            >
                                                <div className="hidden group-hover:block absolute bottom-full left-1/2 -translate-x-1/2 mb-1 bg-black/90 text-white text-[9px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap z-40">
                                                    {gf.name}
                                                </div>
                                            </div>
                                        </Overlay>
                                    );
                                })}

                            {/* 6. DRAGGABLE VERTEX MARKERS (Bisa digeser saat buat baru atau edit titik geofence) */}
                            {isDrawingMode &&
                                drawnPoints.map((pt, idx) => (
                                    <Draggable
                                        key={`draw-pt-${idx}`}
                                        anchor={pt}
                                        offset={[12, 12]}
                                        onDragMove={(newAnchor) => handleDragVertex(idx, newAnchor)}
                                        onDragEnd={(newAnchor) => handleDragVertex(idx, newAnchor)}
                                    >
                                        <div
                                            onClick={e => e.stopPropagation()}
                                            className="w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-500 text-white border-2 border-white shadow-lg flex items-center justify-center text-[10px] font-bold cursor-grab active:cursor-grabbing select-none"
                                            title={`Titik ${idx + 1}: [${pt[0].toFixed(5)}, ${pt[1].toFixed(5)}] (Geser untuk ubah posisi)`}
                                        >
                                            {idx + 1}
                                        </div>
                                    </Draggable>
                                ))}

                            {/* 7. SEARCHED COORDINATE TARGET PIN */}
                            {searchedCoordPin && (
                                <Marker anchor={searchedCoordPin} color="#2563EB" width={30} />
                            )}
                        </Map>

                        {/* FLOATING ACTIVE ZONE ACTION CARD DI BAWAH PETA (POIN 3 & 5) */}
                        {focusedGeofence && !isDrawingMode && (
                            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 bg-white/95 border border-slate-200/90 backdrop-blur-md rounded-xl px-4 py-2.5 shadow-xl text-gray-800 flex items-center gap-3 animate-fade-in max-w-[94vw]">
                                <span
                                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                                    style={{ backgroundColor: focusedGeofence.color || '#2563EB' }}
                                ></span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-xs truncate max-w-[160px] sm:max-w-[240px] text-gray-900">
                                            {focusedGeofence.name}
                                        </span>
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-mono">
                                            {focusedGeofence.site}
                                        </span>
                                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-mono uppercase">
                                            {focusedGeofence.type}
                                        </span>
                                        {overspeedLogs.some(o => o.geofence_id === focusedGeofence.id) && (
                                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 border border-rose-200 flex items-center gap-1">
                                                <AlertTriangle className="w-2.5 h-2.5 text-rose-600" />
                                                {overspeedLogs.filter(o => o.geofence_id === focusedGeofence.id).length} Overspeed Tercatat
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[10px] text-gray-500 font-mono truncate">
                                        Radius: {focusedGeofence.radius}m • [{Number(focusedGeofence.latitude).toFixed(5)},{' '}
                                        {Number(focusedGeofence.longitude).toFixed(5)}]
                                    </p>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0 pl-2 border-l border-slate-200">
                                    {/* Button Geser Titik langsung di peta */}
                                    <button
                                        type="button"
                                        onClick={e => handleStartEditVerticesOnMap(focusedGeofence, e)}
                                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs flex items-center gap-1 transition cursor-pointer shadow-xs"
                                        title="Geser titik koordinat zona ini di peta"
                                    >
                                        <LandPlot className="w-3.5 h-3.5" />
                                        <span>Geser Titik</span>
                                    </button>

                                    {/* Button Edit */}
                                    <button
                                        type="button"
                                        onClick={e => handleOpenEditModal(focusedGeofence, e)}
                                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1 transition cursor-pointer shadow-xs"
                                        title="Edit parameter zona ini"
                                    >
                                        <Edit3 className="w-3.5 h-3.5" />
                                        <span>Edit</span>
                                    </button>

                                    {/* Button Visibility (Poin 5) */}
                                    <button
                                        type="button"
                                        onClick={e => toggleZoneVisibility(focusedGeofence.id, e)}
                                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition cursor-pointer"
                                        title={hiddenZoneIds.has(focusedGeofence.id) ? 'Tampilkan di peta' : 'Sembunyikan dari peta'}
                                    >
                                        {hiddenZoneIds.has(focusedGeofence.id) ? (
                                            <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                                        ) : (
                                            <Eye className="w-3.5 h-3.5 text-blue-600" />
                                        )}
                                    </button>

                                    {/* Close Bar */}
                                    <button
                                        type="button"
                                        onClick={() => setFocusedGeofenceId(null)}
                                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-slate-100 transition cursor-pointer"
                                        title="Tutup Panel Info"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* ── SLIDE-OVER DRAWER BERSIH PUTIH: MANAJEMEN ZONA & VISIBILITAS (POIN 3, 4, 5) ── */}
            {showZonesDrawer && (
                <div className="fixed inset-0 z-50 overflow-hidden bg-black/40 backdrop-blur-xs flex justify-end">
                    <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col animate-slide-left text-slate-900">
                        {/* Drawer Header */}
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                            <div className="flex items-center gap-2">
                                <LandPlot className="w-5 h-5 text-blue-600" />
                                <div>
                                    <h3 className="font-bold text-sm text-gray-900">Manajemen Zona Spasial</h3>
                                    <p className="text-[11px] text-gray-500">
                                        {drawerZones.length} Fasilitas Tambang Terdaftar
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowZonesDrawer(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Search & Site Filter */}
                        <div className="p-3 border-b border-slate-100 space-y-2">
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={zoneSearchQuery}
                                    onChange={e => setZoneSearchQuery(e.target.value)}
                                    placeholder="Cari nama zona, tipe, material..."
                                    className="w-full bg-slate-50 border border-slate-200 text-xs text-slate-900 rounded-lg pl-8 pr-8 py-2 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                />
                                {zoneSearchQuery && (
                                    <button
                                        onClick={() => setZoneSearchQuery('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>

                            {/* Batch Visibility Actions (Poin 5) */}
                            <div className="flex items-center justify-between text-xs pt-1">
                                <span className="text-gray-500">
                                    Disembunyikan: <strong className="text-amber-600">{drawerZones.filter(z => hiddenZoneIds.has(z.id)).length}</strong>
                                </span>
                                <div className="flex items-center gap-2 font-bold text-xs">
                                    <button
                                        type="button"
                                        onClick={handleShowAllDrawerZones}
                                        className="text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                                    >
                                        Tampilkan Semua
                                    </button>
                                    <span className="text-slate-300">•</span>
                                    <button
                                        type="button"
                                        onClick={handleHideAllDrawerZones}
                                        className="text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                                    >
                                        Sembunyikan Semua
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Drawer Zone List */}
                        <div className="flex-1 overflow-y-auto p-3 space-y-2">
                            {drawerZones.length === 0 ? (
                                <div className="p-8 text-center text-slate-400 text-xs">
                                    Tidak ada zona yang cocok dengan pencarian.
                                </div>
                            ) : (
                                drawerZones.map(gf => {
                                    const isHidden = hiddenZoneIds.has(gf.id);
                                    const isFocused = gf.id === focusedGeofenceId;

                                    return (
                                        <div
                                            key={`drawer-zone-${gf.id}`}
                                            onClick={() => {
                                                handleFocusGeofence(gf);
                                                setShowZonesDrawer(false);
                                            }}
                                            className={`p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                                                isFocused
                                                    ? 'bg-blue-50 border-blue-300 shadow-xs ring-1 ring-blue-300'
                                                    : isHidden
                                                    ? 'bg-slate-50/50 border-slate-200 opacity-60'
                                                    : 'bg-white hover:bg-slate-50 border-slate-200'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span
                                                    className="w-3 h-3 rounded-full shrink-0 border border-black/10"
                                                    style={{ backgroundColor: gf.color || '#2563EB' }}
                                                ></span>
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <h4 className="text-xs font-bold text-gray-900 truncate">
                                                            {gf.name}
                                                        </h4>
                                                        <span className="text-[9px] font-bold px-1 rounded bg-slate-100 text-slate-700">
                                                            {gf.site}
                                                        </span>
                                                        <span className="text-[9px] font-bold px-1 rounded uppercase bg-blue-50 text-blue-700">
                                                            {gf.type}
                                                        </span>
                                                    </div>
                                                    <div className="text-[10px] text-gray-400 font-mono mt-0.5">
                                                        {gf.material && <span className="text-emerald-700 font-bold mr-1">[{gf.material}]</span>}
                                                        Radius: {gf.radius}m
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Action Buttons (Poin 3, 5) */}
                                            <div
                                                className="flex items-center gap-1 shrink-0"
                                                onClick={e => e.stopPropagation()}
                                            >
                                                {/* Toggle Visibility (Poin 5) */}
                                                <button
                                                    type="button"
                                                    onClick={e => toggleZoneVisibility(gf.id, e)}
                                                    className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                                        isHidden
                                                            ? 'bg-slate-100 text-slate-400 border-slate-200'
                                                            : 'bg-blue-50 text-blue-600 border-blue-200'
                                                    }`}
                                                    title={isHidden ? 'Tampilkan di peta' : 'Sembunyikan dari peta'}
                                                >
                                                    {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                                </button>

                                                {/* Edit (Poin 3) */}
                                                <button
                                                    type="button"
                                                    onClick={e => handleOpenEditModal(gf, e)}
                                                    className="p-1.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 text-slate-600 hover:text-blue-700 transition cursor-pointer"
                                                    title="Edit parameter zona"
                                                >
                                                    <Edit3 className="w-3.5 h-3.5" />
                                                </button>

                                                {/* Hapus */}
                                                <button
                                                    type="button"
                                                    onClick={e => handleDeleteGeofence(gf.id, gf.name, e)}
                                                    className="p-1.5 rounded-lg bg-slate-50 hover:bg-rose-50 border border-slate-200 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                                                    title="Hapus geofence"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* ── MODAL: KONFIGURASI / EDIT GEOFENCE (POIN 3) ── */}
            {showGeofenceModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-slate-200 animate-scale-up">
                        {/* Header Modal */}
                        <div className="p-4 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white z-10">
                            <div className="flex items-center gap-2">
                                <span className="p-2 rounded-xl bg-blue-50 text-blue-600">
                                    <LandPlot className="w-5 h-5" />
                                </span>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base">
                                        {editingGeofenceId !== null ? 'Edit Parameter Geofence' : 'Konfigurasi Geofence Baru'}
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        Standar Penamaan & Klasifikasi Spasial PT Harmoni Panca Utama
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowGeofenceModal(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Form Modal */}
                        <form onSubmit={handleSaveGeofence} className="p-5 space-y-4 text-xs">
                            {/* Summary Banner jika dari Mode Tarik */}
                            {formGeofence.coordinates_json && (
                                <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl text-blue-900 space-y-1 font-mono text-[11px]">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold uppercase tracking-wider text-blue-700">
                                            Hasil Digitasi: {formGeofence.geometry_type.toUpperCase()}
                                        </span>
                                        <span className="text-blue-600">
                                            [{formGeofence.latitude}, {formGeofence.longitude}]
                                        </span>
                                    </div>
                                    {drawnStats?.areaHa ? (
                                        <p>
                                            Luas: <strong>{drawnStats.areaHa} Ha</strong> • Keliling:{' '}
                                            <strong>{drawnStats.perimeterM} m</strong>
                                        </p>
                                    ) : drawnStats?.lengthM ? (
                                        <p>
                                            Panjang Jalur: <strong>{drawnStats.lengthM} m</strong>
                                        </p>
                                    ) : null}
                                </div>
                            )}

                            {/* 1. NAMA GEOFENCE & SELEKSI MASTER PIT LOCATION (REVISI 1.1 POIN 2) */}
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-slate-700 font-bold text-xs">
                                        Nama Geofence <span className="text-rose-500">*</span>
                                    </label>
                                    {pitLocations.length > 0 && (
                                        <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                                            {pitLocations.length} Master Pit Terdaftar
                                        </span>
                                    )}
                                </div>

                                {/* Quick Selector: Master Pit Location Dropdown */}
                                <div className="mb-2">
                                    <select
                                        onChange={e => {
                                            const val = e.target.value;
                                            if (val) {
                                                const found = pitLocations.find(p => p.location_name === val);
                                                setFormGeofence(prev => ({
                                                    ...prev,
                                                    name: val,
                                                    site: found?.site ? found.site.toUpperCase() : prev.site
                                                }));
                                            }
                                        }}
                                        defaultValue=""
                                        className="w-full bg-blue-50/80 border border-blue-200 rounded-xl px-3 py-1.5 text-blue-900 focus:outline-none focus:border-blue-500 text-xs font-semibold cursor-pointer mb-1"
                                    >
                                        <option value="">-- Pilih dari Master Pit Location (Poin 2) --</option>
                                        {pitLocations.map(p => (
                                            <option key={p.id} value={p.location_name}>
                                                [{p.site || 'SITE'}] {p.location_name} {p.parent_id ? `(Sub Pit #${p.parent_id})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="relative">
                                    <input
                                        type="text"
                                        required
                                        list="pit-locations-datalist"
                                        value={formGeofence.name}
                                        onChange={e => setFormGeofence({ ...formGeofence, name: e.target.value })}
                                        placeholder="Pilih dari Master Pit di atas atau ketik nama lokasi..."
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-medium"
                                    />
                                    <datalist id="pit-locations-datalist">
                                        {pitLocations.map(p => (
                                            <option key={`dl-${p.id}`} value={p.location_name}>
                                                {p.site}
                                            </option>
                                        ))}
                                    </datalist>
                                </div>
                            </div>

                            {/* 2. SITE KONSESI & KATEGORI ZONA */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-slate-700 font-bold mb-1">Site Konsesi Tambang</label>
                                    <select
                                        value={formGeofence.site}
                                        onChange={e => setFormGeofence({ ...formGeofence, site: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-semibold"
                                    >
                                        {siteOptions.length > 0 ? (
                                            siteOptions.map((s) => (
                                                <option key={`modal-site-${s.site_id}`} value={s.site_id}>
                                                    Site {s.site_id} — {s.site_name}
                                                </option>
                                            ))
                                        ) : (
                                            <>
                                                <option value="HPA">Site HPA — Hamparan Anugrah Abadi</option>
                                                <option value="BDA">Site BDA — Batubara Duaribu Abadi</option>
                                            </>
                                        )}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-slate-700 font-bold mb-1">Kategori / Fungsi Zona</label>
                                    <select
                                        value={formGeofence.type}
                                        onChange={e =>
                                            setFormGeofence({
                                                ...formGeofence,
                                                type: e.target.value as any,
                                            })
                                        }
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-semibold"
                                    >
                                        <option value="loading">PIT (Front Penambangan)</option>
                                        <option value="dumping">Disposal (Timbunan / Port Jetty)</option>
                                        <option value="road">Rute Hauling / Jalan</option>
                                        <option value="custom">Infrastruktur &amp; Fasilitas (Workshop/Office/WMP/Pos)</option>
                                        {formGeofence.type === 'parking' && (
                                            <option value="parking">Fasilitas / Workshop (Legacy → Infrastruktur)</option>
                                        )}
                                    </select>
                                </div>
                            </div>

                            {/* 3. JENIS GEOMETRI & MATERIAL */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-slate-700 font-bold mb-1">Bentuk Geometri Geofence</label>
                                    <select
                                        value={formGeofence.geometry_type}
                                        onChange={e => {
                                            const gType = e.target.value as any;
                                            setFormGeofence({
                                                ...formGeofence,
                                                geometry_type: gType,
                                            });
                                        }}
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-semibold"
                                    >
                                        <option value="circle">Circle (Radius Buffer Lingkaran)</option>
                                        <option value="polygon">Polygon (Area Tertutup Multi-Verteks)</option>
                                        <option value="line">Line (Jalur Garis Jalan Hauling)</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-slate-700 font-bold mb-1">Jenis Material Tambang</label>
                                    <select
                                        value={
                                            formGeofence.site === 'BDA' || formGeofence.site === 'KJA' || /jetty|pelabuhan|port|\brom\b/i.test(formGeofence.name)
                                                ? 'COAL'
                                                : formGeofence.material
                                        }
                                        onChange={e => setFormGeofence({ ...formGeofence, material: e.target.value })}
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-semibold"
                                    >
                                        <option value="OB">Overburden (OB)</option>
                                        <option value="COAL">Coal (Batubara)</option>
                                        <option value="MUD">Lumpur / Mud</option>
                                        <option value="TOPSOIL">Top Soil</option>
                                        <option value="LIMONIT">Limonit</option>
                                        <option value="SAPROLIT">Saprolit</option>
                                    </select>
                                    {(formGeofence.site === 'BDA' || formGeofence.site === 'KJA' || /jetty|pelabuhan|port|\brom\b/i.test(formGeofence.name)) && (
                                        <p className="text-[10px] text-emerald-700 font-semibold mt-1">
                                            Seluruh area operasional Site BDA &amp; KJA (dan zona Jetty/Port/ROM) otomatis menggunakan material Batubara (COAL).
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* 4. KOORDINAT TITIK PUSAT */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-slate-700 font-bold mb-1">Latitude</label>
                                    <input
                                        type="number"
                                        step="0.0000001"
                                        required
                                        value={formGeofence.latitude}
                                        onChange={e =>
                                            setFormGeofence({
                                                ...formGeofence,
                                                latitude: parseFloat(e.target.value) || 0,
                                            })
                                        }
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-slate-700 font-bold mb-1">Longitude</label>
                                    <input
                                        type="number"
                                        step="0.0000001"
                                        required
                                        value={formGeofence.longitude}
                                        onChange={e =>
                                            setFormGeofence({
                                                ...formGeofence,
                                                longitude: parseFloat(e.target.value) || 0,
                                            })
                                        }
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-mono"
                                    />
                                </div>
                            </div>

                            {/* 5. RADIUS KONDISIONAL (JIKA CIRCLE) */}
                            {formGeofence.geometry_type === 'circle' && (
                                <div>
                                    <div className="flex items-center justify-between mb-1">
                                        <label className="text-slate-700 font-bold">Radius Lingkaran (meter)</label>
                                        <span className="font-mono text-blue-600 font-bold">{formGeofence.radius} m</span>
                                    </div>
                                    <input
                                        type="number"
                                        min="10"
                                        max="5000"
                                        value={formGeofence.radius}
                                        onChange={e =>
                                            setFormGeofence({
                                                ...formGeofence,
                                                radius: Math.max(10, Number(e.target.value)),
                                            })
                                        }
                                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-mono mb-1.5"
                                    />
                                    <div className="flex flex-wrap gap-1">
                                        {[50, 100, 150, 250, 300, 500].map(r => (
                                            <button
                                                key={`rad-${r}`}
                                                type="button"
                                                onClick={() => setFormGeofence({ ...formGeofence, radius: r })}
                                                className={`px-2.5 py-0.5 rounded text-[11px] font-semibold border transition cursor-pointer ${
                                                    formGeofence.radius === r
                                                        ? 'bg-blue-600 text-white border-blue-600'
                                                        : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                                                }`}
                                            >
                                                {r}m
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* 6. PALET WARNA TEMATIK TAMBANG */}
                            <div>
                                <label className="block text-slate-700 font-bold mb-1.5">Warna Tampilan Peta</label>
                                <div className="grid grid-cols-4 gap-1.5 mb-2">
                                    {MINING_COLOR_PALETTE.map(c => (
                                        <button
                                            key={c.hex}
                                            type="button"
                                            onClick={() => setFormGeofence({ ...formGeofence, color: c.hex })}
                                            className={`p-1.5 rounded-lg border text-left flex items-center gap-1.5 transition cursor-pointer ${
                                                formGeofence.color === c.hex
                                                    ? 'border-blue-600 bg-blue-50/50 shadow-xs ring-1 ring-blue-500'
                                                    : 'border-slate-200 hover:border-slate-300'
                                            }`}
                                        >
                                            <span
                                                className="w-3.5 h-3.5 rounded-full shrink-0 border border-black/10"
                                                style={{ backgroundColor: c.hex }}
                                            ></span>
                                            <span className="text-[10px] font-medium text-slate-700 truncate">
                                                {c.name.split(' ')[0]}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 7. ALAMAT BLOK TAMBANG */}
                            <div>
                                <label className="block text-slate-700 font-bold mb-1">Keterangan / Blok Lokasi</label>
                                <input
                                    type="text"
                                    value={formGeofence.address}
                                    onChange={e => setFormGeofence({ ...formGeofence, address: e.target.value })}
                                    placeholder="Contoh: Pit Front Bravo KM 12 Sektor Utara"
                                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2 text-slate-900 focus:outline-hidden focus:border-blue-500 text-xs font-medium"
                                />
                            </div>

                            {/* Tombol Gambar / Geser Titik Ulang di Peta jika Mode Edit */}
                            {editingGeofenceId !== null && (
                                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-bold text-amber-900 text-xs">Geser / Ubah Titik Spasial</p>
                                        <p className="text-[10px] text-amber-700">Geser titik koordinat poligon / jalur langsung di peta satelit</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const existingGf = geofences.find(g => g.id === editingGeofenceId);
                                            if (existingGf) {
                                                handleStartEditVerticesOnMap(existingGf);
                                            } else {
                                                setShowGeofenceModal(false);
                                                setIsDrawingMode(true);
                                                setDrawShape(formGeofence.geometry_type);
                                            }
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 flex items-center gap-1 transition cursor-pointer shadow-xs"
                                    >
                                        <LandPlot className="w-3.5 h-3.5" />
                                        <span>Geser di Peta</span>
                                    </button>
                                </div>
                            )}

                            {/* Action Buttons Modal */}
                            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowGeofenceModal(false)}
                                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition cursor-pointer"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSavingGeofence}
                                    className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer shadow-md flex items-center gap-1.5 disabled:opacity-50"
                                >
                                    {isSavingGeofence ? (
                                        <>
                                            <RotateCcw className="w-4 h-4 animate-spin" />
                                            <span>Menyimpan...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-4 h-4" />
                                            <span>
                                                {editingGeofenceId !== null ? 'Perbarui Geofence' : 'Simpan Geofence'}
                                            </span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </Layout>
    );
}
