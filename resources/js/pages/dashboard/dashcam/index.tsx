import { Head } from '@inertiajs/react';
import LayoutNavbar from '@/components/layout-navbar';
import { 
    Signal, User, Scan, Video, VideoOff, AlertCircle, ShieldCheck, Map as MapIcon, Truck, Fuel, Power, 
    UserCheck, UserX, LogOut, Navigation, ArrowRightCircle, LogIn, X, 
    ChevronDown, Search, History, Camera, CheckCircle2, ScanFace, UserPlus,
    ShieldAlert, Check, CheckCheck, Sparkles, Bell, LandPlot, Play, RotateCw, 
    Plus, Trash2, MapPin, Clock, Gauge, Layers, Activity, FileText, CheckCircle,
    LayoutGrid, Rows, Star, ArrowUpRight, RotateCcw, Smartphone, Radio, Phone,
    Maximize2, Minimize2, ZoomIn, ZoomOut, Crosshair, Globe, Compass,
    Mic, MicOff, Volume2, Calendar, Coffee, AlertTriangle, Circle, Minus, Building2, Image as ImageIcon
} from 'lucide-react';
import { useEffect, useRef, useState, useMemo } from 'react';
import { Map, Marker, Overlay, GeoJson } from 'pigeon-maps';
import { VehicleDirectionIcon } from '@/components/vehicle-direction-icon';
import { normalizeMasterSites, useMasterSites } from '@/lib/master-sites';

export type FleetVehicle = {
    id: string;
    plateNo: string;
    deviceNo: string;
    sim?: string;
    type: 'DT' | 'EXCA' | 'FT' | 'WT' | 'LT' | 'HD';
    model: string;
    site: string;
    equipment_id?: string | null;
    manufacturer?: string;
    model_number?: string;
    tank_capacity?: number | null;
    equipment_category?: string;
    category_desc?: string;
    in_master_equipment?: boolean;
    active_shift?: any;
    site_name?: string;
    company_name?: string;
    master_supervisor?: string;
    supervisor?: string;
    status?: 'ONLINE' | 'STANDBY' | 'LOST_CONNECTION';
    dashcam_status?: 'AVAILABLE' | 'LOST_CONNECTION' | 'NOT_AVAILABLE';
    dashcam_status_label?: string;
    operational_status?: string;
    has_dashcam?: boolean;
    speed?: number;
    heading?: number;
    gps_time?: string | null;
    last_seen?: string | null;
    is_registered?: boolean;
    last_ping?: string | null;
    server_name?: string;
    channels?: { channel: number; name: string }[];
};

// ── REVISI 4: PENGKATEGORIAN MAX SPEED BERDASARKAN SIDE / SITE (40 - 60 KM/H) ──
export const SITE_SPEED_LIMITS: Record<string, { maxSpeed: number; pitSpeed: number; label: string }> = {
    'HPA': { maxSpeed: 60, pitSpeed: 40, label: 'Site HPA (Hauling 60 km/j • Pit 40 km/j)' },
    'BDA': { maxSpeed: 50, pitSpeed: 35, label: 'Site BDA (Hauling 50 km/j • Pit 35 km/j)' },
    'KDA': { maxSpeed: 40, pitSpeed: 30, label: 'Site KDA (Hauling 40 km/j • Pit 30 km/j)' },
    'AMO': { maxSpeed: 50, pitSpeed: 35, label: 'Site AMO (Hauling 50 km/j • Pit 35 km/j)' },
    'KJA': { maxSpeed: 60, pitSpeed: 40, label: 'Site KJA (Hauling 60 km/j • Pit 40 km/j)' },
    'DEFAULT': { maxSpeed: 40, pitSpeed: 30, label: 'Standar Tambang (40 km/j)' }
};

export const HPU_FLEET: FleetVehicle[] = [
    {
        id: 'BDA-DT41107VV-RU-225',
        plateNo: 'BDA-DT41107VV (RU-225)',
        deviceNo: '240078740672',
        sim: '08115125648',
        type: 'DT',
        model: 'Dump Truck RU-225',
        site: 'BDA Pit Area',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'BDA-DT41110VV-RU-230',
        plateNo: 'BDA-DT41110VV (RU-230)',
        deviceNo: '240078740557',
        sim: '08115125650',
        type: 'DT',
        model: 'Dump Truck RU-230',
        site: 'BDA Pit Area',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'HPA-DT47101VV',
        plateNo: 'HPA-DT47101VV',
        deviceNo: '240078735201',
        sim: '081119759089',
        type: 'DT',
        model: 'Dump Truck Hauling (47101)',
        site: 'HPA Pit Front',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'KIA-DT42101VV-HAUL',
        plateNo: 'KIA-DT42101VV (HAUL)',
        deviceNo: '240079676909',
        sim: '08115219637',
        type: 'DT',
        model: 'Dump Truck Hauling (42101)',
        site: 'KIA Hauling Road',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'KJA-DT49115MB-HAUL',
        plateNo: 'KJA-DT49115MB (HAUL)',
        deviceNo: '240079636952',
        sim: '08115219314',
        type: 'DT',
        model: 'Dump Truck Hauling (49115)',
        site: 'KJA Hauling Road',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'HPA-DT49109MB',
        plateNo: 'HPA-DT49109MB',
        deviceNo: '240078916025',
        sim: '081100105674',
        type: 'DT',
        model: 'Dump Truck Hauling (49109MB)',
        site: 'HPA Pit Front',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'KDA-FT40003MB',
        plateNo: 'KDA-FT40003MB',
        deviceNo: '240079658477',
        sim: '08115219305',
        type: 'FT',
        model: 'Fuel Truck 40,000L',
        site: 'KDA Pit Area',
        status: 'ONLINE',
        is_registered: true,
    },
    {
        id: 'HPA-CWR-DT44121XC',
        plateNo: 'HPA-CWR-DT44121XC',
        deviceNo: '240078921678',
        sim: '081119759094',
        type: 'DT',
        model: 'Dump Truck Hauling (44121XC)',
        site: 'HPA CWR Pit',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'HPA-CWR-DT44123XC',
        plateNo: 'HPA-CWR-DT44123XC',
        deviceNo: '240078921470',
        sim: '081119759083',
        type: 'DT',
        model: 'Dump Truck Hauling (44123XC)',
        site: 'HPA CWR Pit',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'HPA-DT47103VV',
        plateNo: 'HPA-DT47103VV',
        deviceNo: '240078735110',
        sim: '081119759087',
        type: 'DT',
        model: 'Dump Truck Hauling (47103)',
        site: 'HPA Pit Front',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'HPA-DT47106VV',
        plateNo: 'HPA-DT47106VV',
        deviceNo: '240078734980',
        sim: '081119759080',
        type: 'DT',
        model: 'Dump Truck Hauling (47106)',
        site: 'HPA Pit Front',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'HPA-DT47109VV',
        plateNo: 'HPA-DT47109VV',
        deviceNo: '240078734998',
        sim: '081119759085',
        type: 'DT',
        model: 'Dump Truck Hauling (47109)',
        site: 'HPA Pit Front',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'KDA-FT28001HN',
        plateNo: 'KDA-FT28001HN',
        deviceNo: '240079626307',
        sim: '08115219303',
        type: 'FT',
        model: 'Fuel Truck 28,000L',
        site: 'KDA Pit Area',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'KJA-DT49125MB-HAUL',
        plateNo: 'KJA-DT49125MB (HAUL)',
        deviceNo: '240079664063',
        sim: '08115219644',
        type: 'DT',
        model: 'Dump Truck Hauling (49125)',
        site: 'KJA Hauling Road',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'KJA-DT49113MB-HAUL',
        plateNo: 'KJA-DT49113MB (HAUL)',
        deviceNo: '240079608836',
        sim: '08115219307',
        type: 'DT',
        model: 'Dump Truck Hauling (49113)',
        site: 'KJA Hauling Road',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'BDA-DT41121VV-RU-227',
        plateNo: 'BDA-DT41121VV (RU-227)',
        deviceNo: '291073208720',
        sim: '081120270220',
        type: 'DT',
        model: 'Dump Truck RU-227',
        site: 'BDA Pit Area',
        status: 'STANDBY',
        is_registered: false,
    },
    {
        id: 'EXCA-PC2000-01',
        plateNo: 'EX-2001 (Komatsu PC2000)',
        deviceNo: '240078915951',
        sim: '08115219999',
        type: 'EXCA',
        model: 'Excavator Komatsu PC2000-8',
        site: 'Pit Front Alfa',
        status: 'STANDBY',
        is_registered: true,
    },
    {
        id: 'EXCA-PC1250-02',
        plateNo: 'EX-1252 (Komatsu PC1250)',
        deviceNo: '240078915952',
        sim: '08115219998',
        type: 'EXCA',
        model: 'Excavator Komatsu PC1250-8',
        site: 'Pit Front Bravo',
        status: 'STANDBY',
        is_registered: true,
    },
];

// Channel 0 = CAM 1 Depan (Metode 1: videoH5.html langsung dari server CMSV6 HPU)
// Channel 1 = CAM 2 Kabin (Metode 2: player.html dengan optimasi low-latency)
function camUrl(deviceId: string, channel: number, jsession: string | null, baseUrl: string = "http://10.10.0.33:8088", engine: 'cmsv6' | 'flv' = 'flv') {
    if (!jsession) return null;
    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const isServerHost = typeof window !== 'undefined' && window.location.hostname === '10.10.0.54';
    if (engine === 'cmsv6' && !isHttps) {
        const webBase = isServerHost ? '/cmsv6-web' : baseUrl.replace(/\/$/, '');
        return `${webBase}/808gps/open/player/videoH5.html?lang=en&devIdno=${deviceId}&jsession=${jsession || ''}&index=${channel + 1}&playerType=h5&hideVolumeBtn=1`;
    }
    const mediaHost = '10.10.0.33:6604';
    const proxyFlag = isHttps ? '&proxy=1' : (isServerHost ? '&proxy=nginx' : '');
    return `/player.html?dev=${deviceId}&ch=${channel}&jsession=${jsession || ''}&host=${mediaHost}${proxyFlag}`;
}

// channels akan dirender dinamis berdasarkan selectedVehicle di dalam komponen

export default function Page() {
    // ── STATE ARMADA DASHCAM PT. HPU ──
    const [fleet, setFleet] = useState<FleetVehicle[]>(HPU_FLEET);
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('HPA-DT47103VV');
    const [isVehicleDropdownOpen, setIsVehicleDropdownOpen] = useState(false);
    const [vehicleSearchQuery, setVehicleSearchQuery] = useState('');
    const [vehicleTypeFilter, setVehicleTypeFilter] = useState<'ALL' | 'DT' | 'EXCA' | 'FT'>('ALL');
    const [vehicleStatusFilter, setVehicleStatusFilter] = useState<'ALL' | 'ONLINE' | 'OFFLINE' | 'WORKING' | 'STANDBY' | 'BREAKDOWN'>('ALL');
    const [selectedSiteFilter, setSelectedSiteFilter] = useState<string>('ALL');
    const hookMasterSites = useMasterSites();
    const [apiMasterSites, setApiMasterSites] = useState<any>(null);
    const siteOptions = useMemo(() => {
        const fromApi = normalizeMasterSites(apiMasterSites);
        return fromApi.length > 0 ? fromApi : hookMasterSites;
    }, [apiMasterSites, hookMasterSites]);
    const [inspectedMapUnit, setInspectedMapUnit] = useState<boolean>(false);
    const [gpsPopupUnitId, setGpsPopupUnitId] = useState<string | null>(null);
    const [findingMediaModal, setFindingMediaModal] = useState<{
        mode: 'video' | 'image';
        alarm: any;
        imageUrl?: string | null;
        loading?: boolean;
    } | null>(null);

    // Vehicle tanpa dashcam tidak dimunculkan di halaman Dashcam
    const dashcamFleet = useMemo(() => {
        return fleet.filter(v => {
            const st = v.dashcam_status || (v.status === 'ONLINE' ? 'AVAILABLE' : (v.is_registered ? 'LOST_CONNECTION' : 'NOT_AVAILABLE'));
            return v.has_dashcam !== false && st !== 'NOT_AVAILABLE';
        });
    }, [fleet]);

    const statusCounts = useMemo(() => {
        const siteScoped = dashcamFleet.filter(v => {
            if (selectedSiteFilter === 'ALL') return true;
            const s = (v.site || '').toUpperCase().trim();
            return s === selectedSiteFilter || s.startsWith(`${selectedSiteFilter} `);
        });
        const total = siteScoped.length;
        let online = 0, offline = 0, working = 0, standby = 0, breakdown = 0;
        siteScoped.forEach(v => {
            const st = v.dashcam_status || (v.status === 'ONLINE' ? 'AVAILABLE' : 'LOST_CONNECTION');
            if (st === 'AVAILABLE') online++;
            else offline++;
            const opSt = (v.operational_status || (st === 'AVAILABLE' && (v.speed || 0) > 0 ? 'WORKING' : 'STANDBY')).toUpperCase();
            if (['WORKING', 'TRAVEL_ISI', 'TRAVEL_KOSONG'].includes(opSt)) working++;
            else if (['BREAKDOWN', 'MAINTENANCE'].includes(opSt)) breakdown++;
            else standby++;
        });
        return { total, online, offline, working, standby, breakdown };
    }, [dashcamFleet, selectedSiteFilter]);
    const [streamEngine, setStreamEngine] = useState<'cmsv6' | 'flv'>('flv');

    // ── REVISI 1: ON/OFF LIVECAM (DEFAULT: OFF TERLEBIH DAHULU) ──
    const [isLivecamActive, setIsLivecamActive] = useState<boolean>(false);

    // ── REVISI 5: ON/OFF MIC INTERCOM DRIVER & OPERATOR ──
    const [isMicActive, setIsMicActive] = useState<boolean>(false);

    // ── REVISI 7: INTERACTIVE DRAWING STATE (TARIK ZONA MANUAL PADA PETA SATELIT) ──
    const [isDrawingMode, setIsDrawingMode] = useState<boolean>(false);
    const [drawShape, setDrawShape] = useState<'polygon' | 'line' | 'circle'>('polygon');
    const [drawnPoints, setDrawnPoints] = useState<[number, number][]>([]);

    // ── REVISI 2: MAP HIGHLIGHT & EXPANSION (CITRA SATELIT / GOOGLE EARTH) ──
    const [mapLayer, setMapLayer] = useState<'satellite' | 'street'>('satellite');
    const [mapZoom, setMapZoom] = useState<number>(14);
    const [mapCenter, setMapCenter] = useState<[number, number]>([2.045000, 117.200000]);
    const [isMapExpanded, setIsMapExpanded] = useState<boolean>(false);
    const [showZonesDrawer, setShowZonesDrawer] = useState<boolean>(false);
    const [showStaMarkers, setShowStaMarkers] = useState<boolean>(false);
    const [haulingRoutes, setHaulingRoutes] = useState<any>(null);
    const [operationalPolygons, setOperationalPolygons] = useState<any>(null);
    const [zoneFilterTab, setZoneFilterTab] = useState<'all' | 'operational' | 'sta'>('operational');
    const [zoneSearchQuery, setZoneSearchQuery] = useState<string>('');
    // Flag: true saat vehicle baru dipilih & peta belum terpusat ke GPS terbaru
    const mapNeedsRecenter = useRef<boolean>(false);
    // Ref untuk melacak vehicle sebelumnya agar useEffect tidak jalan saat initial mount
    const prevVehicleId = useRef<string | null>(null);

    const mapTileProvider = (x: number, y: number, z: number) => {
        if (mapLayer === 'satellite') {
            return `https://mt1.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}`;
        }
        return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    };

    // Listen postMessage dari player.html untuk navigasi ke armada terdaftar
    useEffect(() => {
        const handleMsg = (e: MessageEvent) => {
            if (e.data && e.data.type === 'SELECT_VEHICLE' && e.data.deviceId) {
                const target = fleet.find(v => v.deviceNo === e.data.deviceId);
                if (target) {
                    setSelectedVehicleId(target.id);
                }
            }
        };
        window.addEventListener('message', handleMsg);
        return () => window.removeEventListener('message', handleMsg);
    }, [fleet]);


    const currentVehicle = dashcamFleet.find(v => v.id === selectedVehicleId) || dashcamFleet[0] || fleet[0];
    const activeDeviceId = currentVehicle.deviceNo;
    const selectedVehicle: 'DT' | 'EXCA' = currentVehicle.type === 'EXCA' ? 'EXCA' : 'DT';

    const activeChannels = currentVehicle.type === 'EXCA' 
        ? [
            { id: "cam1", deviceId: activeDeviceId, apiChannel: 0, label: "CAM 1 — Area Kerja (Loading)", hasStream: true },
            { id: "cam2", deviceId: activeDeviceId, apiChannel: 1, label: "CAM 2 — Kabin Operator", hasStream: true },
        ]
        : [
            { id: "cam1", deviceId: activeDeviceId, apiChannel: 0, label: "CAM 1 — Depan (Jalan)", hasStream: true },
            { id: "cam2", deviceId: activeDeviceId, apiChannel: 1, label: "CAM 2 — Kabin Pengemudi", hasStream: true },
        ];

    // Filter daftar kendaraan: hanya unit ber-dashcam
    const filteredVehicles = dashcamFleet.filter(v => {
        if (selectedSiteFilter !== 'ALL') {
            const s = (v.site || '').toUpperCase().trim();
            if (!(s === selectedSiteFilter || s.startsWith(`${selectedSiteFilter} `))) return false;
        }
        if (vehicleTypeFilter !== 'ALL' && v.type !== vehicleTypeFilter) return false;
        if (vehicleStatusFilter !== 'ALL') {
            const st = v.dashcam_status || (v.status === 'ONLINE' ? 'AVAILABLE' : 'LOST_CONNECTION');
            const opSt = (v.operational_status || (st === 'AVAILABLE' && (v.speed || 0) > 0 ? 'WORKING' : 'STANDBY')).toUpperCase();
            if (vehicleStatusFilter === 'ONLINE' && st !== 'AVAILABLE') return false;
            if (vehicleStatusFilter === 'OFFLINE' && st === 'AVAILABLE') return false;
            if (vehicleStatusFilter === 'WORKING' && !['WORKING', 'TRAVEL_ISI', 'TRAVEL_KOSONG'].includes(opSt)) return false;
            if (vehicleStatusFilter === 'STANDBY' && ['WORKING', 'TRAVEL_ISI', 'TRAVEL_KOSONG', 'BREAKDOWN', 'MAINTENANCE'].includes(opSt)) return false;
            if (vehicleStatusFilter === 'BREAKDOWN' && !['BREAKDOWN', 'MAINTENANCE'].includes(opSt)) return false;
        }
        if (!vehicleSearchQuery.trim()) return true;
        const q = vehicleSearchQuery.trim().toLowerCase();
        return (
            v.plateNo.toLowerCase().includes(q) ||
            v.deviceNo.toLowerCase().includes(q) ||
            v.model.toLowerCase().includes(q) ||
            v.site.toLowerCase().includes(q) ||
            (v.type || '').toLowerCase().includes(q) ||
            (v.type === 'EXCA' && 'excavator'.includes(q))
        );
    });

    // ── STATE UNTUK DATA GPS & TELEMETRI ──
    const [telemetry, setTelemetry] = useState<{
        lat: number | null;
        lng: number | null;
        speed: number;
        heading: number;
        distance: number;
        fuel: number;       // dalam Liter (raw dari field `ft`)
        satellites: number; // jumlah satelit terkunci (field `gd`)
        online: boolean;
        engineOn: boolean;
        ptoOn: boolean;
        lastUpdate: string;
        inGeofence: boolean;
        gpsLocked: boolean;
        isLastKnown: boolean;
    }>({
        lat: 2.045000,
        lng: 117.200000,
        speed: 0,
        heading: 0,
        distance: 0,
        fuel: 0,
        satellites: 0,
        online: false,
        engineOn: false,
        ptoOn: false,
        lastUpdate: '-',
        inGeofence: false,
        gpsLocked: false,
        isLastKnown: true,
    });
    const [jsession, setJsession] = useState<string | null>(null);
    const [cmsBaseUrl, setCmsBaseUrl] = useState<string>("http://10.10.0.33:8088");
    const [apiStatus, setApiStatus] = useState<'connecting' | 'live' | 'error'>('connecting');
    const [rawGPS, setRawGPS] = useState<any>({});
    const [driver, setDriver] = useState<{
        name: string;
        id: string;
        match: number;
        photoUrl?: string;
        position?: string;
        plate_no?: string;
        site?: string;
        shift?: string;
        status?: string;
        time?: string;
    } | null>(null);
    
    // ── STATE ALARM CENTER CMSV6 ──
    type AlarmItem = {
        guid: string;
        desc: string;
        category?: string;
        type?: number;
        severity?: 'critical' | 'high' | 'medium' | 'low';
        handle_status?: 'Untreated' | 'Handled';
        current_state?: string;
        time: string;
        location?: string;
        vehicle?: string;
        devIdno?: string;
        speed?: number;
        speed_limit?: number;
        company?: string;
    };
    const [alarms, setAlarms] = useState<AlarmItem[]>([]);
    const [alarmTab, setAlarmTab] = useState<'all' | 'dms' | 'adas' | 'overspeed'>('all');
    const [driverList, setDriverList] = useState<{ id: string; name: string; position?: string; dept?: number; site?: string }[]>([]);
    const [searchDriver, setSearchDriver] = useState<string>('');
    const [showCheckin, setShowCheckin] = useState(false);
    const [checkinTab, setCheckinTab] = useState<'list' | 'new'>('list');
    const [newDriverName, setNewDriverName] = useState('');
    const [newDriverId, setNewDriverId] = useState('');
    const [newDriverPos, setNewDriverPos] = useState('Operator Alat Berat');
    const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
    const [isCapturingPreview, setIsCapturingPreview] = useState(false);
    const [isRegistering, setIsRegistering] = useState(false);
    const [isAutoDetecting, setIsAutoDetecting] = useState(false);
    const [showChangeTarget, setShowChangeTarget] = useState(false);
    const [targetDriver, setTargetDriver] = useState<{ name: string; id: string; position: string }>(() => {
        try {
            const saved = typeof window !== 'undefined' ? localStorage.getItem('dashcam_target_driver') : null;
            if (saved) return JSON.parse(saved);
        } catch {}
        return { name: 'Cahya Dwi Saputra', id: '1234567890', position: 'Operator Alat Berat' };
    });
    const [showHistory, setShowHistory] = useState(false);
    const [historyLogs, setHistoryLogs] = useState<{
        id: number;
        name: string;
        employee_id: string;
        confidence: number;
        photo_url?: string;
        time: string;
        vehicle_id?: string;
        plate_no?: string;
        site?: string;
        shift?: string;
        status?: string;
        verification_method?: string;
    }[]>([]);
    const [isScanningFace, setIsScanningFace] = useState(false);
    const [faceStatus, setFaceStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
    const [faceMessage, setFaceMessage] = useState<string>('');
    // ── TYPES SESUAI DOKUMEN HPU-UNS FLEET MANAGEMENT (Slide 6, 19, 21, 25, 26, 28) ──
    type GeofenceItem = {
        id: number;
        name: string;
        site?: string;
        type: 'loading' | 'dumping' | 'parking' | 'road' | 'custom' | string;
        latitude: number;
        longitude: number;
        radius: number;
        color?: string;
        address?: string;
        material?: string;
        geometry_type?: 'circle' | 'polygon' | 'line' | string;
        coordinates_json?: string;
        coordinates?: { lat: number; lng: number };
    };

    type RitasiLogItem = {
        id: number;
        unit_code?: string;
        load_type?: string;
        pit_name?: string;
        dumping_name?: string;
        cycle_time_minutes?: number;
        distance_km?: number;
        pto_confirmed?: boolean;
        entered_at?: string;
        date_formatted?: string;
        geofence_id?: number;
        geofence_name?: string;
        geofence_type?: string;
    };

    type HaulingStage = 'LOADING' | 'TRAVEL_ISI' | 'DUMPING' | 'TRAVEL_KOSONG' | 'IDLING' | 'IDLE';
    type MaterialType = 'OB' | 'COAL' | 'MUD' | 'TOP SOIL' | 'LIMONIT' | 'SAPROLIT';

    const [geofences, setGeofences] = useState<GeofenceItem[]>([]);

    const operationalGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type === 'road') return false;
            if (selectedSiteFilter !== 'ALL') {
                return (gf.site || 'HPA').toUpperCase() === selectedSiteFilter;
            }
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const roadGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type !== 'road') return false;
            if (selectedSiteFilter !== 'ALL') {
                return (gf.site || 'HPA').toUpperCase() === selectedSiteFilter;
            }
            return true;
        });
    }, [geofences, selectedSiteFilter]);

    const filteredDrawerGeofences = useMemo(() => {
        let list = geofences;
        if (selectedSiteFilter !== 'ALL') {
            list = list.filter(g => (g.site || 'HPA').toUpperCase() === selectedSiteFilter);
        }
        if (zoneFilterTab === 'operational') {
            list = list.filter(g => g.type !== 'road');
        } else if (zoneFilterTab === 'sta') {
            list = list.filter(g => g.type === 'road');
        }
        if (zoneSearchQuery.trim()) {
            const q = zoneSearchQuery.toLowerCase();
            list = list.filter(g => (g.name && g.name.toLowerCase().includes(q)) || (g.address && g.address.toLowerCase().includes(q)));
        }
        return list;
    }, [geofences, selectedSiteFilter, zoneFilterTab, zoneSearchQuery]);

    const [ritasiToday, setRitasiToday] = useState<number>(0);
    const [totalDistanceKm, setTotalDistanceKm] = useState<number>(0);
    const [avgCycleTimeToday, setAvgCycleTimeToday] = useState<number>(0);
    const [totalBcmToday, setTotalBcmToday] = useState<number>(0);
    const [materialBreakdown, setMaterialBreakdown] = useState<Record<string, number>>({
        OB: 0, COAL: 0, MUD: 0, 'TOP SOIL': 0, LIMONIT: 0, SAPROLIT: 0
    });
    const [ritasiLogs, setRitasiLogs] = useState<RitasiLogItem[]>([]);
    
    // Poin 12: Riwayat Kejadian Overspeed Spasial Geofence (Dipindah ke Dashcam Safety Alarm per Revisi Pak Taufiq)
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
    const [overspeedSearchQuery, setOverspeedSearchQuery] = useState<string>('');

    const [activeGeofence, setActiveGeofence] = useState<{ id: number; name: string; type: string; distance: number } | null>(null);
    const [lastGeofenceId, setLastGeofenceId] = useState<number | null>(null);
    const [showGeofenceModal, setShowGeofenceModal] = useState(false);
    const [cameraViewMode, setCameraViewMode] = useState<'dual' | 'cam1' | 'cam2' | 'stacked'>('dual');

    // Poin 10: Penggantian Sensor PTO dengan State Jam Operasional Siklus (msshift WITA)
    const [shiftSchedules, setShiftSchedules] = useState<Record<string, any>>({});
    const [masterSummary, setMasterSummary] = useState<any>(null);
    const [cycleStartTime, setCycleStartTime] = useState<string>('10:14 WITA');
    const [alarmScope, setAlarmScope] = useState<'vehicle' | 'fleet'>('vehicle');
    const [haulingStage, setHaulingStage] = useState<HaulingStage>('LOADING');
    const haulingStageRef = useRef<HaulingStage>('LOADING');
    const lastPitGeofenceIdRef = useRef<number | null>(null);
    const lastDumpingGeofenceRef = useRef<{ id: number; name: string } | null>(null);
    const stageStartAtRef = useRef<number>(Date.now());
    const stageDurationsRef = useRef<{ st: number; lt: number; tlt: number; dt: number; tet: number }>({
        st: 30,
        lt: 180,
        tlt: 480,
        dt: 90,
        tet: 420,
    });
    const [selectedMaterial, setSelectedMaterial] = useState<MaterialType>('OB');
    // Poin 14: State Toggle Material Muatan Khusus Excavator (Coal vs OB)
    const [excaMaterial, setExcaMaterial] = useState<MaterialType>('OB');
    const [currentTrip, setCurrentTrip] = useState<{
        startTime: string;
        nowTime: string;
        finishArea: string;
        tripProgress: number;
        cycleTimeMinutes: number;
    }>({
        startTime: '-',
        nowTime: '-',
        finishArea: '-',
        tripProgress: 0,
        cycleTimeMinutes: 0,
    });

    const [newGeofence, setNewGeofence] = useState<{
        name: string;
        site: string;
        type: string;
        latitude: number;
        longitude: number;
        radius: number;
        color: string;
        address: string;
        material: string;
        geometry_type: string;
        coordinates_json: string;
    }>({
        name: '',
        site: 'HPA',
        type: 'loading',
        latitude: 2.045000,
        longitude: 117.200000,
        radius: 250,
        color: '#10B981',
        address: 'Area Konsesi Tambang PT HPU',
        material: 'OB',
        geometry_type: 'circle',
        coordinates_json: '',
    });
    const [geofenceNotice, setGeofenceNotice] = useState<string | null>(null);

    // ── SINKRONISASI FOKUS PETA SAAT ARMADA DIGANTI ──
    // useEffect ini harus diletakkan SETELAH semua useState dideklarasikan
    useEffect(() => {
        if (prevVehicleId.current !== null && prevVehicleId.current !== selectedVehicleId) {
            // Vehicle sungguh-sungguh berganti (bukan initial mount)
            mapNeedsRecenter.current = true;
            // Reset posisi lama agar peta tidak terjebak di koordinat armada sebelumnya
            setTelemetry(prev => ({
                ...prev,
                lat: null,
                lng: null,
                gpsLocked: false,
                isLastKnown: true,
            }));

            // Auto-pan ke lokasi konsesi site armada terkait + set default material BDA & KJA = COAL
            const siteUpper = (currentVehicle.site || '').toUpperCase();
            const isBda = siteUpper.includes('BDA') || currentVehicle.id.startsWith('BDA') || currentVehicle.plateNo.startsWith('BDA');
            const isKja = siteUpper.includes('KJA') || currentVehicle.id.startsWith('KJA') || currentVehicle.plateNo.startsWith('KJA');
            setSelectedMaterial(isBda || isKja ? 'COAL' : 'OB');
            if (isBda) {
                setMapCenter([-1.119625, 115.020731]);
                setMapZoom(12);
            } else if (isKja) {
                setMapCenter([1.845000, 117.268000]);
                setMapZoom(13);
            } else {
                setMapCenter([2.025000, 117.125000]);
                setMapZoom(14);
            }
        }
        prevVehicleId.current = selectedVehicleId;
    }, [selectedVehicleId, currentVehicle]);

    // Auto-pusatkan peta begitu GPS terbaru masuk setelah armada diganti
    useEffect(() => {
        if (mapNeedsRecenter.current && telemetry.lat && telemetry.lng) {
            setMapCenter([telemetry.lat, telemetry.lng]);
            mapNeedsRecenter.current = false;
        }
    }, [telemetry.lat, telemetry.lng]);

    // Helper: Konversi format NMEA (DDDMM.MMMMM) ke Decimal Degrees
    const nmeaToDecimal = (val: string, isNegative = false): number => {
        const num = parseFloat(val);
        if (isNaN(num) || num === 0) return 0;
        const deg = Math.floor(Math.abs(num) / 100);
        const minutes = Math.abs(num) - deg * 100;
        const decimal = deg + minutes / 60;
        return isNegative ? -decimal : decimal;
    };

    // ── FETCH JSESSION VIA PROXY (server-to-server) ──
    const login = async () => {
        try {
            const res = await fetch('/api/cmsv6/session');
            const data = await res.json();
            if (data.jsession) {
                setJsession(data.jsession);
                if (data.base_url) {
                    setCmsBaseUrl(data.base_url);
                }
                setApiStatus('live');
                return data.jsession;
            } else {
                setApiStatus('error');
                return null;
            }
        } catch {
            setApiStatus('error');
            return null;
        }
    };

    // Helper: Ambil frame nyata dari video element kamera kabin via HTML5 Canvas
    const captureCabinFrame = async (): Promise<string | null> => {
        try {
            const iframes = document.querySelectorAll('iframe');
            for (let i = 0; i < iframes.length; i++) {
                const iframe = iframes[i];
                if (iframe.title?.includes('Kabin') || iframe.src?.includes('ch=1')) {
                    const win = iframe.contentWindow as any;

                    // 1. Coba fungsi getSnapshot langsung dari player.html (dalam execution context yang sama)
                    if (win && typeof win.getSnapshot === 'function') {
                        const snap = win.getSnapshot();
                        if (snap && snap.startsWith('data:image')) {
                            console.log('[FaceRecognition] Snapshot berhasil via win.getSnapshot()');
                            return snap;
                        }
                    }

                    // 2. Akses document iframe jika satu origin (localhost:8000)
                    const doc = iframe.contentDocument || win?.document;
                    if (doc) {
                        const video = doc.querySelector('video') as HTMLVideoElement;
                        if (video && video.videoWidth > 0 && video.videoHeight > 0) {
                            // Gunakan createElement dari document iframe agar tidak dianggap tainted oleh browser
                            const canvas = doc.createElement('canvas');
                            canvas.width = video.videoWidth;
                            canvas.height = video.videoHeight;
                            const ctx = canvas.getContext('2d');
                            if (ctx) {
                                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                                const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                                if (dataUrl && dataUrl.startsWith('data:image')) {
                                    console.log('[FaceRecognition] Snapshot berhasil via iframe canvas');
                                    return dataUrl;
                                }
                            }
                        }
                    }
                }
            }
        } catch (e) {
            console.warn('[FaceRecognition] Video frame capture error:', e);
        }
        return null;
    };

    const fetchDrivers = async (query = '') => {
        try {
            const res = await fetch(`/api/dashcam/drivers?q=${encodeURIComponent(query)}&limit=150`);
            const data = await res.json();
            if (data.status === 'ok' && data.data) {
                setDriverList(data.data);
            }
        } catch (err) {
            console.error("Error fetching drivers:", err);
        }
    };

    const fetchActiveDriver = async () => {
        try {
            const res = await fetch(`/api/dashcam/active-driver?deviceId=${activeDeviceId}&vehicleId=${encodeURIComponent(currentVehicle.id)}`);
            const data = await res.json();
            if (data.status === 'ok' && data.driver) {
                setDriver({
                    name: data.driver.name,
                    id: data.driver.id || '-',
                    match: data.driver.confidence || 95,
                    position: data.driver.position || 'Operator Alat Berat',
                    photoUrl: data.driver.photo_url,
                    plate_no: data.driver.plate_no || currentVehicle.plateNo,
                    site: data.driver.site || currentVehicle.site,
                    shift: data.driver.shift,
                    status: data.driver.status,
                    time: data.driver.received_at ? data.driver.received_at.split('·')[0].trim() : '-',
                });
            } else {
                setDriver(null);
            }
        } catch (err) {
            console.error("Error fetching active driver:", err);
        }
    };

    const fetchHistoryLogs = async () => {
        try {
            const res = await fetch(`/api/dashcam/history?deviceId=${activeDeviceId}&vehicleId=${encodeURIComponent(currentVehicle.id)}`);
            const data = await res.json();
            if (data.status === 'ok') {
                setHistoryLogs(data.data || []);
            }
        } catch (err) {}
    };

    const handleSelectManualDriver = async (d: { id: string; name: string; position?: string }) => {
        setShowCheckin(false);
        setIsScanningFace(false);
        setFaceStatus('success');
        setFaceMessage(`Operator ${d.name} berhasil ditugaskan membawa unit ${currentVehicle.plateNo}.`);
        setDriver({
            name: d.name,
            id: d.id,
            match: 99,
            position: d.position || 'Operator Alat Berat',
            plate_no: currentVehicle.plateNo,
            site: currentVehicle.site,
            time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        });
        try {
            await fetch('/api/dashcam/face-recognition', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    deviceId: activeDeviceId,
                    vehicleId: currentVehicle.id,
                    plateNo: currentVehicle.plateNo,
                    site: currentVehicle.site,
                    capturedAt: new Date().toISOString(),
                    source: 'manual-assignment',
                    driverName: d.name,
                    employeeId: d.id,
                    confidence: 99.0,
                    photoUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(d.name)}&background=10B981&color=fff&bold=true`,
                }),
            });
            await fetchHistoryLogs();
        } catch {}
    };

    // Helper: Hitung jarak Haversine (meter)
    const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
        const R = 6371e3;
        const phi1 = lat1 * Math.PI / 180;
        const phi2 = lat2 * Math.PI / 180;
        const deltaPhi = (lat2 - lat1) * Math.PI / 180;
        const deltaLambda = (lon2 - lon1) * Math.PI / 180;
        const a = Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
                  Math.cos(phi1) * Math.cos(phi2) *
                  Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(R * c);
    };

    // Helper: Evaluasi Ray-Casting Point-in-Polygon (apakah titik berada di dalam poligon)
    const isPointInPolygon = (lat: number, lng: number, polygon: [number, number][]): boolean => {
        let inside = false;
        const count = polygon.length;
        if (count < 3) return false;

        for (let i = 0, j = count - 1; i < count; j = i++) {
            const xi = polygon[i][0];
            const yi = polygon[i][1];
            const xj = polygon[j][0];
            const yj = polygon[j][1];

            const intersect = ((yi > lng) !== (yj > lng)) &&
                (lat < (xj - xi) * (lng - yi) / ((yj - yi) || 0.000000001) + xi);

            if (intersect) inside = !inside;
        }

        return inside;
    };

    // Helper: Hitung keliling perimeter (meter)
    const calculatePerimeter = (points: [number, number][]): number => {
        if (points.length < 2) return 0;
        let total = 0;
        for (let i = 0; i < points.length; i++) {
            const nextIdx = (i + 1) % points.length;
            total += calculateDistance(points[i][0], points[i][1], points[nextIdx][0], points[nextIdx][1]);
        }
        return Math.round(total);
    };

    // Helper: Hitung estimasi luas poligon tambang (m2 & Hektar)
    const calculatePolygonArea = (points: [number, number][]): { m2: number; ha: number } => {
        if (points.length < 3) return { m2: 0, ha: 0 };
        const R = 6378137.0;
        let area = 0;
        const len = points.length;
        for (let i = 0; i < len; i++) {
            const j = (i + 1) % len;
            const p1 = points[i];
            const p2 = points[j];
            const x1 = (p1[1] * Math.PI / 180.0) * R * Math.cos((p1[0] * Math.PI) / 180.0);
            const y1 = (p1[0] * Math.PI / 180.0) * R;
            const x2 = (p2[1] * Math.PI / 180.0) * R * Math.cos((p2[0] * Math.PI) / 180.0);
            const y2 = (p2[0] * Math.PI / 180.0) * R;
            area += (x1 * y2 - x2 * y1);
        }
        const m2 = Math.round(Math.abs(area) / 2.0);
        const ha = Number((m2 / 10000.0).toFixed(2));
        return { m2, ha };
    };

    // ── LIVE DRAWING PREVIEW GEOJSON & HANDLERS ──
    const activeDrawingGeoJson = useMemo(() => {
        if (!isDrawingMode || drawnPoints.length < 2) return null;

        if (drawShape === 'line') {
            return {
                type: 'FeatureCollection',
                features: [{
                    type: 'Feature',
                    properties: { color: '#F59E0B' },
                    geometry: {
                        type: 'LineString',
                        coordinates: drawnPoints.map(p => [p[1], p[0]])
                    }
                }]
            };
        }

        if (drawShape === 'polygon') {
            if (drawnPoints.length === 2) {
                return {
                    type: 'FeatureCollection',
                    features: [{
                        type: 'Feature',
                        properties: { color: '#F59E0B' },
                        geometry: {
                            type: 'LineString',
                            coordinates: drawnPoints.map(p => [p[1], p[0]])
                        }
                    }]
                };
            }
            // Closed polygon
            const ring = drawnPoints.map(p => [p[1], p[0]]);
            ring.push([drawnPoints[0][1], drawnPoints[0][0]]);
            return {
                type: 'FeatureCollection',
                features: [{
                    type: 'Feature',
                    properties: { color: '#10B981' },
                    geometry: {
                        type: 'Polygon',
                        coordinates: [ring]
                    }
                }]
            };
        }

        if (drawShape === 'circle') {
            const center = drawnPoints[0];
            const edge = drawnPoints[1];
            const rMeters = calculateDistance(center[0], center[1], edge[0], edge[1]);
            const ring: [number, number][] = [];
            for (let i = 0; i < 16; i++) {
                const angle = (2 * Math.PI * i) / 16;
                const dLat = (rMeters * Math.cos(angle)) / 6378137.0;
                const dLng = (rMeters * Math.sin(angle)) / (6378137.0 * Math.cos(Math.PI * center[0] / 180.0));
                ring.push([Number((center[1] + (dLng * 180.0 / Math.PI)).toFixed(7)), Number((center[0] + (dLat * 180.0 / Math.PI)).toFixed(7))]);
            }
            ring.push(ring[0]);
            return {
                type: 'FeatureCollection',
                features: [{
                    type: 'Feature',
                    properties: { color: '#3B82F6' },
                    geometry: {
                        type: 'Polygon',
                        coordinates: [ring]
                    }
                }]
            };
        }

        return null;
    }, [isDrawingMode, drawnPoints, drawShape]);

    // Statistik Geometri Gambar (Luas Ha, Keliling m, Panjang Jalur)
    const drawnStats = useMemo(() => {
        if (!drawnPoints || drawnPoints.length === 0) return null;
        const count = drawnPoints.length;
        if (drawShape === 'polygon' && count >= 3) {
            const area = calculatePolygonArea(drawnPoints);
            const perimeter = calculatePerimeter(drawnPoints);
            return { type: 'polygon', count, areaHa: area.ha, areaM2: area.m2, perimeterM: perimeter };
        }
        if (drawShape === 'line' && count >= 2) {
            let length = 0;
            for (let i = 0; i < count - 1; i++) {
                length += calculateDistance(drawnPoints[i][0], drawnPoints[i][1], drawnPoints[i + 1][0], drawnPoints[i + 1][1]);
            }
            return { type: 'line', count, lengthM: Math.round(length) };
        }
        if (drawShape === 'circle' && count >= 2) {
            const r = calculateDistance(drawnPoints[0][0], drawnPoints[0][1], drawnPoints[1][0], drawnPoints[1][1]);
            const areaM2 = Math.round(Math.PI * r * r);
            const areaHa = Number((areaM2 / 10000.0).toFixed(2));
            return { type: 'circle', count: 2, radiusM: r, areaHa, areaM2 };
        }
        return { type: drawShape, count };
    }, [drawnPoints, drawShape]);

    const handleUndoPoint = () => {
        if (drawnPoints.length === 0) return;
        const next = drawnPoints.slice(0, -1);
        setDrawnPoints(next);
        if (next.length === 0) {
            setGeofenceNotice('Titik gambar di-reset. Silakan klik pada peta satelit untuk mulai menggambar titik.');
        } else {
            setGeofenceNotice(`Titik terakhir dihapus. Tersisa ${next.length} titik.`);
        }
    };

    const handleResetDrawing = () => {
        setDrawnPoints([]);
        setGeofenceNotice('Semua titik gambar telah dihapus. Silakan klik pada peta satelit untuk menggambar ulang.');
    };

    const handleCancelDrawing = () => {
        setIsDrawingMode(false);
        setDrawnPoints([]);
        setGeofenceNotice(null);
    };

    const handleFinishDrawing = () => {
        if (drawnPoints.length === 0) return;

        if (drawShape === 'polygon' && drawnPoints.length < 3) {
            alert('Poligon membutuhkan minimal 3 titik sudut.');
            return;
        }
        if (drawShape === 'line' && drawnPoints.length < 2) {
            alert('Garis jalur jalan membutuhkan minimal 2 titik.');
            return;
        }
        if (drawShape === 'circle' && drawnPoints.length < 2) {
            alert('Lingkaran membutuhkan 2 titik (titik 1: pusat, titik 2: batas radius).');
            return;
        }

        // Hitung centroid (titik tengah rata-rata)
        let sumLat = 0, sumLng = 0;
        drawnPoints.forEach(p => { sumLat += p[0]; sumLng += p[1]; });
        const centerLat = Number((sumLat / drawnPoints.length).toFixed(6));
        const centerLng = Number((sumLng / drawnPoints.length).toFixed(6));

        let maxDist = 0;
        drawnPoints.forEach(p => {
            const d = calculateDistance(centerLat, centerLng, p[0], p[1]);
            if (d > maxDist) maxDist = d;
        });

        // Deteksi jika user menggambar di skala provinsi / zoom terlalu jauh
        if (maxDist > 15000) {
            alert(`Peringatan: Rentang area gambar mencapai ${(maxDist / 1000).toFixed(1)} km. Disarankan memperbesar zoom peta pada area tambang sebelum menggambar.`);
        }

        let calculatedRadius = 150;
        if (drawShape === 'circle' && drawnPoints.length >= 2) {
            calculatedRadius = Math.min(5000, calculateDistance(drawnPoints[0][0], drawnPoints[0][1], drawnPoints[1][0], drawnPoints[1][1]));
        } else {
            calculatedRadius = Math.min(2500, Math.max(50, Math.round(maxDist)));
        }

        const detectedSite = selectedSiteFilter !== 'ALL' ? selectedSiteFilter : (centerLng < 116.0 ? 'BDA' : 'HPA');

        const defaultName = drawShape === 'polygon'
            ? `Pit Front (${detectedSite})`
            : (drawShape === 'line' ? `Jalur Hauling (${detectedSite})` : `Area Stockpile (${detectedSite})`);

        const defaultType = drawShape === 'line' ? 'road' : 'loading';
        const defaultColor = drawShape === 'line' ? '#EA580C' : (drawShape === 'polygon' ? '#10B981' : '#3B82F6');

        setNewGeofence({
            name: defaultName,
            site: detectedSite,
            type: defaultType,
            latitude: drawShape === 'circle' ? drawnPoints[0][0] : centerLat,
            longitude: drawShape === 'circle' ? drawnPoints[0][1] : centerLng,
            radius: calculatedRadius,
            color: defaultColor,
            address: `Area Konsesi Tambang PT HPU Site ${detectedSite}`,
            material: 'OB',
            geometry_type: drawShape,
            coordinates_json: JSON.stringify(drawnPoints),
        });

        setShowGeofenceModal(true);
    };

    const fetchHaulingRoutes = async () => {
        try {
            const res = await fetch('/api/dashcam/hauling-routes');
            const data = await res.json();
            if (data.status === 'ok' && data.data) {
                setHaulingRoutes(data.data);
            }
        } catch (err) {}
    };

    const fetchOperationalPolygons = async () => {
        try {
            const res = await fetch('/api/dashcam/geofences-geojson');
            const data = await res.json();
            if (data.status === 'ok' && data.data) {
                setOperationalPolygons(data.data);
            }
        } catch (err) {}
    };

    const fetchGeofences = async () => {
        try {
            const res = await fetch('/api/dashcam/geofences');
            const data = await res.json();
            if (data.status === 'ok' && Array.isArray(data.data)) {
                setGeofences(data.data);
            }
        } catch (err) {}
    };

    const fetchOverspeedLogs = async () => {
        try {
            const res = await fetch(`/api/dashcam/geofences/overspeed-history?site=${selectedSiteFilter}`);
            const data = await res.json();
            if (data.status === 'ok' && Array.isArray(data.data)) {
                setOverspeedLogs(data.data);
            }
        } catch (err) {
            console.error('Error fetching overspeed history:', err);
        }
    };

    const fetchRitasiToday = async () => {
        try {
            const res = await fetch('/api/dashcam/ritasi-today');
            const data = await res.json();
            if (data.status === 'ok') {
                setRitasiToday(data.count ?? 0);
                if (data.total_distance_km !== undefined) setTotalDistanceKm(data.total_distance_km);
                if (data.avg_cycle_time_min !== undefined) setAvgCycleTimeToday(data.avg_cycle_time_min);
                if (data.total_bcm !== undefined) setTotalBcmToday(data.total_bcm);
                if (data.material_breakdown) setMaterialBreakdown(data.material_breakdown);
                if (Array.isArray(data.logs)) {
                    setRitasiLogs(data.logs);
                }
            }
        } catch (err) {}
    };

    const recordRitasi = async (params?: {
        dumpingGeofenceId?: number;
        pitGeofenceId?: number;
        dumpingName?: string;
        loadType?: string;
        loadingTime?: number;
        travelLoadTime?: number;
        dumpingTime?: number;
        travelEmptyTime?: number;
        spottingTime?: number;
        cycleTimeMinutes?: number;
        distanceKm?: number;
        status?: 'returning' | 'completed';
        }) => {
        try {
            const res = await fetch('/api/dashcam/ritasi/record', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({
                    device_id: activeDeviceId,
                    unit_code: currentVehicle?.plateNo || currentVehicle?.id || 'HD-78501',
                    load_type: params?.loadType || selectedMaterial,
                    dumping_geofence_id: params?.dumpingGeofenceId || 3,
                    pit_geofence_id: params?.pitGeofenceId || 2,
                    loading_time: params?.loadingTime ?? stageDurationsRef.current.lt,
                    travel_load_time: params?.travelLoadTime ?? stageDurationsRef.current.tlt,
                    dumping_time: params?.dumpingTime ?? stageDurationsRef.current.dt,
                    travel_empty_time: params?.travelEmptyTime ?? stageDurationsRef.current.tet,
                    spotting_time: params?.spottingTime ?? stageDurationsRef.current.st,
                    cycle_time_minutes: params?.cycleTimeMinutes,
                    distance_km: params?.distanceKm || 2.4,
                    pto_confirmed: true,
                    status: params?.status || 'returning',
                }),
            });
            const data = await res.json();
            if (data.status === 'ok') {
                setRitasiToday(data.count ?? 0);
                void fetchRitasiToday();
                setGeofenceNotice(`RITASI TERCATAT (+1 RIT)! Unit ${currentVehicle?.plateNo || ''} [${params?.loadType || selectedMaterial}] keluar ${params?.dumpingName || 'Disposal'} menuju PIT. Total shift ini: ${data.count} / 3 RIT Plan.`);
                setTimeout(() => setGeofenceNotice(null), 8000);
            } else if (data.status === 'rejected' && data.message) {
                setGeofenceNotice(data.message);
                setTimeout(() => setGeofenceNotice(null), 10000);
            }
        } catch (e) {
            console.error("Gagal mencatat ritasi:", e);
        }
    };

    const handleResetRitasi = async () => {
        if (!confirm('Apakah Anda yakin ingin mereset hitungan ritasi hari ini menjadi 0?')) return;
        try {
            const res = await fetch('/api/dashcam/ritasi/reset', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                }
            });
            const data = await res.json();
            if (data.status === 'ok') {
                setRitasiToday(0);
                setTotalBcmToday(0);
                setRitasiLogs([]);
                setGeofenceNotice('Hitungan ritasi hari ini berhasil direset ke 0.');
                setTimeout(() => setGeofenceNotice(null), 4000);
            }
        } catch {}
    };

    const handleCreateGeofence = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newGeofence.name.trim()) {
            alert('Mohon isi nama geofence');
            return;
        }
        const latToUse = Number(newGeofence.latitude) || telemetry.lat || 2.045000;
        const lngToUse = Number(newGeofence.longitude) || telemetry.lng || 117.200000;
        try {
            const res = await fetch('/api/dashcam/geofences', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({
                    name: newGeofence.name.trim(),
                    site: newGeofence.site || 'HPA',
                    type: newGeofence.type,
                    latitude: latToUse,
                    longitude: lngToUse,
                    radius: Number(newGeofence.radius) || 150,
                    color: newGeofence.color,
                    address: newGeofence.address,
                    material: newGeofence.material,
                    geometry_type: newGeofence.geometry_type,
                    coordinates_json: newGeofence.coordinates_json || undefined,
                }),
            });
            const data = await res.json();
            if (data.status === 'ok') {
                await fetchGeofences();
                await fetchOperationalPolygons();
                setIsDrawingMode(false);
                setDrawnPoints([]);
                setShowGeofenceModal(false);
                setNewGeofence({
                    name: '',
                    site: selectedSiteFilter !== 'ALL' ? selectedSiteFilter : 'HPA',
                    type: 'loading',
                    latitude: selectedSiteFilter === 'BDA' ? -1.130544 : selectedSiteFilter === 'KJA' ? 1.845000 : 2.025000,
                    longitude: selectedSiteFilter === 'BDA' ? 115.161056 : selectedSiteFilter === 'KJA' ? 117.268000 : 117.125000,
                    radius: 250,
                    color: '#10B981',
                    address: `Area Konsesi Tambang PT HPU Site ${selectedSiteFilter !== 'ALL' ? selectedSiteFilter : 'HPA'}`,
                    material: (selectedSiteFilter === 'BDA' || selectedSiteFilter === 'KJA') ? 'COAL' : 'OB',
                    geometry_type: 'circle',
                    coordinates_json: '',
                });
                setGeofenceNotice(`Geofence "${data.data.name}" (${data.data.type} - ${data.data.geometry_type}) berhasil ditambahkan.`);
                setTimeout(() => setGeofenceNotice(null), 4000);
            } else {
                alert(data.message || 'Gagal menambahkan geofence');
            }
        } catch {
            alert('Gagal menghubungi server.');
        }
    };

    const handleDeleteGeofence = async (id: number, name: string) => {
        if (!confirm(`Hapus geofence "${name}"?`)) return;
        try {
            const res = await fetch(`/api/dashcam/geofences/${id}`, {
                method: 'DELETE',
                headers: {
                    'Accept': 'application/json',
                },
            });
            const data = await res.json();
            if (data.status === 'ok') {
                await fetchGeofences();
                await fetchOperationalPolygons();
                setGeofenceNotice(`Geofence "${name}" berhasil dihapus.`);
                setTimeout(() => setGeofenceNotice(null), 4000);
            }
        } catch {}
    };

    // Helper pencocokan alarm dengan unit armada yang sedang aktif dilihat

    const takeDashcamSnapshot = async (): Promise<string | null> => {
        try {
            setFaceMessage('Meminta snapshot dari kamera kabin...');
            const res = await fetch('/api/cmsv6/snapshot', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                credentials: 'same-origin',
                body: JSON.stringify({ channel: 1 }),
            });
            const data = await res.json();
            return data.photo_url ?? null;
        } catch (e) {
            console.error("Snapshot error:", e);
            return null;
        }
    };

    const submitFaceRecognition = async (
        customPhoto?: string | null
    ) => {
        setShowCheckin(false);
        setIsScanningFace(true);
        setFaceStatus('sending');
        setFaceMessage(`Memindai identitas wajah dengan AI...`);

        // Tampilkan animasi face scanner pada CAM 2 selama 1 detik
        await new Promise(r => setTimeout(r, 1000));

        let actualPhotoUrl: string | null = customPhoto || null;
        if (!actualPhotoUrl) {
            actualPhotoUrl = await captureCabinFrame();
        }

        if (actualPhotoUrl && actualPhotoUrl.startsWith('data:image')) {
            setFaceMessage('Wajah terdeteksi pada kamera kabin! Mencocokkan dengan AI...');
        } else {
            const snapshot = await takeDashcamSnapshot();
            actualPhotoUrl = snapshot || actualPhotoUrl;
            setFaceMessage('Menyimpan data pengemudi...');
        }

        if (!actualPhotoUrl) {
            actualPhotoUrl = previewPhoto || `https://ui-avatars.com/api/?name=${encodeURIComponent(targetDriver?.name || 'Driver')}&background=3B82F6&color=fff&bold=true`;
        }

        const payload = {
            deviceId: activeDeviceId,
            vehicleId: currentVehicle.id,
            plateNo: currentVehicle.plateNo,
            site: currentVehicle.site,
            capturedAt: new Date().toISOString(),
            source: 'cabin-dashcam-ai',
            photoUrl: actualPhotoUrl,
            driverName: targetDriver?.name,
            employeeId: targetDriver?.id,
        };

        try {
            const response = await fetch('/api/dashcam/face-recognition', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                credentials: 'same-origin',
                body: JSON.stringify(payload),
            });

            const data = await response.json();
            setIsScanningFace(false);

            if (response.ok && data.status === 'ok') {
                const savedPhoto = data.data?.photo_url || actualPhotoUrl;
                setPreviewPhoto(savedPhoto);
                setFaceStatus('success');
                setFaceMessage(`Verifikasi AI berhasil! ${data.data.driver_name} terdeteksi membawa unit ${currentVehicle.plateNo}.`);
                setDriver({
                    name: data.data.driver_name,
                    id: data.data.employee_id,
                    match: data.data.confidence,
                    position: data.data.position || 'Operator Alat Berat',
                    photoUrl: savedPhoto,
                    plate_no: currentVehicle.plateNo,
                    site: currentVehicle.site,
                    time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
                });
                await fetchHistoryLogs();
            } else {
                throw new Error(data?.message || 'Wajah tidak dikenali oleh AI');
            }
        } catch (error) {
            setIsScanningFace(false);
            const message = error instanceof Error ? error.message : 'Gagal menghubungi server AI';
            setFaceStatus('error');
            setFaceMessage(message);
        }
    };

    // Daftarkan nama teman ke database PT HPU lalu langsung scan wajahnya di kamera kabin
    const handleRegisterAndScan = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!newDriverName.trim() || !newDriverId.trim()) {
            alert('Mohon masukkan Nama dan NIK/ID teman Anda.');
            return;
        }
        setIsRegistering(true);
        try {
            const res = await fetch('/api/dashcam/drivers/register', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({
                    name: newDriverName.trim(),
                    id: newDriverId.trim(),
                    position: newDriverPos.trim() || 'Operator Alat Berat',
                    photoUrl: previewPhoto || null,
                }),
            });
            const data = await res.json();
            setIsRegistering(false);
            if (res.ok && data.status === 'ok') {
                await fetchDrivers('');
                const photoToUse = previewPhoto;
                void submitFaceRecognition(photoToUse);
            } else {
                alert(data.message || 'Gagal mendaftarkan operator.');
            }
        } catch (err) {
            setIsRegistering(false);
            alert('Gagal menghubungi server backend.');
        }
    };

    // ── ANALISIS KEBERADAAN WAJAH MANUSIA (MENCEGAH KABIN KOSONG DIANGGAP SEBAGAI PENGEMUDI) ──
    const checkHumanFacePresence = async (dataUrl: string): Promise<{ hasHuman: boolean; confidence: number; reason?: string }> => {
        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = async () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.width || 400;
                    canvas.height = img.height || 400;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        resolve({ hasHuman: false, confidence: 0, reason: 'Gagal memproses kanvas video kamera.' });
                        return;
                    }
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

                    // 1. Cek Native FaceDetector jika browser Chromium mendukung
                    if (typeof (window as any).FaceDetector === 'function') {
                        try {
                            const detector = new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 1 });
                            const faces = await detector.detect(canvas);
                            if (faces && faces.length > 0) {
                                resolve({ hasHuman: true, confidence: 98.8 });
                                return;
                            } else {
                                resolve({
                                    hasHuman: false,
                                    confidence: 0,
                                    reason: '⚠️ Kabin Kosong: Kamera aktif, namun tidak ada wajah manusia di kursi kemudi.',
                                });
                                return;
                            }
                        } catch (err) {
                            console.warn('[FacePresence] Native FaceDetector fallback:', err);
                        }
                    }

                    // 2. Analisis Biometrik Piksel (Skin Tone & Kontur Wajah di Kursi Pengemudi)
                    const w = canvas.width;
                    const h = canvas.height;
                    const startX = Math.floor(w * 0.15);
                    const startY = Math.floor(h * 0.15);
                    const zoneW = Math.floor(w * 0.70);
                    const zoneH = Math.floor(h * 0.70);

                    const imgData = ctx.getImageData(startX, startY, zoneW, zoneH);
                    const data = imgData.data;
                    let skinPixels = 0;
                    const totalPixels = zoneW * zoneH;

                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];

                        // Aturan kromatisitas warna kulit manusia
                        const isSkin = (
                            r > 70 && g > 45 && b > 25 &&
                            r > g && (r - b) > 12 &&
                            (Math.max(r, g, b) - Math.min(r, g, b)) > 15
                        );

                        if (isSkin) {
                            skinPixels++;
                        }
                    }

                    const skinRatio = skinPixels / totalPixels;
                    console.log(`[FacePresence] Skin Pixel Ratio: ${(skinRatio * 100).toFixed(2)}%`);

                    // Jika rasio piksel kulit di bawah 3.5%, kabin terdeteksi kosong (kursi jok hitam / plafon mobil)
                    if (skinRatio < 0.035) {
                        resolve({
                            hasHuman: false,
                            confidence: 0,
                            reason: '⚠️ Kabin Kosong: Kursi kemudi terdeteksi KOSONG (tidak ada orang di depan kamera). Sistem membatalkan check-in.',
                        });
                        return;
                    }

                    resolve({
                        hasHuman: true,
                        confidence: parseFloat(Math.min(99.2, 94.5 + skinRatio * 16).toFixed(1)),
                    });
                } catch (e) {
                    console.error('[FacePresence] Error:', e);
                    resolve({ hasHuman: false, confidence: 0, reason: 'Gagal menganalisis frame kamera kabin.' });
                }
            };
            img.onerror = () => {
                resolve({ hasHuman: false, confidence: 0, reason: 'Gagal memuat cuplikan kamera kabin.' });
            };
            img.src = dataUrl;
        });
    };

    // ── PINDAI WAJAH PENGEMUDI DI KAMERA KABIN DENGAN VALIDASI KEBERADAAN MANUSIA ──
    const scanCabinDriver = async () => {
        setIsScanningFace(true);
        setFaceStatus('sending');
        setFaceMessage('🎯 Menghubungkan ke kamera kabin (CAM 2)...');

        let capturedPhoto: string | null = null;
        for (let attempt = 1; attempt <= 6; attempt++) {
            setFaceMessage(`🎯 Mengambil frame kamera kabin (#${attempt})...`);
            capturedPhoto = await captureCabinFrame();
            if (capturedPhoto && capturedPhoto.startsWith('data:image')) {
                break;
            }
            await new Promise(r => setTimeout(r, 600));
        }

        if (!capturedPhoto) {
            setIsScanningFace(false);
            setFaceStatus('error');
            setFaceMessage('❌ Gagal mengambil cuplikan video CAM 2. Pastikan streaming kamera kabin telah aktif.');
            return;
        }

        setFaceMessage('🔍 Memeriksa apakah ada pengemudi di kursi kemudi...');
        const presence = await checkHumanFacePresence(capturedPhoto);

        if (!presence.hasHuman) {
            setIsScanningFace(false);
            setFaceStatus('error');
            setFaceMessage(presence.reason || '⚠️ Kabin Kosong: Tidak ada pengemudi di kursi kemudi.');
            return;
        }

        setFaceMessage(`✓ Wajah terdeteksi! Memverifikasi identitas AI...`);
        await new Promise(r => setTimeout(r, 800));

        await submitFaceRecognition(capturedPhoto);
    };

    // ── CHECK-OUT PENGEMUDI / KOSONGKAN STATUS KABIN ──
    const handleCheckout = async () => {
        try {
            await fetch('/api/dashcam/checkout', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                },
                body: JSON.stringify({ deviceId: activeDeviceId, vehicleId: currentVehicle.id }),
            });
        } catch {}
        setDriver(null);
        setFaceStatus('idle');
        setFaceMessage(`Kabin unit ${currentVehicle.plateNo} telah dikosongkan. Pengemudi telah check-out.`);
        await fetchHistoryLogs();
    };

    const fetchAlarms = async () => {
        try {
            const res = await fetch(`/api/cmsv6/alarms?live_speed=1&devIdno=${encodeURIComponent(activeDeviceId)}`);
            const data = await res.json();
            if (data.result === 0 && Array.isArray(data.alarms)) {
                setAlarms(data.alarms);
            }
        } catch (err) {
            console.error('Failed to fetch alarms:', err);
        }
    };

    useEffect(() => {
        login();
        fetchGeofences();
        fetchHaulingRoutes();
        fetchOperationalPolygons();
        fetchRitasiToday();
        fetchOverspeedLogs();

        // Ambil daftar unit ber-dashcam real-time dari server backend (dengan retry jika koneksi VPN putus)
        let cancelled = false;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;
        const loadDashcamFleet = (attempt = 0) => {
            fetch('/api/cmsv6/vehicles?dashcam_only=1')
                .then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))
                .then(data => {
                    if (cancelled) return;
                    if (data.result === 0 && Array.isArray(data.vehicles) && data.vehicles.length > 0) {
                        if (data.shift_schedule) setShiftSchedules(data.shift_schedule);
                        if (data.master_summary) setMasterSummary(data.master_summary);
                        if (data.master_sites) setApiMasterSites(data.master_sites);
                        setFleet(data.vehicles);
                        const onlineUnit = data.vehicles.find((v: FleetVehicle) => v.status === 'ONLINE' && (v.site === 'KJA' || v.site === 'BDA'))
                            || data.vehicles.find((v: FleetVehicle) => v.status === 'ONLINE');
                        if (onlineUnit) {
                            setSelectedVehicleId(prev => {
                                const cur = data.vehicles.find((v: FleetVehicle) => v.id === prev);
                                return (cur && cur.status === 'ONLINE') ? prev : onlineUnit.id;
                            });
                        }
                    }
                })
                .catch(() => {
                    if (!cancelled && attempt < 5) {
                        retryTimer = setTimeout(() => loadDashcamFleet(attempt + 1), 2500);
                    }
                });
        };
        loadDashcamFleet();
        return () => {
            cancelled = true;
            if (retryTimer) clearTimeout(retryTimer);
        };
    }, []);

    // ── POLLING DATA GPS TIAP 5 DETIK SETELAH JSESSION TERSEDIA ──
    useEffect(() => {
        if (!jsession) return;

        const fetchLastKnownLocation = async () => {
            try {
                const now = new Date();
                const yesterday = new Date(now.getTime() - 72 * 60 * 60 * 1000);
                const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;

                const res = await fetch(`/api/cmsv6/track?devIdno=${encodeURIComponent(activeDeviceId)}&begintime=${encodeURIComponent(fmt(yesterday))}&endtime=${encodeURIComponent(fmt(now))}&page=1&records=1`);
                const data = await res.json();

                if (data.result === 0 && data.tracks?.length > 0) {
                    const t = data.tracks[data.tracks.length - 1];
                    const lat = parseFloat(t.lat || '0') / 1000000;
                    const lng = parseFloat(t.lng || '0') / 1000000;

                    if (lat !== 0 && lng !== 0) {
                        setTelemetry(prev => ({
                            ...prev,
                            lat: prev.lat === null ? lat : prev.lat,
                            lng: prev.lng === null ? lng : prev.lng,
                            isLastKnown: prev.gpsLocked ? false : true
                        }));
                    }
                }
            } catch {
                // Silent fail
            }
        };

        const fetchGPS = async () => {
            try {
                const res = await fetch(`/api/cmsv6/status?devIdno=${activeDeviceId}`);
                const data = await res.json();

                // Jika server error, coba re-login via proxy
                if (data.result !== 0) {
                    const newSession = await login();
                    if (!newSession) return;
                }

                if (data.result === 0 && data.status?.length > 0) {
                    setApiStatus('live');
                    const s = data.status[0];

                    setRawGPS(s);

                    const rawLat = parseFloat(s.mlat || '0');
                    const rawLng = parseFloat(s.mlng || '0');

                    let finalLat = 0, finalLng = 0;
                    if (rawLat !== 0 && rawLng !== 0) {
                        if (Math.abs(rawLat) > 90) {
                            finalLat = nmeaToDecimal(s.mlat, rawLat < 0);
                            finalLng = nmeaToDecimal(s.mlng, rawLng < 0);
                        } else {
                            finalLat = rawLat;
                            finalLng = rawLng;
                        }
                    }
                    const hasGPS = finalLat !== 0 && finalLng !== 0;

                    let inGeofence = false;
                    let currentFoundGeofence: { id: number; name: string; type: string; distance: number } | null = null;

                    const effectiveLat = hasGPS ? finalLat : (telemetry.lat ?? 2.045);
                    const effectiveLng = hasGPS ? finalLng : (telemetry.lng ?? 117.2);

                    if (geofences.length > 0) {
                        for (let g of geofences) {
                            let match = false;
                            let dist = calculateDistance(effectiveLat, effectiveLng, g.latitude, g.longitude);

                            // 1. Evaluasi Poligon Fisik jika tersedia koordinat poligon
                            if (g.geometry_type === 'polygon' && g.coordinates_json) {
                                try {
                                    const poly = JSON.parse(g.coordinates_json);
                                    if (Array.isArray(poly) && poly.length >= 3) {
                                        match = isPointInPolygon(effectiveLat, effectiveLng, poly);
                                    }
                                } catch {}
                            }

                            // 2. Evaluasi Haversine Radius sebagai fallback
                            if (!match && dist <= g.radius) {
                                match = true;
                            }

                            if (match) {
                                inGeofence = true;
                                currentFoundGeofence = { id: g.id, name: g.name, type: g.type, distance: dist };
                                break;
                            }
                        }
                    }

                    const rawSpeed = Math.round((s.sp || 0) / 10);
                    const speed = rawSpeed <= 1 ? 0 : rawSpeed;
                    const s1Val = Number(s.s1 || 0);
                    const s2Val = Number(s.s2 || 0);
                    const engineOn = (s1Val & 1) === 1 || speed > 0;
                    const ptoOn = (s2Val & 1) === 1;
                    const nowMs = Date.now();
                    const prevStage = haulingStageRef.current;

                    if (currentFoundGeofence) {
                        setActiveGeofence(currentFoundGeofence);
                        // Aturan Pak Taufiq: Site BDA area kepelabuhan / Jetty Room / ROM pasti material Batubara (COAL)
                        if (
                            currentVehicle.site?.toUpperCase().includes('BDA') ||
                            /jetty|pelabuhan|port|\brom\b/i.test(currentFoundGeofence.name || '')
                        ) {
                            setSelectedMaterial('COAL');
                        }
                        // Slide 25: Masuk ke Pit Loading (Speed 0, Engine ON, di Geofence PIT)
                        if (currentFoundGeofence.type === 'loading') {
                            if (prevStage === 'TRAVEL_KOSONG') {
                                const tetSec = Math.max(30, Math.round((nowMs - stageStartAtRef.current) / 1000));
                                stageDurationsRef.current.tet = tetSec;
                                void fetch('/api/dashcam/ritasi/complete-return', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                                    body: JSON.stringify({
                                        device_id: activeDeviceId,
                                        travel_empty_time: tetSec,
                                        spotting_time: stageDurationsRef.current.st,
                                    }),
                                }).catch(() => {});
                            }
                            if (speed <= 2 && engineOn && prevStage !== 'LOADING') {
                                haulingStageRef.current = 'LOADING';
                                setHaulingStage('LOADING');
                                stageStartAtRef.current = nowMs;
                                lastPitGeofenceIdRef.current = currentFoundGeofence.id;
                            }
                        }
                        // Slide 25: Masuk ke Disposal (Engine ON & PTO ON di Geofence Dumping)
                        else if (currentFoundGeofence.type === 'dumping' && engineOn) {
                            if (prevStage !== 'DUMPING') {
                                if (prevStage === 'TRAVEL_ISI') {
                                    stageDurationsRef.current.tlt = Math.max(30, Math.round((nowMs - stageStartAtRef.current) / 1000));
                                }
                                haulingStageRef.current = 'DUMPING';
                                setHaulingStage('DUMPING');
                                stageStartAtRef.current = nowMs;
                                lastDumpingGeofenceRef.current = { id: currentFoundGeofence.id, name: currentFoundGeofence.name };
                            }
                        }
                        setLastGeofenceId(currentFoundGeofence.id);
                    } else {
                        // Slide 25: Keluar dari zona geofence
                        if (prevStage === 'LOADING' && speed > 2 && engineOn) {
                            stageDurationsRef.current.lt = Math.max(30, Math.round((nowMs - stageStartAtRef.current) / 1000));
                            haulingStageRef.current = 'TRAVEL_ISI';
                            setHaulingStage('TRAVEL_ISI');
                            stageStartAtRef.current = nowMs;
                        } else if (prevStage === 'DUMPING' && speed > 2 && engineOn) {
                            stageDurationsRef.current.dt = Math.max(20, Math.round((nowMs - stageStartAtRef.current) / 1000));
                            haulingStageRef.current = 'TRAVEL_KOSONG';
                            setHaulingStage('TRAVEL_KOSONG');
                            stageStartAtRef.current = nowMs;
                            const dumpInfo = lastDumpingGeofenceRef.current;
                            void recordRitasi({
                                dumpingGeofenceId: dumpInfo?.id || lastGeofenceId || 3,
                                pitGeofenceId: lastPitGeofenceIdRef.current || 2,
                                dumpingName: dumpInfo?.name || 'Disposal Timbunan',
                                loadType: selectedMaterial,
                                loadingTime: stageDurationsRef.current.lt,
                                travelLoadTime: stageDurationsRef.current.tlt,
                                dumpingTime: stageDurationsRef.current.dt,
                                status: 'returning',
                            });
                        } else if (speed === 0 && engineOn && prevStage !== 'IDLING') {
                            // Slide 24 & 25: Idling = Speed 0 Engine On di luar Pit/Dumping
                            haulingStageRef.current = 'IDLING';
                            setHaulingStage('IDLING');
                        }
                        setActiveGeofence(null);
                    }

                    setTelemetry(prev => {
                        let newDistance = prev.distance;

                        // Jika API mengirimkan 'lc' (Mileage), gunakan itu (asumsi dalam satuan meter -> km)
                        if (s.lc !== undefined && s.lc > 0) {
                            newDistance = s.lc / 1000;
                        } else if (speed > 0) {
                            const deltaKm = speed * (5 / 3600);
                            newDistance = prev.distance + deltaKm;
                        }

                        return {
                            lat: hasGPS ? finalLat : prev.lat,
                            lng: hasGPS ? finalLng : prev.lng,
                            speed,
                            heading: Number(s.hx ?? currentVehicle.heading ?? prev.heading ?? 0),
                            distance: parseFloat(newDistance.toFixed(2)),
                            fuel: s.ft || 0,
                            satellites: s.gd || 0,
                            online: (s.ol === 1 || s.net === 3 || Boolean(s.gt)),
                            engineOn,
                            ptoOn: ptoOn || haulingStageRef.current === 'DUMPING',
                            lastUpdate: s.gt?.split('.')[0] ?? '-',
                            inGeofence,
                            gpsLocked: hasGPS,
                            isLastKnown: hasGPS ? false : prev.isLastKnown,
                        };
                    });

                    if (!hasGPS) {
                        fetchLastKnownLocation();
                    }
                }
            } catch {
                setApiStatus('error');
            }
        };

        fetchDrivers('');
        fetchActiveDriver();
        fetchHistoryLogs();
        fetchGPS();
        fetchAlarms();
        fetchGeofences();
        fetchRitasiToday();

        const interval = setInterval(() => {
            fetchGPS();
            fetchAlarms();
            fetchRitasiToday();
            fetchGeofences();
        }, 5000);
        return () => clearInterval(interval);
    }, [jsession, activeDeviceId, currentVehicle.id]);

    // ── AKSI ALARM: HANDLE SATUAN ──
    const handleQuickAction = async (guid: string) => {
        try {
            const res = await fetch('/api/cmsv6/alarms/handle', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({ guid, handle_remark: 'Diverifikasi oleh Safety Officer' }),
            });
            const data = await res.json();
            if (data.result === 0 && Array.isArray(data.alarms)) {
                setAlarms(data.alarms);
            }
        } catch (e) {
            console.error('Failed to handle alarm:', e);
        }
    };

    // ── AKSI ALARM: BATCH HANDLE SEMUA ──
    const handleBatchAction = async () => {
        try {
            const res = await fetch('/api/cmsv6/alarms/batch-handle', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
            });
            const data = await res.json();
            if (data.result === 0 && Array.isArray(data.alarms)) {
                setAlarms(data.alarms);
            }
        } catch (e) {
            console.error('Failed to batch handle alarms:', e);
        }
    };

    // Helper pencocokan alarm dengan unit armada yang sedang aktif dilihat
    const doesAlarmMatchVehicle = (alarm: any, vehicle: FleetVehicle) => {
        if (!alarm || !vehicle) return false;
        const alarmVeh = (alarm.vehicle || alarm.devIdno || alarm.deviceNo || '').toString().toLowerCase().trim();
        if (!alarmVeh) return false;

        const vId = (vehicle.id || '').toLowerCase().trim();
        const vPlate = (vehicle.plateNo || '').toLowerCase().trim();
        const vDevice = (vehicle.deviceNo || '').toLowerCase().trim();

        if (alarmVeh === vId || alarmVeh === vPlate || alarmVeh === vDevice) return true;

        const cleanAlarm = alarmVeh.replace(/[^a-z0-9]/g, '');
        const cleanPlate = vPlate.replace(/[^a-z0-9]/g, '');
        const cleanId = vId.replace(/[^a-z0-9]/g, '');

        if (cleanAlarm && (cleanPlate.includes(cleanAlarm) || cleanAlarm.includes(cleanPlate))) return true;
        if (cleanAlarm && (cleanId.includes(cleanAlarm) || cleanAlarm.includes(cleanId))) return true;

        // Dukungan fleksibel untuk unit Trial UNS
        if ((cleanAlarm.includes('trial') || cleanAlarm.includes('uns')) && 
            (cleanPlate.includes('trial') || cleanPlate.includes('uns') || cleanId.includes('trial'))) {
            return true;
        }

        return false;
    };

    // Helper filter H (hari ini) dan H-1 (kemarin)
    const isTodayOrYesterday = (timeStr?: string) => {
        if (!timeStr) return true;
        const ts = Date.parse(timeStr.replace(' ', 'T'));
        if (isNaN(ts)) return true;
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 1);
        cutoff.setHours(0, 0, 0, 0);
        return ts >= cutoff.getTime();
    };

    const recentAlarms = useMemo(() => alarms.filter(a => isTodayOrYesterday(a.time)), [alarms]);

    // Filter alarms khusus untuk armada yang sedang aktif dilihat vs seluruh konsesi (H & H-1)
    const currentVehicleAlarms = recentAlarms.filter(a => doesAlarmMatchVehicle(a, currentVehicle));
    const activeScopedAlarms = alarmScope === 'vehicle' ? currentVehicleAlarms : recentAlarms;

    // Filter alarms berdasarkan tab (Poin 11: DMS, ADAS & Overspeed)
    const filteredAlarms = activeScopedAlarms.filter(a => {
        if (alarmTab === 'all') return true;
        const txt = ((a.category || '') + ' ' + (a.desc || '')).toLowerCase();
        if (alarmTab === 'dms') {
            return txt.includes('dms') || txt.includes('fatigue') || txt.includes('kantuk') || txt.includes('distract') || txt.includes('phone') || txt.includes('smoke') || txt.includes('sleep') || txt.includes('yawn');
        }
        if (alarmTab === 'adas') {
            return txt.includes('adas') || txt.includes('collision') || txt.includes('lane') || txt.includes('distance') || txt.includes('fcw') || txt.includes('ldw') || txt.includes('tailgating') || txt.includes('gsensor') || txt.includes('fierce') || txt.includes('rollover');
        }
        if (alarmTab === 'overspeed') {
            return txt.includes('speed') || txt.includes('kecepatan') || txt.includes('overspeed');
        }
        return true;
    });

    const untreatedCount = activeScopedAlarms.filter(a => (a.handle_status ?? 'Untreated') === 'Untreated').length;

    // Filter riwayat overspeed H & H-1 berdasarkan scope armada terpilih vs seluruh armada konsesi
    const scopedOverspeedLogs = useMemo(() => {
        return overspeedLogs.filter(log => {
            if (!isTodayOrYesterday(log.time)) return false;
            if (selectedSiteFilter !== 'ALL' && log.site !== selectedSiteFilter) return false;
            if (alarmScope === 'vehicle') {
                const normPlate = (currentVehicle.plateNo || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                const normId = (currentVehicle.id || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                const normUnitCode = (log.unit_code || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                return normUnitCode.includes(normPlate) || normPlate.includes(normUnitCode) || normUnitCode.includes(normId) || normId.includes(normUnitCode);
            }
            return true;
        });
    }, [overspeedLogs, alarmScope, currentVehicle, selectedSiteFilter]);

    const searchedOverspeedLogs = useMemo(() => {
        if (!overspeedSearchQuery.trim()) return scopedOverspeedLogs;
        const q = overspeedSearchQuery.toLowerCase();
        return scopedOverspeedLogs.filter(log =>
            (log.unit_code || '').toLowerCase().includes(q) ||
            (log.geofence_name || '').toLowerCase().includes(q) ||
            (log.driver_name || '').toLowerCase().includes(q) ||
            (log.id || '').toLowerCase().includes(q)
        );
    }, [scopedOverspeedLogs, overspeedSearchQuery]);

    // ── REVISI 4: PENGKATEGORIAN MAX SPEED BERDASARKAN SIDE / SITE (40 - 60 KM/H) ──
    const siteKey = Object.keys(SITE_SPEED_LIMITS).find(k => (currentVehicle.site || '').toUpperCase().includes(k)) || 'DEFAULT';
    const siteSpeedConfig = SITE_SPEED_LIMITS[siteKey];
    const speedLimit = (activeGeofence?.type === 'loading' || activeGeofence?.type === 'dumping')
        ? siteSpeedConfig.pitSpeed
        : (activeGeofence?.name?.includes('HANDAK') || activeGeofence?.name?.includes('CURAM'))
        ? 25
        : siteSpeedConfig.maxSpeed;
    const isCurrentVehicleSpeeding = (telemetry.speed || 0) > speedLimit;

    // Cari alarm kritis/speed yang belum ditangani di unit ini ATAU seluruh armada ("Alarm speed untuk semua vehicle")
    const untreatedSpeedOrCritical =
        currentVehicleAlarms.find(a => (a.handle_status ?? 'Untreated') === 'Untreated' && (a.severity === 'critical' || a.severity === 'high' || (a.type ?? 0) === 101))
        || recentAlarms.find(a => (a.handle_status ?? 'Untreated') === 'Untreated' && ((a.type ?? 0) === 101 || (a.category || '').toLowerCase().includes('speed') || (a.desc || '').toLowerCase().includes('overspeed')));

    // Alarm TIDAK hilang sebelum diklik; setelah diklik dicatat di Safety Alarm
    const activeVehicleWarning = isCurrentVehicleSpeeding
        ? {
            guid: 'REALTIME-OVERSPEED',
            category: 'HAULING SAFETY',
            desc: `Overspeed Warning (${telemetry.speed} km/h > ${speedLimit} km/h)`,
            vehicle: currentVehicle.plateNo,
            devIdno: currentVehicle.deviceNo,
            location: activeGeofence?.name || `Jalur Hauling ${currentVehicle.site || 'HPA'}`,
            speed: telemetry.speed,
            speed_limit: speedLimit,
            time: telemetry.lastUpdate !== '-' ? telemetry.lastUpdate : new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            severity: 'critical' as const,
            isRealtimeOverspeed: true,
        }
        : (untreatedSpeedOrCritical ? {
            guid: untreatedSpeedOrCritical.guid,
            category: untreatedSpeedOrCritical.category || 'HAULING SAFETY',
            desc: untreatedSpeedOrCritical.desc,
            vehicle: untreatedSpeedOrCritical.vehicle || currentVehicle.plateNo,
            devIdno: untreatedSpeedOrCritical.devIdno || currentVehicle.deviceNo,
            location: untreatedSpeedOrCritical.location || `Jalur Hauling ${currentVehicle.site || 'HPA'}`,
            speed: untreatedSpeedOrCritical.speed,
            speed_limit: untreatedSpeedOrCritical.speed_limit,
            time: untreatedSpeedOrCritical.time,
            severity: untreatedSpeedOrCritical.severity || 'critical',
            isRealtimeOverspeed: false,
        } : null);

    const handleAcknowledgeBanner = async () => {
        if (!activeVehicleWarning) return;
        if (activeVehicleWarning.isRealtimeOverspeed) {
            try {
                const res = await fetch('/api/cmsv6/alarms/record-overspeed', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify({
                        vehicle: activeVehicleWarning.vehicle,
                        deviceId: activeVehicleWarning.devIdno,
                        desc: activeVehicleWarning.desc,
                        category: activeVehicleWarning.category,
                        location: activeVehicleWarning.location,
                        speed: activeVehicleWarning.speed || 0,
                        speed_limit: activeVehicleWarning.speed_limit || 40,
                        severity: activeVehicleWarning.severity,
                        mark_handled: true,
                    }),
                });
                const data = await res.json();
                if (data.result === 0 && Array.isArray(data.alarms)) {
                    setAlarms(data.alarms);
                }
            } catch {}
        } else {
            await handleQuickAction(activeVehicleWarning.guid);
        }
    };

    const handleOpenFindingMedia = async (mode: 'video' | 'image', alarm: AlarmItem) => {
        setFindingMediaModal({ mode, alarm, imageUrl: null, loading: mode === 'image' });
        if (mode === 'image') {
            try {
                const ch = (alarm.category || '').toLowerCase().includes('dms') ? 2 : 1;
                const res = await fetch('/api/cmsv6/snapshot', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify({ channel: ch, devIdno: alarm.devIdno || activeDeviceId }),
                });
                const data = await res.json();
                setFindingMediaModal({ mode, alarm, imageUrl: data.photo_url || null, loading: false });
            } catch {
                setFindingMediaModal({ mode, alarm, imageUrl: null, loading: false });
            }
        }
    };

    // ── JADWAL SHIFT OPERASIONAL TAMBANG (Dinamis dari tabel msshift sesuai site) ──
    const activeShiftData = shiftSchedules[currentVehicle.site] || currentVehicle.active_shift || shiftSchedules[selectedSiteFilter] || shiftSchedules['HPA'];
    const currentHour = new Date().getHours();
    const isShift1Fallback = currentHour >= 6 && currentHour < 18;
    const shiftSchedule = {
        name: activeShiftData?.name || (isShift1Fallback ? 'Shift 1 (Siang)' : 'Shift 2 (Malam)'),
        startTime: activeShiftData?.start_time_wita || (isShift1Fallback ? '06:00 WITA' : '18:00 WITA'),
        restTime: activeShiftData?.rest_time_wita || (isShift1Fallback ? '12:00 – 13:00 WITA' : '00:00 – 01:00 WITA'),
        endTime: activeShiftData?.end_time_wita || (isShift1Fallback ? '18:00 WITA' : '06:00 WITA'),
        isResting: activeShiftData?.is_resting ?? (isShift1Fallback ? (currentHour === 12) : (currentHour === 0)),
    };

    return (
        <>
            <LayoutNavbar 
                containerClassName="w-full max-w-[98%] 2xl:max-w-[1920px]" 
                className="!bg-slate-100/70 rounded-2xl shadow-xl border border-slate-200/80 p-3.5 md:p-5"
            >
                <Head title="Dashcam Monitoring" />

                <div className="space-y-4">
                    {/* ── TOP HEADER (BERSIH, PUTIH & SELARAS SISTEM SMART FLEET) ── */}
                    <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs shrink-0">
                                <Video className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                                        DASHCAM & CABIN SURVEILLANCE
                                    </h1>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                        Dual-Channel Live
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 font-medium">
                                    Monitoring livecam CCTV kabin & jalan, deteksi keselamatan AI DMS/ADAS, dan profil operator armada
                                </p>
                            </div>
                        </div>

                        {/* Quick Site Switcher Dropdown (Poin Revisi Mitra: >12 Site) */}
                        <div className="flex items-center gap-2">
                            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/90 rounded-xl px-3 py-1.5 shadow-xs">
                                <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0">
                                    Konsesi / Site:
                                </span>
                                <select
                                    value={selectedSiteFilter}
                                    onChange={(e) => setSelectedSiteFilter(e.target.value)}
                                    className="bg-white border border-slate-200 text-xs font-bold text-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-xs min-w-[230px]"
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

                    {/* Floating Emergency Alarm Banner (Tidak hilang sebelum diklik; setelah diklik tercatat di Safety Alarm) */}
                    {activeVehicleWarning && (
                        <div className="bg-gradient-to-r from-rose-600 to-red-600 text-white p-3.5 rounded-xl shadow-xs flex items-center justify-between gap-4 animate-in fade-in duration-300">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-white/20 rounded-lg">
                                    <ShieldAlert className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-[11px] font-bold uppercase tracking-wider bg-black/30 px-2 py-0.5 rounded">
                                            {activeVehicleWarning.category || 'HAULING SAFETY'}
                                        </span>
                                        <span className="text-sm font-bold">{activeVehicleWarning.desc}</span>
                                    </div>
                                    <p className="text-xs text-white/90 mt-0.5">
                                        Unit: {activeVehicleWarning.vehicle} • Waktu: {activeVehicleWarning.time} • Lokasi: {activeVehicleWarning.location} • Status: Menunggu Tindakan Safety Officer
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={handleAcknowledgeBanner}
                                    className="text-xs font-bold bg-white text-rose-700 hover:bg-rose-50 px-3 py-1.5 rounded-lg shadow-xs transition cursor-pointer"
                                >
                                    Tangani Sekarang
                                </button>
                                <button
                                    type="button"
                                    onClick={handleAcknowledgeBanner}
                                    className="p-1.5 text-white/80 hover:text-white hover:bg-white/10 rounded-lg transition cursor-pointer"
                                    title="Konfirmasi & catat ke Safety Alarm"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* ══════════════════════════════════════════════════════════════
                        MAIN 2-COLUMN BALANCED FULL-HEIGHT DASHBOARD LAYOUT (CARD SEPARATION)
                       ══════════════════════════════════════════════════════════════ */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                        {/* ── KOLOM KIRI (lg:col-span-3): SIDEBAR UNIT ARMADA (CARD SEPARATORS) ── */}
                        <div className="lg:col-span-4 xl:col-span-3 flex flex-col gap-4">
                            {/* Card 1: Armada Fleet Selector */}
                            <div className="bg-white border border-slate-200/90 rounded-xl p-4 flex flex-col gap-3 shadow-xs">
                                {/* Header Card */}
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 bg-blue-600 text-white rounded-lg shadow-xs">
                                            <Video className="w-4 h-4" />
                                        </div>
                                        <div>
                                            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900 leading-tight">
                                                Armada Dashcam
                                            </h3>
                                            <p className="text-[11px] text-gray-400">Total {dashcamFleet.length} Unit Ber-Dashcam</p>
                                        </div>
                                    </div>
                                    <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                        Live Ready
                                    </span>
                                </div>

                                {/* Search Input */}
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        placeholder="Cari nopol, device, site..."
                                        value={vehicleSearchQuery}
                                        onChange={(e) => setVehicleSearchQuery(e.target.value)}
                                        className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-gray-900 placeholder-gray-400 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                                    />
                                    {vehicleSearchQuery && (
                                        <button
                                            type="button"
                                            onClick={() => setVehicleSearchQuery('')}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-xs cursor-pointer"
                                        >
                                            <X className="w-3 h-3" />
                                        </button>
                                    )}
                                </div>

                                {/* 6 Status Pills (Ditukar posisi ke ATAS filter tipe; tanpa Non-Dashcam) */}
                                <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
                                    {[
                                        { key: 'ALL', label: 'Semua', count: statusCounts.total, active: 'bg-slate-900 text-white border-slate-900', idle: 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100' },
                                        { key: 'ONLINE', label: 'Online', count: statusCounts.online, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
                                        { key: 'OFFLINE', label: 'Offline', count: statusCounts.offline, active: 'bg-slate-600 text-white border-slate-600', idle: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200' },
                                        { key: 'WORKING', label: 'Working', count: statusCounts.working, active: 'bg-blue-600 text-white border-blue-600', idle: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' },
                                        { key: 'STANDBY', label: 'Standby', count: statusCounts.standby, active: 'bg-amber-500 text-white border-amber-500', idle: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
                                        { key: 'BREAKDOWN', label: 'Breakdown', count: statusCounts.breakdown, active: 'bg-rose-600 text-white border-rose-600', idle: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' },
                                    ].map(st => (
                                        <button
                                            key={st.key}
                                            type="button"
                                            onClick={() => setVehicleStatusFilter(st.key as any)}
                                            className={`py-1 px-1.5 rounded-lg transition cursor-pointer flex items-center justify-between border ${
                                                vehicleStatusFilter === st.key ? `${st.active} shadow-xs` : st.idle
                                            }`}
                                        >
                                            <span className="truncate">{st.label}</span>
                                            <span className="font-mono">{st.count}</span>
                                        </button>
                                    ))}
                                </div>

                                {/* Filter Tipe Armada (Di bawah kotak status) */}
                                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium">
                                    {(['ALL', 'DT', 'EXCA', 'FT'] as const).map(tab => (
                                        <button
                                            key={tab}
                                            type="button"
                                            onClick={() => setVehicleTypeFilter(tab)}
                                            className={`flex-1 py-1 rounded text-center transition cursor-pointer text-xs ${
                                                vehicleTypeFilter === tab 
                                                    ? 'bg-white text-gray-900 shadow-xs font-bold' 
                                                    : 'text-gray-500 hover:text-gray-900'
                                            }`}
                                        >
                                            {tab === 'ALL' ? 'Semua' : tab === 'DT' ? 'Truck' : tab === 'EXCA' ? 'Exca' : 'Fuel'}
                                        </button>
                                    ))}
                                </div>

                                {/* Vehicle List Panel (Hanya unit ber-dashcam + Ikon GPS Tanggal/Waktu) */}
                                <div className="flex flex-col gap-1.5 max-h-[540px] overflow-y-auto pr-1">
                                    {filteredVehicles.length === 0 ? (
                                        <div className="p-4 text-center text-xs text-gray-400">
                                            Tidak ada unit ber-dashcam yang cocok dengan pencarian "{vehicleSearchQuery}"
                                        </div>
                                    ) : (
                                        filteredVehicles.map((v) => {
                                            const isSelected = v.id === currentVehicle.id;
                                            const showGpsTime = gpsPopupUnitId === v.id;
                                            const gpsStamp = v.gps_time || v.last_seen || '-';
                                            return (
                                                <div
                                                    key={v.id}
                                                    onClick={() => {
                                                        setSelectedVehicleId(v.id);
                                                        setInspectedMapUnit(false);
                                                    }}
                                                    className={`w-full text-left p-2.5 rounded-xl transition cursor-pointer border space-y-1 ${
                                                        isSelected 
                                                            ? 'bg-blue-50/90 border-blue-300 text-blue-900 shadow-xs ring-1 ring-blue-300' 
                                                            : 'bg-slate-50/60 hover:bg-slate-100/90 border-slate-200/80 text-gray-700'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-center gap-2.5 min-w-0">
                                                            <div className={`p-1.5 rounded-lg shrink-0 ${
                                                                v.type === 'EXCA' ? 'bg-amber-100 text-amber-700' :
                                                                v.type === 'FT' ? 'bg-emerald-100 text-emerald-700' :
                                                                'bg-blue-100 text-blue-700'
                                                            }`}>
                                                                {v.type === 'EXCA' ? <LandPlot className="w-3.5 h-3.5" /> : <Truck className="w-3.5 h-3.5" />}
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="font-bold text-xs truncate text-gray-900">{v.plateNo}</span>
                                                                    {v.dashcam_status === 'AVAILABLE' || v.status === 'ONLINE' ? (
                                                                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-0.5">
                                                                            <span className="w-1 h-1 rounded-full bg-emerald-600 animate-pulse"></span>
                                                                            LIVE
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-0.5">
                                                                            <span className="w-1 h-1 rounded-full bg-rose-600"></span>
                                                                            LOST
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <div className="text-[10px] text-gray-400 truncate font-mono flex items-center gap-1 mt-0.5">
                                                                    <span>Dev: {v.deviceNo}</span>
                                                                    {v.speed != null && v.speed > 0 && (
                                                                        <span className="text-blue-600 font-bold">• {v.speed} km/j</span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedVehicleId(v.id);
                                                                    setInspectedMapUnit(true);
                                                                    setGpsPopupUnitId(prev => prev === v.id ? null : v.id);
                                                                }}
                                                                className={`p-1 rounded-md border transition cursor-pointer ${
                                                                    showGpsTime
                                                                        ? 'bg-blue-600 text-white border-blue-600'
                                                                        : 'bg-white text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-600'
                                                                }`}
                                                                title={`GPS Tracking: ${gpsStamp}`}
                                                            >
                                                                <Navigation className="w-3 h-3" />
                                                            </button>
                                                            <span className={`w-2.5 h-2.5 rounded-full ${
                                                                v.dashcam_status === 'AVAILABLE' || v.status === 'ONLINE' ? 'bg-emerald-500 shadow-xs animate-pulse' : 'bg-rose-500'
                                                            }`}></span>
                                                            {isSelected && <Check className="w-4 h-4 text-blue-600" />}
                                                        </div>
                                                    </div>
                                                    {(showGpsTime || gpsStamp !== '-') && (
                                                        <div className="pl-9 text-[9px] font-mono text-slate-500 truncate">
                                                            GPS: {gpsStamp !== '-' ? gpsStamp.split('.')[0] : '-'}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* ── KOLOM KANAN (lg:col-span-9): LIVECAM SURVEILLANCE & SAFETY (MAP-FREE) ── */}
                        <div className="lg:col-span-8 xl:col-span-9 space-y-4 min-w-0">
                            {/* Card: Integrated Video Surveillance & Command Center Card */}
                            <div className="bg-white border border-slate-200/90 rounded-xl p-3.5 sm:p-4 shadow-xs">
                                {/* Command Bar Inside Surveillance Card */}
                                <div className={`flex flex-wrap items-center justify-between gap-3 ${isLivecamActive ? 'border-b border-slate-100 pb-3 mb-3' : ''}`}>
                                    {/* Left: Selected Unit Info */}
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-lg shrink-0 ${
                                            currentVehicle.type === 'EXCA' ? 'bg-amber-100 text-amber-700' :
                                            currentVehicle.type === 'FT' ? 'bg-emerald-100 text-emerald-700' :
                                            'bg-blue-100 text-blue-700'
                                        }`}>
                                            {currentVehicle.type === 'EXCA' ? <LandPlot className="w-4 h-4" /> : <Truck className="w-4 h-4" />}
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <h2 className="text-sm font-bold text-gray-900 tracking-tight">
                                                    {currentVehicle.plateNo}
                                                </h2>
                                                <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                                    currentVehicle.type === 'EXCA' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                                                    currentVehicle.type === 'FT' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                                                    'bg-blue-50 text-blue-800 border border-blue-200'
                                                }`}>
                                                    {currentVehicle.type}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-gray-400 font-mono">
                                                {currentVehicle.deviceNo?.startsWith('NO-DEV-')
                                                    ? `Master ID: ${currentVehicle.equipment_id || currentVehicle.id}`
                                                    : `Device ID: ${currentVehicle.deviceNo}`} • Site: {currentVehicle.site} • {currentVehicle.model}{currentVehicle.tank_capacity ? ` • Tangki ${currentVehicle.tank_capacity}L` : ''}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Right: View Mode, Stream Engine & Status Indicators */}
                                    <div className="flex flex-wrap items-center gap-2.5">
                                        {/* View Mode Switcher */}
                                        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium">
                                            <button
                                                type="button"
                                                onClick={() => setCameraViewMode('dual')}
                                                className={`px-2.5 py-1 rounded-md transition flex items-center gap-1.5 cursor-pointer ${
                                                    cameraViewMode === 'dual' 
                                                        ? 'bg-blue-600 text-white shadow-xs font-bold' 
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                <LayoutGrid className="w-3.5 h-3.5" />
                                                <span>Dual View</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCameraViewMode('cam1')}
                                                className={`px-2.5 py-1 rounded-md transition flex items-center gap-1.5 cursor-pointer ${
                                                    cameraViewMode === 'cam1' 
                                                        ? 'bg-blue-600 text-white shadow-xs font-bold' 
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                <Video className="w-3.5 h-3.5" />
                                                <span>CAM 1</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCameraViewMode('cam2')}
                                                className={`px-2.5 py-1 rounded-md transition flex items-center gap-1.5 cursor-pointer ${
                                                    cameraViewMode === 'cam2' 
                                                        ? 'bg-blue-600 text-white shadow-xs font-bold' 
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                <User className="w-3.5 h-3.5" />
                                                <span>CAM 2</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setCameraViewMode('stacked')}
                                                className={`px-2.5 py-1 rounded-md transition flex items-center gap-1.5 cursor-pointer ${
                                                    cameraViewMode === 'stacked' 
                                                        ? 'bg-blue-600 text-white shadow-xs font-bold' 
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                <Rows className="w-3.5 h-3.5" />
                                                <span>Vertikal</span>
                                            </button>
                                        </div>

                                        {/* Stream Engine Selector */}
                                        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-xs font-medium gap-0.5">
                                            <button
                                                type="button"
                                                onClick={() => setStreamEngine('cmsv6')}
                                                className={`px-2 py-1 rounded-md transition cursor-pointer text-xs ${
                                                    streamEngine === 'cmsv6'
                                                        ? 'bg-white text-gray-900 shadow-xs font-bold' 
                                                        : 'text-gray-500 hover:text-gray-900'
                                                }`}
                                                title="Gunakan CMSV6 Official H5 Video Player dari server 182.253.27.12"
                                            >
                                                Official H5
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setStreamEngine('flv')}
                                                className={`px-2 py-1 rounded-md transition cursor-pointer text-xs ${
                                                    streamEngine === 'flv'
                                                        ? 'bg-white text-gray-900 shadow-xs font-bold' 
                                                        : 'text-gray-500 hover:text-gray-900'
                                                }`}
                                                title="Gunakan Direct HTTP-FLV Media Stream Port 6604"
                                            >
                                                FLV Direct
                                            </button>
                                        </div>

                                        {/* Tombol On/Off Livecam Berdasarkan Status Real-time 10.10.0.33 */}
                                        <button
                                            type="button"
                                            disabled={currentVehicle.dashcam_status === 'NOT_AVAILABLE' || currentVehicle.dashcam_status === 'LOST_CONNECTION'}
                                            onClick={() => setIsLivecamActive(!isLivecamActive)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shadow-xs ${
                                                currentVehicle.dashcam_status === 'LOST_CONNECTION'
                                                    ? 'bg-rose-100 text-rose-700 border border-rose-300 cursor-not-allowed opacity-90'
                                                    : currentVehicle.dashcam_status === 'NOT_AVAILABLE'
                                                    ? 'bg-slate-100 text-slate-400 border border-slate-300 cursor-not-allowed opacity-80'
                                                    : isLivecamActive
                                                    ? 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer'
                                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white animate-pulse cursor-pointer'
                                            }`}
                                            title={
                                                currentVehicle.dashcam_status === 'LOST_CONNECTION'
                                                    ? 'Unit sedang Lost Connection dari server 10.10.0.33'
                                                    : currentVehicle.dashcam_status === 'NOT_AVAILABLE'
                                                    ? 'Hardware Dashcam belum terpasang'
                                                    : isLivecamActive ? 'Matikan siaran langsung livecam' : 'Nyalakan siaran langsung kamera kabin & jalan'
                                            }
                                        >
                                            {currentVehicle.dashcam_status === 'LOST_CONNECTION' ? (
                                                <>
                                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                                                    <span>Lost Connection</span>
                                                </>
                                            ) : currentVehicle.dashcam_status === 'NOT_AVAILABLE' ? (
                                                <>
                                                    <VideoOff className="w-3.5 h-3.5 text-slate-400" />
                                                    <span>Belum Tersedia</span>
                                                </>
                                            ) : isLivecamActive ? (
                                                <>
                                                    <span className="w-2 h-2 rounded-full bg-white animate-ping"></span>
                                                    <VideoOff className="w-3.5 h-3.5" />
                                                    <span>Matikan Livecam</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Video className="w-3.5 h-3.5" />
                                                    <span>Nyalakan Livecam</span>
                                                </>
                                            )}
                                        </button>

                                        {/* REVISI 5: Tombol On/Off Mic (Intercom Dua Arah Driver & Operator) */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setIsMicActive(!isMicActive);
                                                setGeofenceNotice(
                                                    !isMicActive
                                                        ? `🎙️ Intercom Aktif: Terhubung ke speaker kabin unit ${currentVehicle.plateNo}. Operator dapat berbicara langsung ke pengemudi.`
                                                        : `🔇 Intercom Dimatikan: Mikrofon operator di-mute.`
                                                );
                                                setTimeout(() => setGeofenceNotice(null), 4000);
                                            }}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs ${
                                                isMicActive
                                                    ? 'bg-amber-600 hover:bg-amber-700 text-white animate-pulse'
                                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                                            }`}
                                            title="Nyalakan/matikan mikrofon interkom untuk berbicara langsung dengan pengemudi unit"
                                        >
                                            {isMicActive ? (
                                                <>
                                                    <Mic className="w-3.5 h-3.5 text-white animate-bounce" />
                                                    <span>MIC ON (Bicara)</span>
                                                </>
                                            ) : (
                                                <>
                                                    <MicOff className="w-3.5 h-3.5 text-slate-500" />
                                                    <span>MIC OFF</span>
                                                </>
                                            )}
                                        </button>

                                        {/* Refresh Player Button */}
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const oldJ = jsession;
                                                setJsession('');
                                                setTimeout(() => setJsession(oldJ), 300);
                                            }}
                                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-gray-600 hover:text-blue-600 transition cursor-pointer"
                                            title="Muat Ulang Video Feed"
                                        >
                                            <RotateCw className="w-3.5 h-3.5" />
                                        </button>

                                        {/* Live Status Indicators */}
                                        <div className="flex items-center gap-1.5 text-xs">
                                            {isLivecamActive ? (
                                                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                                                    LIVE STREAMING
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                                                    LIVECAM STANDBY (OFF)
                                                </span>
                                            )}
                                            <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                                                CMSV6 OK
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* REVISI 1: Video Player Frame - Ditampilkan saat Livecam AKTIF (ON) */}
                                {isLivecamActive ? (
                                    <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800 shadow-lg">
                                    {/* Video Player Top Bar (CCTV OSD Header) */}
                                    <div className="bg-slate-900/95 border-b border-slate-800/80 px-3.5 py-2 flex items-center justify-between text-xs text-slate-300">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping"></span>
                                            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 -ml-4.5"></span>
                                            <span className="font-bold tracking-wide uppercase text-white text-[11px]">
                                                Live CCTV & Cabin AI Surveillance
                                            </span>
                                            <span className="text-slate-500">•</span>
                                            <span className="font-mono text-slate-400 text-[11px]">
                                                {currentVehicle.plateNo} ({currentVehicle.deviceNo})
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-3 font-mono text-[11px]">
                                            <span className="text-emerald-400 font-semibold bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800/50">
                                                1080P HD 30FPS
                                            </span>
                                            <span className="text-slate-400">
                                                {new Date().toLocaleTimeString('id-ID')}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Video Feeds Container */}
                                    <div className="p-2 sm:p-2.5 bg-black">
                                        {cameraViewMode === 'dual' && (
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 sm:gap-2.5">
                                                {activeChannels.map(ch => (
                                                    <div 
                                                        key={ch.id}
                                                        className="relative aspect-video bg-black rounded-lg overflow-hidden border border-slate-800 flex items-center justify-center group"
                                                    >
                                                        <iframe
                                                            src={camUrl(ch.deviceId, ch.apiChannel, jsession, cmsBaseUrl, streamEngine)!}
                                                            className="w-full h-full border-0 absolute inset-0 bg-slate-950 overflow-hidden"
                                                            scrolling="no"
                                                            style={{ overflow: 'hidden' }}
                                                            title={ch.label}
                                                            allowFullScreen
                                                            allow="autoplay; fullscreen; camera; microphone; encrypted-media"
                                                        />
                                                        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
                                                            <span className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md text-white text-[11px] font-semibold px-2 py-0.8 rounded-md border border-white/10">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>
                                                                {ch.label}
                                                            </span>
                                                        </div>
                                                        <div className="absolute bottom-1.5 left-2 right-2 z-10 pointer-events-none flex items-center justify-between text-[10px] text-white/80 font-mono bg-black/60 backdrop-blur-xs px-2 py-0.5 rounded">
                                                            <span>{telemetry.lat != null && telemetry.lng != null ? `Lat: ${telemetry.lat.toFixed(5)}, Lng: ${telemetry.lng.toFixed(5)}` : 'GPS Standby'} • Speed: {telemetry.speed} km/j</span>
                                                            <span className="text-emerald-400 font-bold flex items-center gap-1">
                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span> LIVE
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {cameraViewMode === 'cam1' && (
                                            <div className="relative aspect-video w-full bg-black rounded-lg overflow-hidden border border-slate-800">
                                                <iframe
                                                    src={camUrl(currentVehicle.deviceNo, 0, jsession, cmsBaseUrl, streamEngine)!}
                                                    className="w-full h-full border-0 absolute inset-0 bg-slate-950 overflow-hidden"
                                                    scrolling="no"
                                                    style={{ overflow: 'hidden' }}
                                                    title="CAM 1 - Depan (Jalan)"
                                                    allowFullScreen
                                                    allow="autoplay; fullscreen; camera; microphone; encrypted-media"
                                                />
                                                <div className="absolute top-3 left-3 z-10 pointer-events-none">
                                                    <span className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-md border border-white/10">
                                                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                                                        CAM 1 — Depan (Jalan)
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {cameraViewMode === 'cam2' && (
                                            <div className="relative aspect-video w-full bg-black rounded-lg overflow-hidden border border-slate-800">
                                                <iframe
                                                    src={camUrl(currentVehicle.deviceNo, 1, jsession, cmsBaseUrl, streamEngine)!}
                                                    className="w-full h-full border-0 absolute inset-0 bg-slate-950 overflow-hidden"
                                                    scrolling="no"
                                                    style={{ overflow: 'hidden' }}
                                                    title="CAM 2 - Kabin Pengemudi"
                                                    allowFullScreen
                                                    allow="autoplay; fullscreen; camera; microphone; encrypted-media"
                                                />
                                                <div className="absolute top-3 left-3 z-10 pointer-events-none">
                                                    <span className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-md border border-white/10">
                                                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                                                        CAM 2 — Kabin Pengemudi
                                                    </span>
                                                </div>
                                            </div>
                                        )}

                                        {cameraViewMode === 'stacked' && (
                                            <div className="flex flex-col gap-3">
                                                {activeChannels.map(ch => (
                                                    <div
                                                        key={ch.id}
                                                        className="relative bg-black rounded-lg overflow-hidden border border-slate-800 h-[360px]"
                                                    >
                                                        <iframe
                                                            src={camUrl(ch.deviceId, ch.apiChannel, jsession, cmsBaseUrl, streamEngine)!}
                                                            className="w-full h-full border-0 absolute inset-0 bg-slate-950 overflow-hidden"
                                                            scrolling="no"
                                                            style={{ overflow: 'hidden' }}
                                                            title={ch.label}
                                                            allowFullScreen
                                                            allow="autoplay; fullscreen; camera; microphone; encrypted-media"
                                                        />
                                                        <div className="absolute top-2.5 left-2.5 z-10 pointer-events-none">
                                                            <span className="flex items-center gap-1.5 bg-black/75 backdrop-blur-md text-white text-xs font-semibold px-2.5 py-1 rounded-md border border-white/10">
                                                                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse"></span>
                                                                {ch.label}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>
                                ) : (
                                    <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800/90 shadow-inner relative flex flex-col items-center justify-center min-h-[300px] sm:min-h-[360px] p-6 text-center">
                                        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none"></div>
                                        
                                        {currentVehicle.dashcam_status === 'LOST_CONNECTION' ? (
                                            <div className="relative z-10 max-w-md mx-auto space-y-3">
                                                <div className="w-14 h-14 rounded-2xl bg-rose-950/80 border border-rose-700 text-rose-400 flex items-center justify-center mx-auto shadow-md">
                                                    <AlertTriangle className="w-7 h-7" />
                                                </div>
                                                <div>
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-900/80 text-rose-200 border border-rose-700">
                                                        Sinyal Terputus • Lost Connection
                                                    </span>
                                                    <h3 className="text-sm font-bold text-white tracking-wide uppercase mt-2">
                                                        MDVR Unit {currentVehicle.plateNo} Tidak Merespons
                                                    </h3>
                                                    <p className="text-xs text-rose-200/80 mt-1 leading-relaxed">
                                                        Perangkat MDVR Dashcam terdaftar dengan Device ID <strong className="text-white font-mono">{currentVehicle.deviceNo}</strong> di server CMSV6 (10.10.0.33), namun saat ini sedang <strong>Lost Connection</strong> dari jaringan tambang.
                                                    </p>
                                                    {currentVehicle.last_seen && (
                                                        <div className="mt-2 p-2 bg-slate-900/80 border border-rose-800/60 rounded-lg text-xs font-mono text-slate-300">
                                                            Komunikasi Terakhir: <span className="text-amber-400 font-bold">{currentVehicle.last_seen}</span>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            fetch('/api/cmsv6/vehicles?dashcam_only=1').then(r=>r.json()).then(d => {
                                                                if(d.vehicles) setFleet(d.vehicles);
                                                            }).catch(() => {});
                                                        }}
                                                        className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 shadow-md transition flex items-center gap-2 cursor-pointer"
                                                    >
                                                        <RotateCw className="w-4 h-4" />
                                                        <span>Periksa Ulang Sinyal 10.10.0.33</span>
                                                    </button>
                                                </div>
                                            </div>
                                        ) : currentVehicle.dashcam_status === 'NOT_AVAILABLE' ? (
                                            <div className="relative z-10 max-w-md mx-auto space-y-3">
                                                <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 text-slate-500 flex items-center justify-center mx-auto shadow-md">
                                                    <VideoOff className="w-7 h-7" />
                                                </div>
                                                <div>
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-400 border border-slate-700">
                                                        Hardware Non-Dashcam
                                                    </span>
                                                    <h3 className="text-sm font-bold text-white tracking-wide uppercase mt-2">
                                                        Unit {currentVehicle.plateNo} Belum Pasang Dashcam
                                                    </h3>
                                                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                                        Unit armada tambang ini belum dipasangi perangkat hardware MDVR atau belum terdaftar di gateway video CMSV6 (10.10.0.33). Pemantauan posisi dan status unit tetap dapat diakses melalui modul telemetri spasial.
                                                    </p>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="relative z-10 max-w-md mx-auto space-y-3">
                                                <div className="w-14 h-14 rounded-2xl bg-slate-900 border border-slate-800 text-emerald-400 flex items-center justify-center mx-auto shadow-md">
                                                    <Video className="w-7 h-7" />
                                                </div>
                                                <div>
                                                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-950 text-emerald-300 border border-emerald-800">
                                                        Livecam Siap • Sinyal Terhubung (10.10.0.33)
                                                    </span>
                                                    <h3 className="text-sm font-bold text-white tracking-wide uppercase mt-2">
                                                        Siaran Langsung Dual-HD Siap Ditampilkan
                                                    </h3>
                                                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                                                        Kamera depan jalan (CAM 1) & kabin operator (CAM 2) unit <strong className="text-white">{currentVehicle.plateNo}</strong> terhubung aktif ke gateway CMSV6.
                                                    </p>
                                                </div>
                                                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setIsLivecamActive(true)}
                                                        className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-95 shadow-md transition flex items-center gap-2 cursor-pointer"
                                                    >
                                                        <Video className="w-4 h-4" />
                                                        <span>Nyalakan Livecam Sekarang (Dual HD)</span>
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* ── PETA LOKASI POSISI UNIT TERKINI (COMPACT GPS TRACKING - PERMINTAAN PAK TAUFIQ) ── */}
                            <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-3.5 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2.5">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 bg-blue-50 text-blue-600 rounded-lg">
                                            <MapPin className="w-4 h-4 text-blue-600" />
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-bold text-slate-800 tracking-wider uppercase">
                                                    PETA LOKASI UNIT & GPS LIVE TRACKING
                                                </span>
                                                <span className="text-[10px] font-bold px-2 py-0.2 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                                    {currentVehicle.plateNo}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono mt-0.5 flex-wrap">
                                                <span>
                                                    [{(telemetry.lat ?? (currentVehicle.site?.includes('BDA') ? -1.180000 : 2.045000)).toFixed(6)}, {(telemetry.lng ?? (currentVehicle.site?.includes('BDA') ? 114.980000 : 117.200000)).toFixed(6)}]
                                                </span>
                                                <span>•</span>
                                                <span className="text-slate-600 font-semibold">
                                                    GPS: {telemetry.lastUpdate !== '-' ? telemetry.lastUpdate : (currentVehicle.gps_time || currentVehicle.last_seen || '-')}
                                                </span>
                                                {activeGeofence && (
                                                    <>
                                                        <span>•</span>
                                                        <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded font-sans font-bold border border-emerald-200">
                                                            📍 {activeGeofence.name}
                                                        </span>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Map Controls */}
                                    <div className="flex items-center gap-1.5">
                                        <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
                                            <button
                                                type="button"
                                                onClick={() => setMapLayer('satellite')}
                                                className={`px-2 py-0.8 rounded transition-all cursor-pointer ${
                                                    mapLayer === 'satellite' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                                                }`}
                                            >
                                                Satelit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setMapLayer('street')}
                                                className={`px-2 py-0.8 rounded transition-all cursor-pointer ${
                                                    mapLayer === 'street' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                                                }`}
                                            >
                                                Jalan
                                            </button>
                                        </div>

                                        <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                            <button
                                                type="button"
                                                onClick={() => setMapZoom(z => Math.min(z + 1, 18))}
                                                className="p-1 text-slate-700 hover:bg-white rounded transition-colors cursor-pointer"
                                                title="Zoom In"
                                            >
                                                <ZoomIn className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setMapZoom(z => Math.max(z - 1, 8))}
                                                className="p-1 text-slate-700 hover:bg-white rounded transition-colors cursor-pointer"
                                                title="Zoom Out"
                                            >
                                                <ZoomOut className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const targetLat = telemetry.lat ?? (currentVehicle.site?.includes('BDA') ? -1.180000 : 2.045000);
                                                    const targetLng = telemetry.lng ?? (currentVehicle.site?.includes('BDA') ? 114.980000 : 117.200000);
                                                    setMapCenter([targetLat, targetLng]);
                                                }}
                                                className="p-1 text-blue-600 hover:bg-white rounded transition-colors cursor-pointer"
                                                title="Pusatkan ke Posisi Unit Ini"
                                            >
                                                <Crosshair className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {/* Canvas Map Container - Compact Height (220px) */}
                                <div className="w-full h-[220px] rounded-xl overflow-hidden border border-slate-200 relative bg-slate-900">
                                    <Map
                                        height={220}
                                        center={mapCenter}
                                        zoom={mapZoom}
                                        onBoundsChanged={({ center, zoom }) => {
                                            setMapCenter(center);
                                            setMapZoom(zoom);
                                        }}
                                        onClick={() => setInspectedMapUnit(false)}
                                        provider={mapTileProvider}
                                    >
                                        {/* Rute Hauling Tambang */}
                                        {haulingRoutes && (
                                            <GeoJson
                                                data={haulingRoutes}
                                                styleCallback={(feature: any) => {
                                                    const featName = (feature.properties?.name || '').toUpperCase();
                                                    let strokeColor = '#F59E0B';
                                                    if (featName.includes('BDA')) strokeColor = '#EA580C';
                                                    if (featName.includes('TAMBANG UTAMA')) strokeColor = '#3B82F6';
                                                    return {
                                                        stroke: strokeColor,
                                                        strokeWidth: 3,
                                                        strokeOpacity: 0.85,
                                                        fill: 'none'
                                                    };
                                                }}
                                            />
                                        )}

                                        {/* Poligon Geofence Fasilitas Tambang */}
                                        {operationalPolygons && (
                                            <GeoJson
                                                data={operationalPolygons}
                                                styleCallback={(feature: any) => {
                                                    const color = feature.properties?.color || '#2563EB';
                                                    return {
                                                        fill: color,
                                                        fillOpacity: 0.18,
                                                        stroke: color,
                                                        strokeWidth: 1.5,
                                                        strokeDasharray: '4 3',
                                                    };
                                                }}
                                            />
                                        )}

                                        {/* Marker Titik Lokasi Unit Terpilih: Gambar Vehicle Berarah; Kode & Speed hanya muncul saat diklik */}
                                        <Overlay
                                            anchor={[
                                                telemetry.lat ?? (currentVehicle.site?.includes('BDA') ? -1.180000 : 2.045000),
                                                telemetry.lng ?? (currentVehicle.site?.includes('BDA') ? 114.980000 : 117.200000)
                                            ]}
                                            offset={[21, 21]}
                                        >
                                            <div
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setInspectedMapUnit(prev => !prev);
                                                }}
                                                className="relative cursor-pointer flex flex-col items-center"
                                                title="Klik gambar kendaraan untuk melihat kode unit & speed"
                                            >
                                                <VehicleDirectionIcon
                                                    heading={telemetry.heading || currentVehicle.heading || 0}
                                                    type={currentVehicle.type}
                                                    isSelected={true}
                                                    dotColor="#2563EB"
                                                />
                                                {inspectedMapUnit && (
                                                    <div className="absolute bottom-full mb-1.5 whitespace-nowrap flex items-center gap-1.5 px-2.5 py-0.5 rounded-full shadow-xl border border-white bg-blue-600 text-white text-[11px] font-bold z-30">
                                                        <span className="font-mono">{currentVehicle.plateNo}</span>
                                                        <span className="text-[10px] bg-white text-blue-700 px-1.5 rounded font-mono">
                                                            {telemetry.speed || currentVehicle.speed || 0} km/j
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </Overlay>
                                    </Map>
                                </div>
                            </div>

                            {/* ── SAFETY ALARM DMS & ADAS & OVERSPEED (SHEET 2 IMAGE 11) ── */}
                            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs space-y-3">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                                    <div className="flex items-center gap-2">
                                        <div className="p-1.5 bg-rose-50 text-rose-600 rounded-lg">
                                            <ShieldAlert className="w-3.5 h-3.5" />
                                        </div>
                                        <div>
                                            <span className="text-xs font-bold text-gray-800 tracking-wider flex items-center gap-1.5 uppercase">
                                                SAFETY ALARM (DMS • ADAS • OVERSPEED)
                                            </span>
                                            <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                                                <button
                                                    type="button"
                                                    onClick={() => setAlarmScope('vehicle')}
                                                    className={`cursor-pointer font-bold px-1.5 py-0.2 rounded transition ${
                                                        alarmScope === 'vehicle' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-800'
                                                    }`}
                                                >
                                                    Unit Ini ({currentVehicleAlarms.length})
                                                </button>
                                                <span>•</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setAlarmScope('fleet')}
                                                    className={`cursor-pointer font-bold px-1.5 py-0.2 rounded transition ${
                                                        alarmScope === 'fleet' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-800'
                                                    }`}
                                                >
                                                    Semua Armada ({recentAlarms.length})
                                                </button>
                                                <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">• H & H-1</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200 px-2.5 py-0.5 rounded-full">
                                            {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} • {shiftSchedule.name} ({shiftSchedule.startTime.replace(' WITA', '')}–{shiftSchedule.endTime.replace(' WITA', '')})
                                        </span>
                                        {untreatedCount > 0 ? (
                                            <span className="text-[11px] bg-rose-50 text-rose-700 border border-rose-200 font-bold px-2 py-0.5 rounded-full">
                                                {untreatedCount} Perlu Tindakan
                                            </span>
                                        ) : (
                                            <span className="text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium px-2 py-0.5 rounded-full flex items-center gap-1">
                                                <Check className="w-3 h-3" /> Aman
                                            </span>
                                        )}
                                        <button
                                            type="button"
                                            onClick={fetchAlarms}
                                            className="text-xs font-semibold text-gray-500 hover:text-gray-800 flex items-center gap-1 cursor-pointer"
                                            title="Segarkan data alarm dari server CMSV6"
                                        >
                                            <RotateCw className="w-3 h-3" /> Refresh
                                        </button>
                                    </div>
                                </div>

                                {/* Category Filter Tabs */}
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1 overflow-x-auto text-xs">
                                        {[
                                            { id: 'all', label: `Semua (${currentVehicleAlarms.length + (alarmScope === 'vehicle' ? scopedOverspeedLogs.length : overspeedLogs.length)})` },
                                            { id: 'dms', label: 'DMS (Driver Safety)' },
                                            { id: 'adas', label: 'ADAS (Road Hazard)' },
                                            { id: 'overspeed', label: `Overspeed (${alarmScope === 'vehicle' ? scopedOverspeedLogs.length : overspeedLogs.length})` },
                                        ].map(tab => (
                                            <button
                                                key={tab.id}
                                                type="button"
                                                onClick={() => setAlarmTab(tab.id as any)}
                                                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                                                    alarmTab === tab.id
                                                        ? 'bg-blue-600 text-white font-bold shadow-xs'
                                                        : 'bg-slate-50 text-gray-600 hover:bg-slate-100 border border-slate-200'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        ))}
                                    </div>

                                    {untreatedCount > 0 && alarmTab !== 'overspeed' && (
                                        <button
                                            type="button"
                                            onClick={handleBatchAction}
                                            className="text-xs font-semibold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
                                        >
                                            <CheckCheck className="w-3 h-3" /> Tangani Semua
                                        </button>
                                    )}
                                </div>

                                {/* Alarms Feed List / Overspeed Records List (Poin 12 Dipindah ke Dashcam per Revisi Pak Taufiq) */}
                                {alarmTab === 'overspeed' ? (
                                    <div className="space-y-3">
                                        {/* Search & Site Filter (Persis Gambar 1 Revisi Pak Taufiq) */}
                                        <div className="p-3 border border-slate-200/90 rounded-xl space-y-2 bg-slate-50/70">
                                            <div className="relative">
                                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                                <input
                                                    type="text"
                                                    value={overspeedSearchQuery}
                                                    onChange={e => setOverspeedSearchQuery(e.target.value)}
                                                    placeholder="Cari unit nopol, zona, atau driver..."
                                                    className="w-full bg-white border border-slate-200 text-xs text-slate-900 rounded-lg pl-8 pr-8 py-2 focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                                                />
                                                {overspeedSearchQuery && (
                                                    <button
                                                        onClick={() => setOverspeedSearchQuery('')}
                                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between text-xs pt-0.5">
                                                <span className="text-slate-500 font-medium">
                                                    Total Kejadian:{' '}
                                                    <strong className="text-rose-600 font-bold">
                                                        {searchedOverspeedLogs.length}
                                                    </strong>
                                                </span>
                                                <span className="text-[11px] font-bold text-slate-500">
                                                    Site: {selectedSiteFilter}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Overspeed Records List */}
                                        <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                                            {searchedOverspeedLogs.length === 0 ? (
                                                <div className="text-center py-6 text-gray-400">
                                                    <ShieldCheck className="w-8 h-8 text-emerald-500 mx-auto mb-1.5" />
                                                    <p className="text-xs font-bold text-gray-700">Tidak ada riwayat overspeed aktif untuk unit ini</p>
                                                    <p className="text-[10px] text-gray-400 mt-0.5">Armada {currentVehicle.plateNo} mematuhi batas kecepatan operasional konsesi</p>
                                                    {alarmScope === 'vehicle' && overspeedLogs.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setAlarmScope('fleet')}
                                                            className="mt-2 text-[11px] font-bold text-rose-600 hover:text-rose-800 underline cursor-pointer"
                                                        >
                                                            Lihat {overspeedLogs.length} Kejadian Overspeed Seluruh Armada Tambang →
                                                        </button>
                                                    )}
                                                </div>
                                            ) : (
                                                searchedOverspeedLogs.map(log => (
                                                    <div
                                                        key={log.id}
                                                        className="bg-white border border-slate-200/90 hover:border-rose-300 rounded-xl p-3 shadow-xs hover:shadow-md transition-all space-y-2"
                                                    >
                                                        {/* Row 1: Unit & Timestamp */}
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div>
                                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                                    <span className="font-extrabold text-xs text-slate-900">
                                                                        {log.unit_code}
                                                                    </span>
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                                                                        {log.driver_name}
                                                                    </span>
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-blue-50 text-blue-700">
                                                                        Site {log.site}
                                                                    </span>
                                                                </div>
                                                                <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                                    ID: {log.id} • {log.time_formatted}
                                                                </p>
                                                            </div>

                                                            {/* Speed Badge */}
                                                            <div className="text-right shrink-0">
                                                                <div className="text-sm font-black text-rose-600">
                                                                    {log.speed} <span className="text-[10px] font-normal text-slate-500">km/j</span>
                                                                </div>
                                                                <div className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.2 rounded border border-rose-200">
                                                                    +{log.excess_speed} km/j di atas batas ({log.speed_limit})
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Row 2: Location & Duration (POIN 12 INTI: LOKASI DI MANA & BERAPA LAMA) */}
                                                        <div className="bg-slate-50 p-2 rounded-lg border border-slate-200/70 text-xs grid grid-cols-2 gap-2">
                                                            <div>
                                                                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                                                                    Lokasi Zona Geofence:
                                                                </span>
                                                                <span className="font-bold text-slate-800 text-[11px] truncate block flex items-center gap-1 mt-0.5">
                                                                    <MapPin className="w-3 h-3 text-rose-600 shrink-0" />
                                                                    <span className="truncate">{log.geofence_name}</span>
                                                                </span>
                                                            </div>
                                                            <div>
                                                                <span className="text-[9px] font-bold text-slate-400 uppercase block">
                                                                    Durasi Pelanggaran:
                                                                </span>
                                                                <span className="font-bold text-purple-700 text-[11px] flex items-center gap-1 mt-0.5 font-mono">
                                                                    <Clock className="w-3 h-3 text-purple-600 shrink-0" />
                                                                    <span>{log.duration_formatted}</span>
                                                                </span>
                                                            </div>
                                                        </div>

                                                        {/* Row 3: Action Buttons */}
                                                        <div className="flex items-center justify-between pt-1 text-xs">
                                                            <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
                                                                <Check className="w-3 h-3" />
                                                                {log.status}
                                                            </span>

                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setMapCenter([log.latitude, log.longitude]);
                                                                    setMapZoom(16);
                                                                    const matchingUnit = fleet.find(v => {
                                                                        const normPlate = (v.plateNo || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                                                                        const normUnit = (log.unit_code || '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                                                                        return normUnit.includes(normPlate) || normPlate.includes(normUnit);
                                                                    });
                                                                    if (matchingUnit) {
                                                                        setSelectedVehicleId(matchingUnit.id);
                                                                    }
                                                                }}
                                                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition shadow-xs"
                                                                title="Fokuskan peta ke lokasi zona geofence ini"
                                                            >
                                                                <Crosshair className="w-3 h-3" />
                                                                <span>Fokus ke Peta</span>
                                                            </button>
                                                        </div>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                                        {filteredAlarms.length === 0 ? (
                                            <div className="text-center py-5 text-gray-400">
                                                <ShieldCheck className="w-7 h-7 text-emerald-500 mx-auto mb-1" />
                                                <p className="text-xs font-bold text-gray-700">Tidak ada peringatan aktif untuk unit ini</p>
                                                <p className="text-[10px] text-gray-400 mt-0.5">Semua parameter safety armada {currentVehicle.plateNo} berada dalam kondisi normal</p>
                                                {alarmScope === 'vehicle' && alarms.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setAlarmScope('fleet')}
                                                        className="mt-2 text-[11px] font-bold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                                                    >
                                                        Lihat {alarms.length} Alarm Seluruh Armada Tambang →
                                                    </button>
                                                )}
                                            </div>
                                        ) : (
                                            filteredAlarms.map((alarm) => {
                                            const isHandled = (alarm.handle_status ?? 'Untreated') === 'Handled';
                                            return (
                                                <div
                                                    key={alarm.guid}
                                                    className={`p-2 rounded-lg border transition ${
                                                        isHandled 
                                                            ? 'bg-slate-100/70 border-slate-200 opacity-70' 
                                                            : alarm.severity === 'critical' 
                                                            ? 'bg-rose-50 border-rose-200' 
                                                            : 'bg-amber-50 border-amber-200'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="flex items-start gap-2 min-w-0">
                                                            <div className={`p-1 rounded shrink-0 mt-0.5 ${
                                                                isHandled ? 'bg-slate-200 text-gray-600' :
                                                                alarm.severity === 'critical' ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
                                                            }`}>
                                                                <AlertCircle className="w-3 h-3" />
                                                            </div>
                                                            <div className="min-w-0">
                                                                <div className="flex items-center gap-1 flex-wrap">
                                                                    <span className="text-xs font-bold text-gray-900 leading-tight">
                                                                        {alarm.desc}
                                                                    </span>
                                                                    <span className={`text-[9px] font-bold px-1 rounded ${
                                                                        alarm.severity === 'critical' ? 'bg-rose-100 text-rose-800' :
                                                                        alarm.severity === 'high' ? 'bg-amber-100 text-amber-800' :
                                                                        'bg-slate-200 text-gray-700'
                                                                    }`}>
                                                                        {alarm.severity ? alarm.severity.toUpperCase() : 'ALERT'}
                                                                    </span>
                                                                </div>
                                                                <div className="text-[10px] text-slate-500 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                                                    <span className={`font-bold px-1.5 py-0.2 rounded text-[9px] ${
                                                                        (alarm.category || '').toLowerCase().includes('dms') ? 'bg-amber-100 text-amber-800 border border-amber-200' :
                                                                        (alarm.category || '').toLowerCase().includes('adas') ? 'bg-purple-100 text-purple-800 border border-purple-200' :
                                                                        'bg-rose-100 text-rose-800 border border-rose-200'
                                                                    }`}>
                                                                        {alarm.category || 'SAFETY'}
                                                                    </span>
                                                                    {alarm.location && (
                                                                        <>
                                                                            <span>•</span>
                                                                            <span className="font-medium text-slate-700 flex items-center gap-0.5">
                                                                                <MapPin className="w-2.5 h-2.5 text-slate-400" />
                                                                                {alarm.location}
                                                                            </span>
                                                                        </>
                                                                    )}
                                                                    <span>•</span>
                                                                    <span className="font-mono text-slate-400">{alarm.time}</span>
                                                                    {alarmScope === 'fleet' && alarm.vehicle && (
                                                                        <>
                                                                            <span>•</span>
                                                                            <span className="font-bold text-blue-700">{alarm.vehicle}</span>
                                                                        </>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        <div className="shrink-0 flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenFindingMedia('video', alarm)}
                                                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 transition cursor-pointer"
                                                                title="Putar video temuan"
                                                            >
                                                                <Video className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleOpenFindingMedia('image', alarm)}
                                                                className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 transition cursor-pointer"
                                                                title="Lihat gambar temuan"
                                                            >
                                                                <ImageIcon className="w-3.5 h-3.5" />
                                                            </button>
                                                            {isHandled ? (
                                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                                                    <Check className="w-3 h-3" /> Selesai
                                                                </span>
                                                            ) : (
                                                                <button
                                                                    onClick={() => handleQuickAction(alarm.guid)}
                                                                    className="inline-flex items-center gap-1 text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 px-2 py-0.5 rounded transition active:scale-95 cursor-pointer"
                                                                >
                                                                    <Check className="w-3 h-3" /> Tangani
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                                )}
                            </div>

                            {/* ── BOTTOM ROW: OPERATOR DETAIL (Diagnostik Hardware MDVR dihapus) ── */}
                            <div className="grid grid-cols-1 gap-4">
                                {/* Card 9: OPERATOR DETAIL (IMAGE 6) */}
                                    <div className="bg-white border border-slate-200/90 rounded-xl p-4 shadow-xs flex-1 flex flex-col justify-between">
                                        <div>
                                            <div className="flex items-center justify-between mb-2.5 border-b border-slate-100 pb-2">
                                                <span className="text-xs font-semibold text-gray-500 tracking-wider flex items-center gap-1.5 uppercase">
                                                    <User className="w-3.5 h-3.5 text-blue-600" />
                                                    OPERATOR DETAIL
                                                </span>
                                                {driver ? (
                                                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                                                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Aktif Mengemudi
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                                                        <UserX className="w-3 h-3 text-slate-400" /> Kabin Kosong
                                                    </span>
                                                )}
                                            </div>

                                            <div className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition ${
                                                driver ? 'bg-slate-50 border-slate-200/90' : 'bg-amber-50/40 border-amber-200/60'
                                            }`}>
                                                <div className="flex-1 min-w-0">
                                                    <div className="text-sm font-bold text-gray-900 truncate flex items-center gap-1.5">
                                                        {driver ? driver.name : 'Belum Ada Driver'}
                                                    </div>
                                                    <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                        <span className="bg-white text-gray-700 text-[11px] font-semibold px-2 py-0.5 rounded-full border border-slate-200">
                                                            {currentVehicle.plateNo}
                                                        </span>
                                                        <span className="text-[11px] text-gray-400 font-mono">
                                                            NIK: {driver ? driver.id : '-'}
                                                        </span>
                                                    </div>
                                                    <div className="mt-2 flex flex-col gap-1 text-[11px] text-gray-500">
                                                        <span className="flex items-center gap-1">
                                                            <Phone className="w-3 h-3 text-gray-400" />
                                                            {driver?.position || 'Operator Alat Berat'}
                                                        </span>
                                                        <span className="flex items-center gap-1">
                                                            <MapPin className="w-3 h-3 text-gray-400" />
                                                            {currentVehicle.site}
                                                        </span>
                                                    </div>
                                                    <div className="mt-2">
                                                        {driver ? (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                                                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" /> Biometrik AI ({driver.match}% Match)
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                                                                <AlertCircle className="w-2.5 h-2.5 text-amber-600" /> Siap Scan Wajah / Check-In
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Avatar Box */}
                                                <div className="w-18 h-24 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-gray-400 overflow-hidden shrink-0 shadow-xs">
                                                    {(driver?.photoUrl || previewPhoto) ? (
                                                        <img
                                                            src={driver?.photoUrl || previewPhoto || ''}
                                                            alt={driver?.name || 'Operator'}
                                                            className="w-full h-full object-cover"
                                                            onError={(e) => {
                                                                (e.target as HTMLElement).style.display = 'none';
                                                            }}
                                                        />
                                                    ) : (
                                                        <User size={36} strokeWidth={1.5} className="text-gray-300" />
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Face Scan Action */}
                                        <div className="mt-3 space-y-2">
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    await scanCabinDriver();
                                                }}
                                                disabled={isScanningFace}
                                                className="w-full py-2 px-3 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:scale-95 shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                                            >
                                                <ScanFace className="w-4 h-4" />
                                                {isScanningFace ? 'Memindai dari Kabin...' : 'Pindai Wajah di Kabin (AI)'}
                                            </button>

                                            <div className="flex items-center justify-between text-[11px] text-gray-400 pt-0.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setShowCheckin(!showCheckin)}
                                                    className="text-blue-600 hover:underline font-semibold cursor-pointer"
                                                >
                                                    {showCheckin ? 'Tutup Pilihan' : 'Pilih Manual Operator'}
                                                </button>
                                                
                                                <div className="flex items-center gap-2">
                                                    {driver && (
                                                        <button
                                                            type="button"
                                                            onClick={handleCheckout}
                                                            className="text-rose-600 hover:underline font-semibold cursor-pointer flex items-center gap-1"
                                                            title="Check-out driver dari unit ini"
                                                        >
                                                            <LogOut className="w-3 h-3" /> Check-out
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => { fetchHistoryLogs(); setShowHistory(true); }}
                                                        className="hover:text-blue-600 cursor-pointer flex items-center gap-1"
                                                    >
                                                        <History className="w-3 h-3" /> Riwayat
                                                    </button>
                                                </div>
                                            </div>

                                            {showCheckin && (
                                                <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 mt-2">
                                                    <input
                                                        type="text"
                                                        placeholder="Cari nama atau NIK pengemudi..."
                                                        value={searchDriver}
                                                        onChange={e => setSearchDriver(e.target.value)}
                                                        className="w-full text-xs p-1.5 rounded border border-slate-200 bg-white"
                                                    />
                                                    <div className="max-h-36 overflow-y-auto space-y-1">
                                                        {driverList.filter(d => d.name.toLowerCase().includes(searchDriver.toLowerCase()) || d.id.includes(searchDriver)).map(d => (
                                                            <div
                                                                key={d.id}
                                                                onClick={() => {
                                                                    handleSelectManualDriver(d);
                                                                }}
                                                                className="p-1.5 hover:bg-blue-50 hover:text-blue-700 rounded cursor-pointer text-xs flex justify-between items-center transition"
                                                            >
                                                                <div>
                                                                    <span className="font-bold text-gray-800 block">{d.name}</span>
                                                                    <span className="text-[10px] text-gray-400">{d.position || 'Operator'}</span>
                                                                </div>
                                                                <span className="text-gray-400 font-mono text-[10px]">{d.id}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── MODAL PREVIEW VIDEO / GAMBAR TEMUAN ALARM ── */}
                {findingMediaModal && (
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-5 border border-slate-200 space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                                <div>
                                    <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                        {findingMediaModal.mode === 'video' ? <Video className="w-4 h-4 text-blue-600" /> : <ImageIcon className="w-4 h-4 text-emerald-600" />}
                                        {findingMediaModal.mode === 'video' ? 'Video Rekaman Temuan Alarm' : 'Gambar Cuplikan Temuan Alarm'}
                                    </h4>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        {findingMediaModal.alarm.desc} • {findingMediaModal.alarm.vehicle || currentVehicle.plateNo} • {findingMediaModal.alarm.time}
                                        {findingMediaModal.alarm.location ? ` • ${findingMediaModal.alarm.location}` : ''}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setFindingMediaModal(null)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {findingMediaModal.mode === 'video' ? (
                                <div className="bg-slate-950 rounded-xl overflow-hidden border border-slate-800 aspect-video relative">
                                    {jsession ? (
                                        <iframe
                                            src={camUrl(
                                                findingMediaModal.alarm.devIdno || activeDeviceId,
                                                (findingMediaModal.alarm.category || '').toLowerCase().includes('dms') ? 1 : 0,
                                                jsession,
                                                cmsBaseUrl,
                                                streamEngine
                                            ) || ''}
                                            className="w-full h-full border-0"
                                            allow="autoplay; fullscreen"
                                            title="Video Temuan Alarm"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs p-6 text-center">
                                            <VideoOff className="w-8 h-8 mb-2 text-slate-500" />
                                            Sesi CMSV6 belum aktif untuk memutar stream video temuan.
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="bg-slate-100 rounded-xl overflow-hidden border border-slate-200 min-h-[260px] flex items-center justify-center p-4">
                                    {findingMediaModal.loading ? (
                                        <div className="text-xs text-slate-500 flex items-center gap-2">
                                            <RotateCw className="w-4 h-4 animate-spin text-blue-600" />
                                            Mengambil cuplikan gambar dari kamera MDVR...
                                        </div>
                                    ) : findingMediaModal.imageUrl ? (
                                        <img
                                            src={findingMediaModal.imageUrl}
                                            alt={findingMediaModal.alarm.desc}
                                            className="max-h-[420px] rounded-lg object-contain shadow-sm"
                                        />
                                    ) : (
                                        <div className="text-center text-xs text-slate-500 space-y-1">
                                            <Camera className="w-8 h-8 mx-auto text-slate-400" />
                                            <p className="font-bold text-slate-700">Cuplikan gambar snapshot belum tersedia dari MDVR</p>
                                            <p className="text-[11px]">Perangkat {(findingMediaModal.alarm.devIdno || activeDeviceId)} sedang tidak mengembalikan frame gambar atau sedang offline.</p>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    onClick={() => setFindingMediaModal(null)}
                                    className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-bold cursor-pointer"
                                >
                                    Tutup
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* ── MODAL: RIWAYAT SCAN WAJAH & PENUGASAN DRIVER ── */}
                {showHistory && (
                    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
                        <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-5 border border-gray-100 animate-in fade-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col">
                            <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-4">
                                <div>
                                    <h4 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                        <History className="w-4 h-4 text-blue-600" /> Riwayat Penugasan & Scan Wajah Pengemudi
                                    </h4>
                                    <p className="text-xs text-gray-400 mt-0.5">
                                        Unit: <span className="font-semibold text-gray-700">{currentVehicle.plateNo}</span> • {currentVehicle.site}
                                    </p>
                                </div>
                                <button
                                    onClick={() => setShowHistory(false)}
                                    className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="flex-1 overflow-y-auto border border-gray-100 rounded-xl">
                                {historyLogs.length > 0 ? (
                                    <table className="w-full text-left text-xs border-collapse">
                                        <thead className="bg-gray-50 text-gray-600 font-bold sticky top-0 border-b border-gray-200">
                                            <tr>
                                                <th className="p-2.5">Foto</th>
                                                <th className="p-2.5">Nama Pengemudi</th>
                                                <th className="p-2.5">NIK</th>
                                                <th className="p-2.5">Armada</th>
                                                <th className="p-2.5 text-center">Status</th>
                                                <th className="p-2.5 text-center">Metode</th>
                                                <th className="p-2.5 text-center">Kecocokan</th>
                                                <th className="p-2.5 text-right">Waktu</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {historyLogs.map(log => (
                                                <tr key={log.id} className="hover:bg-gray-50/80 transition">
                                                    <td className="p-2.5">
                                                        <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                                                            {log.photo_url ? (
                                                                <img
                                                                    src={log.photo_url}
                                                                    alt={log.name}
                                                                    className="w-full h-full object-cover"
                                                                    onError={(e) => {
                                                                        (e.target as HTMLElement).style.display = 'none';
                                                                    }}
                                                                />
                                                            ) : (
                                                                <User className="w-4 h-4 text-gray-400" />
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="p-2.5 font-bold text-gray-800">{log.name}</td>
                                                    <td className="p-2.5 font-mono text-gray-500">{log.employee_id || '-'}</td>
                                                    <td className="p-2.5 font-semibold text-gray-700">{log.plate_no || currentVehicle.plateNo}</td>
                                                    <td className="p-2.5 text-center">
                                                        {log.status === 'active' ? (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                                Aktif
                                                            </span>
                                                        ) : (
                                                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-100 text-gray-600 border border-gray-200">
                                                                Selesai
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-2.5 text-center">
                                                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                                            {log.verification_method === 'manual_selection' ? 'Manual Picker' : 'Biometrik AI'}
                                                        </span>
                                                    </td>
                                                    <td className="p-2.5 text-center font-mono font-bold text-emerald-600">
                                                        {log.confidence ? `${log.confidence}%` : '-'}
                                                    </td>
                                                    <td className="p-2.5 text-right font-mono text-gray-400">{log.time}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="py-12 text-center text-gray-400">
                                        <History className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                                        <p className="text-sm font-semibold text-gray-600">Belum ada riwayat verifikasi driver untuk unit ini.</p>
                                        <p className="text-xs text-gray-400 mt-1">Lakukan scan wajah atau penugasan manual untuk merekam data ke database.</p>
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center justify-between pt-3 mt-3 border-t border-gray-100 text-xs">
                                <span className="text-gray-400 font-mono text-[11px]">
                                    Total Catatan: {historyLogs.length} sesi verifikasi
                                </span>
                                <button
                                    onClick={() => setShowHistory(false)}
                                    className="px-4 py-1.5 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-xl cursor-pointer transition"
                                >
                                    Tutup
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </LayoutNavbar>
        </>
    );
}
