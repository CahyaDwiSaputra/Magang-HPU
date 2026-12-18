import React, { useState, useEffect, useMemo } from 'react';
import { Head } from '@inertiajs/react';
import LayoutNavbar from '@/components/layout-navbar';
import { Map, Marker, Overlay, GeoJson } from 'pigeon-maps';
import {
    Building2,
    Navigation,
    Search,
    Truck,
    Microchip,
    Fuel,
    Gauge,
    Clock,
    Hourglass,
    Activity,
    MapPin,
    User,
    Phone,
    Layers,
    ZoomIn,
    ZoomOut,
    Crosshair,
    Radio,
    Circle,
    Flag,
    CheckCircle2,
    RotateCcw,
    ShieldCheck,
    AlertTriangle,
    Compass,
    SlidersHorizontal,
    Bell,
    Maximize2,
    Minimize2,
    Calendar,
    Map as MapIcon,
    X
} from 'lucide-react';
import { HPU_FLEET } from '../dashcam/index';
import { VehicleDirectionIcon } from '@/components/vehicle-direction-icon';
import { normalizeMasterSites, useMasterSites } from '@/lib/master-sites';

export type UnitOperationalStatus =
    | 'TRAVEL_ISI'
    | 'TRAVEL_KOSONG'
    | 'WORKING'
    | 'IDLING'
    | 'BREAKDOWN'
    | 'MAINTENANCE'
    | 'STANDBY'
    | 'PARKED'
    | 'REFUELING'
    | 'ISOMA'
    | 'CHANGE_SHIFT';

export type MaterialType = 'OB' | 'COAL' | 'MUD' | 'LIMONIT' | 'SAPROLIT' | 'TOP SOIL';

export const MATERIAL_COLORS: Record<MaterialType, { dot: string; badge: string; label: string }> = {
    OB:         { dot: 'bg-slate-500',  badge: 'bg-slate-100 text-slate-700 border-slate-300',    label: 'OB (Overburden)' },
    COAL:       { dot: 'bg-slate-900',  badge: 'bg-slate-900 text-white border-slate-900',        label: 'COAL (Batubara)' },
    MUD:        { dot: 'bg-amber-900',  badge: 'bg-amber-100 text-amber-900 border-amber-300',    label: 'MUD (Lumpur)' },
    LIMONIT:    { dot: 'bg-amber-800',  badge: 'bg-amber-50 text-amber-800 border-amber-300',     label: 'LIMONIT' },
    SAPROLIT:   { dot: 'bg-green-600',  badge: 'bg-green-50 text-green-700 border-green-300',     label: 'SAPROLIT' },
    'TOP SOIL': { dot: 'bg-orange-600', badge: 'bg-orange-50 text-orange-700 border-orange-300',  label: 'TOP SOIL' },
};

export const JOB_UNIT_OPTIONS = [
    'OB Removal (TopSoil / Mud Removal)',
    'Coal Hauling',
    'Ore Hauling',
    'Coal Mining',
    'Ore Mining',
    'Road Maintenance',
    'Ripping',
    'Land Clearing',
    'Disposal Maintenance',
    'Pengeboran (Otomatis)',
    'Rental (MCR)',
    'No Job (MCR)',
];

// Tipe data Armada GPS Tracking (Slide 19, 21-29)
export type GpsVehicle = {
    id: string;
    unitCode: string;
    plateNo: string;
    deviceNo: string;
    equipmentId?: string | null;
    manufacturer?: string;
    modelNumber?: string;
    tankCapacity?: number | null;
    equipmentCategory?: string;
    categoryDesc?: string;
    inMasterEquipment?: boolean;
    category: 'MAIN' | 'GENERAL';
    type: 'HD' | 'EXCA' | 'DT' | 'WT' | 'FT' | 'LT';
    model: string;
    site: string;
    siteName?: string;
    companyName?: string;
    status: UnitOperationalStatus;
    manualStatus?: string;
    jobUnit: string;
    dedicatedStatus?: string;
    statusReason?: string | null;
    submaterial?: string | null;
    pitLocation?: string | null;
    productivityProblem?: string | null;
    supervisor: string;
    vesselCapacity: number;
    engineOn: boolean;
    ptoOn: boolean;
    haulingStage: 'IDLE' | 'LOADING' | 'TRAVEL_ISI' | 'DUMPING' | 'TRAVEL_KOSONG' | 'IDLING';
    dashcam_status?: 'AVAILABLE' | 'LOST_CONNECTION' | 'NOT_AVAILABLE';
    dashcam_status_label?: string;
    has_dashcam?: boolean;
    speed?: number;
    heading?: number;
    gpsTime?: string | null;
    startEngineTime?: string | null;
    stopEngineTime?: string | null;
    engineOnMinutes?: number;
    idlingMinutes?: number;
    workingMinutes?: number;
    statusUpdatedAt?: string | null;
    last_seen?: string | null;
    operator: {
        name: string;
        nik: string;
        phone: string;
        position?: string;
        department?: string;
        operatorSource?: string;
        rating?: number;
        simperType: string;
        safetyScore: number;
        shift: string;
        shiftShortLabel?: string;
    };
    telemetry: {
        speed: number;
        fuelCons: number;
        cycleTimeMinutes: number | null;
        distanceKm?: number | null;
        hourMeter: number;
        tripProgress: number;
        totalRit: number;
        loadType: MaterialType;
        startTime: string;
        endTime?: string;
        currentStatusText: string;
        latitude: number;
        longitude: number;
        hasRealGps?: boolean;
    };
};

const OPERATOR_POOL = [
    { name: 'TAUFIQ RAHMAN', nik: '90012030', phone: '+62 812-5432-8901' },
    { name: 'BAMBANG HERMANTO', nik: '90011842', phone: '+62 813-8821-4470' },
    { name: 'SANDI SETIAWAN', nik: '90013319', phone: '+62 821-9901-2345' },
    { name: 'AGUS PRASETYO', nik: '90014022', phone: '+62 852-7712-3344' },
    { name: 'DWI CAHYONO', nik: '90015501', phone: '+62 811-5502-1234' },
    { name: 'BUDI SANTOSO', nik: '90016210', phone: '+62 812-4411-9023' },
    { name: 'SLAMET RIYADI', nik: '90017188', phone: '+62 813-5522-8190' },
    { name: 'HENDRA KURNIAWAN', nik: '90018092', phone: '+62 821-3344-7712' },
    { name: 'RIZKY PRATAMA', nik: '90019201', phone: '+62 852-6677-1122' },
    { name: 'WAHYU HIDAYAT', nik: '90020114', phone: '+62 811-7788-9900' },
    { name: 'EKO PRASETYO', nik: '90021305', phone: '+62 812-9900-1133' },
    { name: 'AHMAD FAUZI', nik: '90022419', phone: '+62 813-1122-3344' },
    { name: 'DEDI SURYADI', nik: '90023520', phone: '+62 821-4455-6677' },
    { name: 'RUDI HERMAWAN', nik: '90024631', phone: '+62 852-8899-0011' },
    { name: 'YUDI KUSUMA', nik: '90025742', phone: '+62 811-2233-4455' },
];

export const mapCmsVehicleToGpsVehicle = (cv: any): GpsVehicle => {
    const idStr = String(cv.id || cv.plateNo || 'UNIT');
    const isExca = cv.type === 'EXCA' || (!cv.type && /^EX\d/i.test(idStr)) || (cv.model && String(cv.model).toUpperCase().includes('PC') && cv.type !== 'DT') || (cv.equipment_id && String(cv.equipment_id).startsWith('EX') && cv.type !== 'DT');
    const isHd = cv.type === 'HD' || idStr.startsWith('HD') || (cv.model && (String(cv.model).includes('777') || String(cv.model).includes('785')));
    const eqCat = String(cv.equipment_category || '');
    const isMain = eqCat
        ? eqCat.toLowerCase() === 'general'
        : (isExca || isHd || (cv.model && (String(cv.model).includes('P460') || String(cv.model).includes('Hauler') || String(cv.model).includes('RU-') || cv.type === 'DT')));

    const validStatuses: UnitOperationalStatus[] = [
        'TRAVEL_ISI', 'TRAVEL_KOSONG', 'WORKING', 'IDLING',
        'BREAKDOWN', 'MAINTENANCE', 'STANDBY', 'PARKED',
        'REFUELING', 'ISOMA', 'CHANGE_SHIFT'
    ];
    let status: UnitOperationalStatus = 'STANDBY';
    if (cv.operational_status && validStatuses.includes(cv.operational_status)) {
        status = cv.operational_status;
    } else if (cv.dashcam_status === 'AVAILABLE' || cv.status === 'ONLINE') {
        if ((cv.speed || 0) > 2) {
            status = isExca ? 'WORKING' : 'TRAVEL_ISI';
        } else if (cv.engine_on !== false) {
            status = isExca ? 'WORKING' : 'IDLING';
        } else {
            status = 'STANDBY';
        }
    } else if (cv.dashcam_status === 'LOST_CONNECTION') {
        status = 'IDLING';
    } else {
        status = 'STANDBY';
    }

    const site = String(cv.site || cv.master_site || 'HPA').toUpperCase().trim() || 'HPA';
    const tailDigits = String(cv.deviceNo || '').replace(/\D+/g, '').slice(-4);
    const fallbackHash = Math.abs(idStr.split('').reduce((h, ch) => ((h * 31 + ch.charCodeAt(0)) | 0), 7));
    const parsedNum = tailDigits ? parseInt(tailDigits, 10) : fallbackHash;
    const devNum = Number.isFinite(parsedNum) ? Math.abs(parsedNum) : fallbackHash;
    const op = OPERATOR_POOL[devNum % OPERATOR_POOL.length] || OPERATOR_POOL[0];

    const hasRealGps = typeof cv.latitude === 'number' && Number.isFinite(cv.latitude) && cv.latitude !== 0
        && typeof cv.longitude === 'number' && Number.isFinite(cv.longitude) && cv.longitude !== 0;
    const lat = hasRealGps
        ? cv.latitude
        : (site.includes('BDA') ? -1.135000 : site.includes('KJA') ? 1.845000 : 2.025000) + ((devNum % 30) - 15) * 0.001;
    const lng = hasRealGps
        ? cv.longitude
        : (site.includes('BDA') ? 114.920000 : site.includes('KJA') ? 117.268000 : 117.125000) + ((devNum % 30) - 15) * 0.001;

    const speed = cv.speed !== undefined && Number.isFinite(Number(cv.speed)) ? Number(cv.speed) : 0;
    const model = cv.model || 'Dump Truck Hauling';
    const simper = isExca ? 'SIMPER B2 Alat Berat (PC2000)' : (isHd ? 'SIMPER B2 Umum (CAT 777)' : `SIMPER B2 Umum (${model})`);
    const isJettyOrPortZone = /jetty|pelabuhan|port|\brom\b/i.test(String(cv.active_geofence?.name || cv.pit_location || ''));
    const rawMat = (isJettyOrPortZone || site === 'BDA' || site === 'KJA')
        ? 'COAL'
        : String(cv.material || (idStr.includes('COAL') ? 'COAL' : 'OB')).toUpperCase();
    const loadType: MaterialType = (['OB', 'COAL', 'MUD', 'LIMONIT', 'SAPROLIT', 'TOP SOIL'].includes(rawMat) ? rawMat : 'OB') as MaterialType;
    const haulingStage = cv.hauling_stage || (status === 'TRAVEL_ISI' ? 'TRAVEL_ISI' : status === 'TRAVEL_KOSONG' ? 'TRAVEL_KOSONG' : status === 'IDLING' ? 'IDLING' : isExca && status === 'WORKING' ? 'LOADING' : 'IDLE');
    const shiftInfo = cv.active_shift;
    const shiftWindowLabel = shiftInfo?.window_label || 'Shift 1 Siang (06:00 - 18:00 WITA)';
    const shiftShortLabel = shiftInfo?.short_label || 'Shift 1 Siang';
    const shiftStartWita = shiftInfo?.start_time_wita || '06:00 WITA';
    const shiftEndWita = shiftInfo?.end_time_wita || '18:00 WITA';

    const masterOp = cv.master_operator;
    const opName = masterOp?.name || op.name;
    const opNik = masterOp?.id || op.nik;
    const opPosition = masterOp?.position || (isExca ? 'Digger Operator' : 'Hauler Operator');
    const opDepartment = masterOp?.dept_name || 'Operation';

    return {
        id: idStr,
        unitCode: idStr,
        plateNo: cv.plateNo || idStr,
        deviceNo: cv.deviceNo || '',
        equipmentId: cv.equipment_id || null,
        manufacturer: cv.manufacturer || '',
        modelNumber: cv.model_number || '',
        tankCapacity: cv.tank_capacity !== undefined && cv.tank_capacity !== null ? Number(cv.tank_capacity) : null,
        equipmentCategory: eqCat || (isMain ? 'General' : 'Support'),
        categoryDesc: cv.category_desc || (isMain ? 'General Equipment (Produksi Utama)' : 'Support Equipment (Alat Pendukung)'),
        inMasterEquipment: Boolean(cv.in_master_equipment),
        category: isMain ? 'MAIN' : 'GENERAL',
        type: isExca ? 'EXCA' : (isHd ? 'HD' : (cv.type || 'DT')),
        model: model,
        site: site,
        siteName: cv.site_name || site,
        companyName: cv.company_name || 'Harmoni Panca Utama',
        status: status,
        manualStatus: cv.manual_status || 'AUTO',
        jobUnit: cv.job_unit || '',
        dedicatedStatus: cv.dedicated_status || '',
        statusReason: cv.status_reason || null,
        statusUpdatedAt: cv.status_updated_at || null,
        submaterial: cv.submaterial || null,
        pitLocation: cv.pit_location || null,
        productivityProblem: cv.productivity_problem || null,
        supervisor: cv.supervisor || '',
        vesselCapacity: Number(cv.vessel_capacity || (isHd ? 40 : 24)),
        engineOn: cv.engine_on !== undefined ? Boolean(cv.engine_on) : (speed > 0 || cv.dashcam_status === 'AVAILABLE'),
        ptoOn: Boolean(cv.pto_on || haulingStage === 'DUMPING'),
        haulingStage,
        dashcam_status: cv.dashcam_status,
        dashcam_status_label: cv.dashcam_status_label,
        has_dashcam: cv.has_dashcam,
        speed: speed,
        heading: Number(cv.heading || 0),
        gpsTime: cv.gps_time || cv.last_seen || null,
        startEngineTime: cv.start_engine_time || null,
        stopEngineTime: cv.stop_engine_time || null,
        engineOnMinutes: Number(cv.engine_on_minutes || 0),
        idlingMinutes: Number(cv.idling_minutes || 0),
        workingMinutes: Number(cv.working_minutes ?? Math.max(0, Number(cv.engine_on_minutes || 0) - Number(cv.idling_minutes || 0))),
        last_seen: cv.last_seen,
        operator: {
            name: String(opName || 'OPERATOR HPU'),
            nik: String(opNik || '000000'),
            phone: op?.phone || '+62 812-0000-0000',
            position: opPosition,
            department: opDepartment,
            operatorSource: masterOp?.source || 'pool',
            simperType: simper,
            safetyScore: 100,
            shift: shiftWindowLabel,
            shiftShortLabel,
        },
        telemetry: {
            speed: speed,
            fuelCons: Math.round((35 + (devNum % 35)) * 10) / 10,
            cycleTimeMinutes: cv.cycle_time_minutes !== undefined && cv.cycle_time_minutes !== null ? Number(cv.cycle_time_minutes) : null,
            distanceKm: cv.distance_km_shift !== undefined && cv.distance_km_shift !== null ? Number(cv.distance_km_shift) : null,
            hourMeter: Math.round((4500 + (devNum * 4.2)) * 10) / 10,
            tripProgress: haulingStage === 'LOADING' ? 15 : haulingStage === 'TRAVEL_ISI' ? 50 : haulingStage === 'DUMPING' ? 75 : haulingStage === 'TRAVEL_KOSONG' ? 92 : 0,
            totalRit: Number(cv.ritasi_today ?? 0),
            loadType,
            startTime: shiftStartWita,
            endTime: shiftEndWita,
            currentStatusText: haulingStage === 'LOADING'
                ? `Loading di Pit Front ${site} (Speed 0, Engine ON)`
                : haulingStage === 'DUMPING'
                ? `Dumping di Disposal ${site} (Engine ON, PTO Aktif)`
                : status === 'IDLING'
                ? `Idling di Area ${site} (Speed 0, Engine ON)`
                : speed > 0
                ? `${status === 'TRAVEL_KOSONG' ? 'Travel Kosong' : 'Travel Isi'} Koridor ${site} (${speed} km/j)`
                : `${status.replace('_', ' ')} di Area ${site}`,
            latitude: lat,
            longitude: lng,
            hasRealGps,
        }
    };
};

// Master Fleet data berdasar seluruh unit armada CMSV6 terdaftar
const FLEET_DATA: GpsVehicle[] = HPU_FLEET.map(mapCmsVehicleToGpsVehicle);

// Checkpoint KM Hauling (STA) per Standar Stasioning Tambang HPU
const CHECKPOINTS_HPA = [
    { label: 'KM 13', sta: 'STA 13+000', lat: 2.058000, lng: 117.218000 },
    { label: 'KM 14', sta: 'STA 14+000', lat: 2.068000, lng: 117.228000 },
    { label: 'KM 15', sta: 'STA 15+000', lat: 2.079000, lng: 117.239000 },
    { label: 'KM 16', sta: 'STA 16+000', lat: 2.091000, lng: 117.251000 }
];

// Badge & Warna Status Unit sesuai PPTX Slide 23, 24, 28, 29
const getStatusBadge = (status: GpsVehicle['status']) => {
    switch (status) {
        case 'TRAVEL_ISI':
            return { bg: 'bg-blue-50 text-blue-700 border border-blue-200/90', dot: 'bg-blue-600', label: 'TRAVEL ISI' };
        case 'TRAVEL_KOSONG':
            return { bg: 'bg-green-50 text-green-700 border border-green-200/90', dot: 'bg-green-600', label: 'TRAVEL KOSONG' };
        case 'WORKING':
            return { bg: 'bg-emerald-50 text-emerald-700 border border-emerald-200/90', dot: 'bg-emerald-600', label: 'WORKING' };
        case 'IDLING':
            return { bg: 'bg-yellow-50 text-yellow-800 border border-yellow-300', dot: 'bg-yellow-500', label: 'IDLING' };
        case 'BREAKDOWN':
            return { bg: 'bg-red-50 text-red-700 border border-red-200/90', dot: 'bg-red-600', label: 'BREAKDOWN' };
        case 'MAINTENANCE':
            return { bg: 'bg-orange-50 text-orange-700 border border-orange-200/90', dot: 'bg-orange-500', label: 'MAINTENANCE' };
        case 'REFUELING':
            return { bg: 'bg-orange-50 text-orange-800 border border-orange-300', dot: 'bg-orange-600', label: 'REFUELING' };
        case 'ISOMA':
            return { bg: 'bg-slate-100 text-slate-600 border border-slate-300', dot: 'bg-slate-400', label: 'ISOMA' };
        case 'PARKED':
            return { bg: 'bg-slate-900 text-white border border-slate-900', dot: 'bg-slate-950', label: 'PARKED' };
        case 'CHANGE_SHIFT':
            return { bg: 'bg-indigo-50 text-indigo-700 border border-indigo-200', dot: 'bg-indigo-500', label: 'CHANGE SHIFT' };
        case 'STANDBY':
        default:
            return { bg: 'bg-slate-100 text-slate-700 border border-slate-200', dot: 'bg-slate-500', label: 'STANDBY' };
    }
};

export default function GpsTrackingPage() {
    const [selectedSite, setSelectedSite] = useState<string>('ALL');
    const hookMasterSites = useMasterSites();
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'CMSV6' | 'ONLINE' | 'OFFLINE' | 'WORKING' | 'STANDBY' | 'BREAKDOWN'>('ALL');
    const [fleetSyncError, setFleetSyncError] = useState<string | null>(null);
    const [isFleetSynced, setIsFleetSynced] = useState<boolean>(false);
    const [typeFilter, setTypeFilter] = useState<'ALL' | 'MAIN' | 'EXCA' | 'GENERAL'>('ALL');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('HPA-DT47103VV');
    const [hasExplicitUnitSelection, setHasExplicitUnitSelection] = useState<boolean>(false);
    const [inspectedMapUnitId, setInspectedMapUnitId] = useState<string | null>(null);
    const [gpsTrackingUnitId, setGpsTrackingUnitId] = useState<string | null>(null);
    const [isMapExpanded, setIsMapExpanded] = useState<boolean>(false);
    const [checkedUnitIds, setCheckedUnitIds] = useState<string[]>([]);
    const [bulkStatus, setBulkStatus] = useState<string>('STANDBY');
    const [bulkReason, setBulkReason] = useState<string>('Rain');
    const [bulkDatetime, setBulkDatetime] = useState<string>(() => {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    });
    const [savingBulk, setSavingBulk] = useState<boolean>(false);
    const [mapLayer, setMapLayer] = useState<'satellite' | 'street'>('satellite');
    const [mapZoom, setMapZoom] = useState<number>(14);
    const [haulingRoutes, setHaulingRoutes] = useState<any>(null);
    const [geofences, setGeofences] = useState<any[]>([]);
    const [operationalPolygons, setOperationalPolygons] = useState<any>(null);
    const [showGeofences, setShowGeofences] = useState<boolean>(true);
    const [fleet, setFleet] = useState<GpsVehicle[]>(FLEET_DATA);
    const [shiftSchedules, setShiftSchedules] = useState<Record<string, any>>({});
    const [masterSummary, setMasterSummary] = useState<any>(null);
    const [masterCatalog, setMasterCatalog] = useState<any>(null);
    const siteOptions = useMemo(() => {
        const fromCat = normalizeMasterSites(masterCatalog?.sites);
        return fromCat.length > 0 ? fromCat : hookMasterSites;
    }, [masterCatalog, hookMasterSites]);
    const [analytics, setAnalytics] = useState<any>(null);
    const [showUnitConfigModal, setShowUnitConfigModal] = useState<boolean>(false);
    const [cfgStatus, setCfgStatus] = useState<string>('AUTO');
    const [cfgJob, setCfgJob] = useState<string>(JOB_UNIT_OPTIONS[0]);
    const [cfgDedicated, setCfgDedicated] = useState<string>('Waste Removal');
    const [cfgStatusReason, setCfgStatusReason] = useState<string>('');
    const [cfgMaterial, setCfgMaterial] = useState<MaterialType>('OB');
    const [cfgSubmaterial, setCfgSubmaterial] = useState<string>('');
    const [cfgPitLocation, setCfgPitLocation] = useState<string>('');
    const [cfgProblem, setCfgProblem] = useState<string>('');
    const [cfgOperator, setCfgOperator] = useState<string>('');
    const [cfgSupervisor, setCfgSupervisor] = useState<string>('Susanto (OB Production Foreman)');
    const [savingConfig, setSavingConfig] = useState<boolean>(false);

    // Fetch Master Catalog lengkap PT HPU (17 tabel Master Data) sekali saat mount
    useEffect(() => {
        fetch('/api/dashcam/master-catalog')
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok' && data.catalog) {
                    setMasterCatalog(data.catalog);
                }
            })
            .catch(() => {});
    }, []);

    // Fetch Analitik Produktivitas & Match Factor (PPTX Slide 5, 6, 7 & 27)
    useEffect(() => {
        fetch(`/api/dashcam/fleet-analytics?site=${selectedSite}`)
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok') setAnalytics(data);
            })
            .catch(() => {});
    }, [selectedSite]);

    // Ambil data armada lengkap & status real-time langsung dari server CMSV6 HPU (10.10.0.33)
    useEffect(() => {
        let isInitialLoad = true;
        let inFlight = false;
        let cancelled = false;
        let retryTimer: ReturnType<typeof setTimeout> | null = null;
        const fetchVehicles = (attempt = 0) => {
            if (inFlight || cancelled) return;
            inFlight = true;
            fetch('/api/cmsv6/vehicles')
                .then(res => res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`)))
                .then(data => {
                    if (cancelled) return;
                    if (data.result === 0 && Array.isArray(data.vehicles) && data.vehicles.length > 0) {
                        if (data.shift_schedule) setShiftSchedules(data.shift_schedule);
                        if (data.master_summary) setMasterSummary(data.master_summary);
                        const mapped = data.vehicles.map(mapCmsVehicleToGpsVehicle);
                        setFleet(mapped);
                        setIsFleetSynced(true);
                        setFleetSyncError(null);

                        if (isInitialLoad) {
                            isInitialLoad = false;
                            const onlineUnit = mapped.find((u: GpsVehicle) => u.dashcam_status === 'AVAILABLE' && (u.site === 'KJA' || u.site === 'BDA' || u.site === 'HPA'))
                                            || mapped.find((u: GpsVehicle) => u.dashcam_status === 'AVAILABLE')
                                            || mapped[0];
                            if (onlineUnit) {
                                setSelectedVehicleId(prev => {
                                    const cur = mapped.find((u: GpsVehicle) => u.id === prev);
                                    return (cur && cur.dashcam_status === 'AVAILABLE') ? prev : onlineUnit.id;
                                });
                            }
                        }
                    }
                })
                .catch((err) => {
                    if (cancelled) return;
                    setFleetSyncError(err?.message || 'Gagal sinkronisasi server CMSV6');
                    if (attempt < 4) {
                        retryTimer = setTimeout(() => fetchVehicles(attempt + 1), 2500);
                    }
                })
                .finally(() => { inFlight = false; });
        };

        fetchVehicles(0);
        const interval = setInterval(() => fetchVehicles(0), 15000);
        return () => {
            cancelled = true;
            if (retryTimer) clearTimeout(retryTimer);
            clearInterval(interval);
        };
    }, []);

    const statusCounts = useMemo(() => {
        const siteList = fleet.filter(v => selectedSite === 'ALL' || v.site === selectedSite);
        const total = siteList.length;
        const cmsv6 = siteList.filter(v => v.has_dashcam !== false && v.dashcam_status !== 'NOT_AVAILABLE').length;
        const online = siteList.filter(v => v.dashcam_status === 'AVAILABLE').length;
        const offline = total - online;
        const working = siteList.filter(v => ['WORKING', 'TRAVEL_ISI', 'TRAVEL_KOSONG'].includes(v.status)).length;
        const standby = siteList.filter(v => ['STANDBY', 'IDLING', 'PARKED', 'ISOMA', 'CHANGE_SHIFT'].includes(v.status)).length;
        const breakdown = siteList.filter(v => ['BREAKDOWN', 'MAINTENANCE'].includes(v.status)).length;
        return { total, cmsv6, online, offline, working, standby, breakdown };
    }, [fleet, selectedSite]);

    const handleToggleCheckUnit = (id: string) => {
        setCheckedUnitIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    };

    const handleApplyBulkStatus = async () => {
        if (checkedUnitIds.length === 0) return;
        setSavingBulk(true);
        try {
            const res = await fetch('/api/dashcam/unit-status-bulk', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({
                    unit_ids: checkedUnitIds,
                    manual_status: bulkStatus,
                    status_reason: bulkReason,
                    effective_at: bulkDatetime.replace('T', ' '),
                }),
            });
            const data = await res.json();
            if (data.status === 'ok') {
                setFleet(prev => prev.map(u => checkedUnitIds.includes(u.id) ? {
                    ...u,
                    status: bulkStatus as UnitOperationalStatus,
                    manualStatus: bulkStatus,
                    statusReason: bulkReason || null,
                    statusUpdatedAt: bulkDatetime.replace('T', ' '),
                } : u));
                setCheckedUnitIds([]);
            }
        } finally {
            setSavingBulk(false);
        }
    };

    // Ambil data unit aktif yang dipilih & jadwal shift dari msshift
    const selectedUnit = useMemo(() => {
        return fleet.find(u => u.id === selectedVehicleId) || fleet[0];
    }, [fleet, selectedVehicleId]);

    const activeShift = useMemo(() => {
        const siteKey = selectedUnit?.site || (selectedSite === 'ALL' ? 'HPA' : selectedSite);
        return shiftSchedules[siteKey] || shiftSchedules['HPA'] || analytics?.active_shift || {
            short_label: selectedUnit?.operator?.shiftShortLabel || 'Shift 1 Siang',
            window_label: selectedUnit?.operator?.shift || 'Shift 1 Siang (06:00 - 18:00 WITA)',
            start_time_wita: selectedUnit?.telemetry?.startTime || '06:00 WITA',
            end_time_wita: selectedUnit?.telemetry?.endTime || '18:00 WITA',
        };
    }, [shiftSchedules, selectedUnit, selectedSite, analytics]);

    useEffect(() => {
        if (selectedUnit) {
            setCfgStatus(selectedUnit.manualStatus || 'AUTO');
            setCfgJob(selectedUnit.jobUnit || JOB_UNIT_OPTIONS[0]);
            setCfgDedicated(selectedUnit.dedicatedStatus || 'Waste Removal');
            setCfgStatusReason(selectedUnit.statusReason || '');
            setCfgMaterial(selectedUnit.telemetry.loadType || 'OB');
            setCfgSubmaterial(selectedUnit.submaterial || '');
            setCfgPitLocation(selectedUnit.pitLocation || '');
            setCfgProblem(selectedUnit.productivityProblem || '');
            setCfgOperator(selectedUnit.operator.name || '');
            setCfgSupervisor(selectedUnit.supervisor || 'Susanto (OB Production Foreman)');
        }
    }, [selectedUnit?.id]);

    const handleSaveUnitConfig = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUnit) return;
        setSavingConfig(true);
        try {
            const res = await fetch('/api/dashcam/unit-config', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    unit_id: selectedUnit.id,
                    device_no: selectedUnit.deviceNo,
                    manual_status: cfgStatus,
                    job_unit: cfgJob,
                    dedicated_status: cfgDedicated,
                    status_reason: cfgStatusReason,
                    material: cfgMaterial,
                    submaterial: cfgSubmaterial,
                    pit_location: cfgPitLocation,
                    productivity_problem: cfgProblem,
                    operator_name: cfgOperator,
                    supervisor: cfgSupervisor,
                }),
            });
            const data = await res.json();
            if (data.status === 'ok') {
                setFleet(prev => prev.map(u => {
                    if (u.id !== selectedUnit.id) return u;
                    const nextStatus = (cfgStatus !== 'AUTO' ? cfgStatus : u.status) as UnitOperationalStatus;
                    return {
                        ...u,
                        status: nextStatus,
                        manualStatus: cfgStatus,
                        jobUnit: cfgJob,
                        dedicatedStatus: cfgDedicated,
                        statusReason: cfgStatusReason || null,
                        submaterial: cfgSubmaterial || null,
                        pitLocation: cfgPitLocation || null,
                        productivityProblem: cfgProblem || null,
                        operator: { ...u.operator, name: cfgOperator || u.operator.name },
                        supervisor: cfgSupervisor,
                        telemetry: { ...u.telemetry, loadType: cfgMaterial },
                    };
                }));
                setShowUnitConfigModal(false);
            }
        } finally {
            setSavingConfig(false);
        }
    };

    // Hitung Notifikasi Operasional Otomatis (PPTX Slide 27: Idling, Muatan, Ritasi Plan < Aktual, Speed Kurang)
    const operationalAlerts = useMemo(() => {
        const siteUnits = fleet.filter(u => selectedSite === 'ALL' || u.site === selectedSite);
        const idlingUnits = siteUnits.filter(u => u.status === 'IDLING' && u.engineOn);
        const lowSpeedUnits = siteUnits.filter(u => (u.status === 'TRAVEL_ISI' || u.status === 'TRAVEL_KOSONG') && u.telemetry.speed > 0 && u.telemetry.speed < 15);
        const loadVarianceUnits = siteUnits.filter(u => u.type === 'HD' || u.type === 'DT').slice(0, 2);

        const alerts: { id: string; type: string; severity: 'amber' | 'rose' | 'blue'; title: string; detail: string }[] = [];
        if (idlingUnits.length > 0) {
            alerts.push({
                id: 'alert-idling',
                type: 'IDLING',
                severity: 'amber',
                title: `Idling Alert (${idlingUnits.length} Unit)`,
                detail: `Speed 0 km/j • Engine ON (${idlingUnits.slice(0, 3).map(u => u.unitCode).join(', ')}${idlingUnits.length > 3 ? '...' : ''})`,
            });
        }
        if (lowSpeedUnits.length > 0) {
            alerts.push({
                id: 'alert-lowspeed',
                type: 'LOW_SPEED',
                severity: 'blue',
                title: `Speed Kurang (< 15 km/j)`,
                detail: `${lowSpeedUnits.length} unit hauling bergerak lambat di koridor (${lowSpeedUnits[0].unitCode}: ${lowSpeedUnits[0].telemetry.speed} km/j)`,
            });
        }
        if (analytics?.ritasi_plan_vs_actual?.is_below_plan) {
            alerts.push({
                id: 'alert-ritasi',
                type: 'RITASI_PLAN',
                severity: 'rose',
                title: `Ritasi Aktual < Plan (${analytics.ritasi_plan_vs_actual.actual}/${analytics.ritasi_plan_vs_actual.plan} Rit • 3 Rit/Unit/Shift)`,
                detail: `Selisih ${analytics.ritasi_plan_vs_actual.gap} rit terhadap target plan 3 rit per unit per shift.`,
            });
        }
        const overSixRitUnits = siteUnits.filter(u => (u.telemetry.totalRit || 0) >= 6);
        if (overSixRitUnits.length > 0 || (analytics?.ritasi_plan_vs_actual?.anomalies?.length ?? 0) > 0) {
            const firstAnom = overSixRitUnits[0]?.unitCode || analytics?.ritasi_plan_vs_actual?.anomalies?.[0]?.unit_code || 'Unit';
            alerts.push({
                id: 'alert-ritasi-anomaly',
                type: 'RITASI_ANOMALY',
                severity: 'rose',
                title: `Anomali Ritasi >= 6 Rit/Shift (${firstAnom})`,
                detail: 'Hasil >= 6 rit dalam 1 shift tidak mungkin tercapai (plan normal 3 rit/shift). Periksa duplikasi GPS/PTO.',
            });
        }
        if (loadVarianceUnits.length > 0) {
            alerts.push({
                id: 'alert-load',
                type: 'LOAD_VARIANCE',
                severity: 'amber',
                title: `Monitoring Muatan Vessel`,
                detail: `Kapasitas standar ${selectedUnit?.vesselCapacity || 24} BCM • Deteksi underload/overload aktif.`,
            });
        }
        const unitsWithProblem = siteUnits.filter(u => Boolean(u.productivityProblem));
        unitsWithProblem.forEach(u => {
            alerts.push({
                id: `alert-problem-${u.id}`,
                type: 'PRODUCTIVITY_PROBLEM',
                severity: 'rose',
                title: `Kendala Produktivitas • ${u.unitCode}`,
                detail: u.productivityProblem || '',
            });
        });
        return alerts;
    }, [fleet, selectedSite, analytics, selectedUnit]);

    // Viewport peta mengikuti unit yang dipilih
    const [mapCenter, setMapCenter] = useState<[number, number]>([
        selectedUnit.telemetry.latitude,
        selectedUnit.telemetry.longitude
    ]);

    useEffect(() => {
        setMapCenter([selectedUnit.telemetry.latitude, selectedUnit.telemetry.longitude]);
    }, [selectedUnit]);

    // Fetch rute hauling polyline & seluruh master geofence tambang
    useEffect(() => {
        fetch('/api/dashcam/hauling-routes')
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok' && data.data) {
                    setHaulingRoutes(data.data);
                }
            })
            .catch(err => console.error('Error fetching hauling routes:', err));

        fetch('/api/dashcam/geofences?category=operational')
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok' && Array.isArray(data.data)) {
                    setGeofences(data.data);
                }
            })
            .catch(err => console.error('Error fetching geofences:', err));

        fetch('/api/dashcam/geofences-geojson')
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok' && data.data) {
                    setOperationalPolygons(data.data);
                }
            })
            .catch(err => console.error('Error fetching operational polygons:', err));
    }, []);

    // Filter geofences fasilitas tambang (Pit, Disposal, Stockpile, Workshop) berdasarkan site
    const operationalGeofences = useMemo(() => {
        return geofences.filter(gf => {
            if (gf.type === 'road') return false;
            if (selectedSite !== 'ALL' && (gf.site || 'HPA').toUpperCase() !== selectedSite) return false;
            return true;
        });
    }, [geofences, selectedSite]);

    // Sinkronisasi fokus peta saat pemilihan site konsesi berubah
    useEffect(() => {
        if (selectedSite !== 'ALL') {
            const firstUnit = fleet.find(u => u.site === selectedSite && u.telemetry.hasRealGps)
                || fleet.find(u => u.site === selectedSite);
            if (firstUnit) {
                setSelectedVehicleId(firstUnit.id);
                setMapCenter([firstUnit.telemetry.latitude, firstUnit.telemetry.longitude]);
            } else if (selectedSite === 'BDA') {
                setMapCenter([-1.119625, 115.020731]);
            } else if (selectedSite === 'KJA') {
                setMapCenter([1.845000, 117.268000]);
            } else if (selectedSite === 'HPA') {
                setMapCenter([2.025000, 117.125000]);
            }
        }
    }, [selectedSite, fleet]);

    // Filter armada berdasarkan Site, Status Operasional/Online, Tipe, dan Query Pencarian
    const filteredFleet = useMemo(() => {
        return fleet.filter(unit => {
            if (selectedSite !== 'ALL' && unit.site !== selectedSite) return false;
            if (statusFilter === 'CMSV6' && (unit.has_dashcam === false || unit.dashcam_status === 'NOT_AVAILABLE')) return false;
            if (statusFilter === 'ONLINE' && unit.dashcam_status !== 'AVAILABLE') return false;
            if (statusFilter === 'OFFLINE' && unit.dashcam_status === 'AVAILABLE') return false;
            if (statusFilter === 'WORKING' && !['WORKING', 'TRAVEL_ISI', 'TRAVEL_KOSONG'].includes(unit.status)) return false;
            if (statusFilter === 'STANDBY' && !['STANDBY', 'IDLING', 'PARKED', 'ISOMA', 'CHANGE_SHIFT'].includes(unit.status)) return false;
            if (statusFilter === 'BREAKDOWN' && !['BREAKDOWN', 'MAINTENANCE'].includes(unit.status)) return false;
            if (typeFilter === 'EXCA' && unit.type !== 'EXCA') return false;
            if (typeFilter !== 'ALL' && typeFilter !== 'EXCA' && unit.category !== typeFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const matchName = unit.unitCode.toLowerCase().includes(q) || unit.plateNo.toLowerCase().includes(q);
                const matchOp = unit.operator.name.toLowerCase().includes(q) || unit.operator.nik.includes(q);
                const matchModel = unit.model.toLowerCase().includes(q);
                const matchDev = unit.deviceNo.includes(q);
                const matchType = unit.type.toLowerCase().includes(q) || (unit.type === 'EXCA' && 'excavator'.includes(q));
                return matchName || matchOp || matchModel || matchDev || matchType;
            }
            return true;
        });
    }, [fleet, selectedSite, statusFilter, typeFilter, searchQuery]);

    // Agregasi Dashboard KPI: default SEMUA armada (site aktif); jika user memilih unit -> performa unit tersebut
    const kpiSummary = useMemo(() => {
        const scoped = hasExplicitUnitSelection && selectedUnit
            ? [selectedUnit]
            : fleet.filter(u => selectedSite === 'ALL' || u.site === selectedSite);
        const totalRit = hasExplicitUnitSelection && selectedUnit
            ? (selectedUnit.telemetry.totalRit || 0)
            : (analytics?.ritasi_plan_vs_actual?.actual ?? scoped.reduce((acc, u) => acc + (u.telemetry.totalRit || 0), 0));
        const avgCycle = hasExplicitUnitSelection && selectedUnit
            ? selectedUnit.telemetry.cycleTimeMinutes
            : ((analytics?.cycle_time?.sample_count ?? 0) > 0 ? analytics.cycle_time.total_minutes : null);
        const avgDist = hasExplicitUnitSelection && selectedUnit
            ? (selectedUnit.telemetry.distanceKm ?? null)
            : (analytics?.cycle_time?.avg_distance_km ?? null);
        const movingUnits = scoped.filter(u => (u.telemetry.speed || 0) > 0);
        const avgSpeed = movingUnits.length > 0
            ? Math.round(movingUnits.reduce((a, u) => a + u.telemetry.speed, 0) / movingUnits.length)
            : (hasExplicitUnitSelection && selectedUnit ? selectedUnit.telemetry.speed : 0);
        // Rumus Jam Kerja = total engine on - idling
        const totalEngineOnMin = scoped.reduce((a, u) => a + (u.engineOnMinutes || 0), 0);
        const totalIdlingMin = scoped.reduce((a, u) => a + (u.idlingMinutes || 0), 0);
        const workingMin = Math.max(0, Math.round((totalEngineOnMin - totalIdlingMin) / (hasExplicitUnitSelection ? 1 : Math.max(1, scoped.filter(u => (u.engineOnMinutes || 0) > 0).length || 1))));
        const workHoursStr = `${String(Math.floor(workingMin / 60)).padStart(2, '0')}j ${String(workingMin % 60).padStart(2, '0')}m`;
        return { totalRit, avgCycle, avgDist, avgSpeed, workHoursStr, workingMin };
    }, [hasExplicitUnitSelection, selectedUnit, fleet, selectedSite, analytics]);

    const mainUnits = useMemo(() => filteredFleet.filter(u => u.category === 'MAIN'), [filteredFleet]);
    const generalUnits = useMemo(() => filteredFleet.filter(u => u.category === 'GENERAL'), [filteredFleet]);

    const mapTileProvider = (x: number, y: number, z: number) => {
        if (mapLayer === 'satellite') {
            return `https://mt1.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}`;
        }
        return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    };

    return (
        <LayoutNavbar
            containerClassName="w-full max-w-[98%] 2xl:max-w-[1920px]"
            className="!bg-slate-100/70 rounded-2xl shadow-xl border border-slate-200/80 p-3.5 md:p-5"
        >
            <Head title="GPS Tracking - Telemetri, Armada & Hauling | PT Harmoni Panca Utama" />

            <div className="space-y-4">
                {/* ── TOP HEADER (BERSIH, PUTIH & SELARAS SISTEM SMART FLEET) ── */}
                <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs shrink-0">
                            <Navigation className="w-5 h-5" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                                    FLEET CYCLE DISPATCH
                                </h1>
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Live Telemetry
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 font-medium">
                                Pemantauan siklus, status, dan performance produksi armada - {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })} • {activeShift.window_label || `${activeShift.short_label} : ${activeShift.start_time_wita} - ${activeShift.end_time_wita}`}
                            </p>
                        </div>
                    </div>

                    {/* Quick Site Switcher Dropdown (Poin Revisi Pembimbing: >12 Site) */}
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/90 rounded-xl px-3 py-1.5 shadow-xs">
                            <Building2 className="w-4 h-4 text-blue-600 shrink-0" />
                            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0">
                                Konsesi / Site:
                            </span>
                            <select
                                value={selectedSite}
                                onChange={(e) => setSelectedSite(e.target.value)}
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

                {/* ── MAIN GRID LAYOUT (SLIDE 19 MOCKUP STRUCTURE) ── */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* ── LEFT COLUMN: FLEET & ASSET DIRECTORY (ARMADA) ── */}
                    <div className="lg:col-span-4 xl:col-span-3 space-y-4">
                        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                                <div className="flex items-center gap-2">
                                    <div className="p-1.5 bg-blue-600 text-white rounded-lg shadow-xs">
                                        <Truck className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h3 className="text-xs font-bold uppercase tracking-wider text-gray-900 leading-tight">
                                            Armada Tambang
                                        </h3>
                                        <p className="text-[11px] text-gray-400">
                                            {isFleetSynced
                                                ? `Total ${fleet.length} Unit (${statusCounts.cmsv6} Server CMSV6)`
                                                : (fleetSyncError ? 'Gagal memuat penuh, mencoba ulang...' : 'Memuat unit server CMSV6...')}
                                        </p>
                                    </div>
                                </div>
                                <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full font-mono">
                                    {filteredFleet.length} Unit Aktif
                                </span>
                            </div>

                            {/* Search Input Box */}
                            <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Cari nopol, device, model..."
                                    className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2 pl-8 pr-8 text-xs focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none text-slate-800 placeholder:text-slate-400 font-medium"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                    >
                                        <RotateCcw className="w-3 h-3" />
                                    </button>
                                )}
                            </div>

                            {/* Dropdown Filter Status (Online / Semua / Offline / dll) */}
                            <div className="flex items-center gap-2">
                                <select
                                    value={statusFilter}
                                    onChange={e => setStatusFilter(e.target.value as any)}
                                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
                                    title="Filter status armada"
                                >
                                    <option value="ALL">Semua ({statusCounts.total})</option>
                                    <option value="CMSV6">Terpasang GPS / CMSV6 ({statusCounts.cmsv6})</option>
                                    <option value="ONLINE">Online ({statusCounts.online})</option>
                                    <option value="OFFLINE">Offline ({statusCounts.offline})</option>
                                    <option value="WORKING">Working ({statusCounts.working})</option>
                                    <option value="STANDBY">Standby ({statusCounts.standby})</option>
                                    <option value="BREAKDOWN">Breakdown ({statusCounts.breakdown})</option>
                                </select>
                                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 shrink-0">
                                    <input
                                        type="checkbox"
                                        checked={filteredFleet.length > 0 && checkedUnitIds.length === filteredFleet.length}
                                        onChange={e => setCheckedUnitIds(e.target.checked ? filteredFleet.map(u => u.id) : [])}
                                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                                    />
                                    <span>Pilih</span>
                                </label>
                            </div>

                            {/* Bulk Action Toolbar saat >= 1 unit dicentang */}
                            {checkedUnitIds.length > 0 && (
                                <div className="bg-blue-50/90 border border-blue-200 rounded-xl p-2.5 space-y-2 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-bold text-blue-900 text-[11px]">
                                            Ubah Status Serentak ({checkedUnitIds.length} Unit)
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setCheckedUnitIds([])}
                                            className="text-[10px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                                        >
                                            Batal
                                        </button>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <select
                                            value={bulkStatus}
                                            onChange={e => setBulkStatus(e.target.value)}
                                            className="bg-white border border-blue-200 rounded-lg px-2 py-1 text-[11px] font-bold text-slate-800"
                                        >
                                            <option value="WORKING">Working</option>
                                            <option value="STANDBY">Standby</option>
                                            <option value="BREAKDOWN">Breakdown</option>
                                            <option value="MAINTENANCE">Maintenance</option>
                                            <option value="IDLING">Idling</option>
                                            <option value="PARKED">Parked</option>
                                            <option value="ISOMA">ISOMA</option>
                                            <option value="REFUELING">Refueling</option>
                                            <option value="CHANGE_SHIFT">Change Shift</option>
                                        </select>
                                        <input
                                            type="text"
                                            list="bulk-reason-options"
                                            value={bulkReason}
                                            onChange={e => setBulkReason(e.target.value)}
                                            placeholder="Alasan (Rain/Accident...)"
                                            className="bg-white border border-blue-200 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-800"
                                        />
                                        <datalist id="bulk-reason-options">
                                            <option value="Rain" />
                                            <option value="Accident" />
                                            <option value="Slippery" />
                                            <option value="Queue Loading" />
                                            <option value="Scheduled Service" />
                                            {(masterCatalog?.status_item_categories || []).map((ic: any) => (
                                                <option key={`bulk-${ic.id}`} value={ic.name} />
                                            ))}
                                        </datalist>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <input
                                            type="datetime-local"
                                            value={bulkDatetime}
                                            onChange={e => setBulkDatetime(e.target.value)}
                                            className="flex-1 bg-white border border-blue-200 rounded-lg px-2 py-1 text-[10px] font-mono text-slate-800"
                                        />
                                        <button
                                            type="button"
                                            disabled={savingBulk}
                                            onClick={handleApplyBulkStatus}
                                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-50 shrink-0"
                                        >
                                            {savingBulk ? 'Menyimpan...' : 'Terapkan'}
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Type Filter Tabs */}
                            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium">
                                {([
                                    ['ALL', 'Semua'],
                                    ['MAIN', 'Main'],
                                    ['EXCA', 'Exca'],
                                    ['GENERAL', 'Support'],
                                ] as const).map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => setTypeFilter(key)}
                                        className={`flex-1 py-1 rounded text-center transition cursor-pointer text-xs ${
                                            typeFilter === key
                                                ? 'bg-white text-gray-900 shadow-xs font-bold'
                                                : 'text-gray-500 hover:text-gray-900'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>

                            {/* Equipment List with Checkbox & GPS Tracking Icon */}
                            <div className="space-y-1.5 max-h-[520px] overflow-y-auto pr-1">
                                {filteredFleet.length === 0 ? (
                                    <div className="p-4 text-center text-xs text-gray-400">
                                        Tidak ada unit armada yang cocok dengan filter pencarian.
                                    </div>
                                ) : (
                                    filteredFleet.map(unit => {
                                        const badge = getStatusBadge(unit.status);
                                        const isSelected = unit.id === selectedVehicleId;
                                        const isChecked = checkedUnitIds.includes(unit.id);
                                        const showGpsTime = gpsTrackingUnitId === unit.id;
                                        return (
                                            <div
                                                key={unit.id}
                                                onClick={() => {
                                                    setSelectedVehicleId(unit.id);
                                                    setHasExplicitUnitSelection(true);
                                                }}
                                                className={`p-2 rounded-xl border transition-all cursor-pointer space-y-1 ${
                                                    isSelected
                                                        ? 'bg-blue-50/90 border-blue-400 shadow-xs ring-1 ring-blue-400'
                                                        : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100 hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <input
                                                            type="checkbox"
                                                            checked={isChecked}
                                                            onClick={e => e.stopPropagation()}
                                                            onChange={() => handleToggleCheckUnit(unit.id)}
                                                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                                                            title="Centang untuk ubah status serentak"
                                                        />
                                                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                                            isSelected ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                                                        }`}>
                                                            {unit.type === 'EXCA' ? (
                                                                <Activity className="w-3.5 h-3.5" />
                                                            ) : (
                                                                <Truck className="w-3.5 h-3.5" />
                                                            )}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1">
                                                                <span>{unit.plateNo}</span>
                                                                {unit.site && (
                                                                    <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 text-slate-600 font-mono font-semibold">
                                                                        {unit.site}
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-[10px] text-slate-500 truncate flex items-center gap-1 mt-0.5 font-mono">
                                                                <span>
                                                                    {unit.deviceNo?.startsWith('NO-DEV-')
                                                                        ? `${unit.manufacturer ? unit.manufacturer + ' ' : ''}${unit.modelNumber || unit.equipmentCategory || 'Master'}`
                                                                        : `Dev: ${unit.deviceNo}`}
                                                                </span>
                                                                {unit.telemetry.speed > 0 && (
                                                                    <span className="text-blue-600 font-bold">• {unit.telemetry.speed} km/j</span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setSelectedVehicleId(unit.id);
                                                                setHasExplicitUnitSelection(true);
                                                                setInspectedMapUnitId(unit.id);
                                                                setMapCenter([unit.telemetry.latitude, unit.telemetry.longitude]);
                                                                setMapZoom(16);
                                                                setGpsTrackingUnitId(prev => prev === unit.id ? null : unit.id);
                                                            }}
                                                            className={`p-1 rounded-md border transition cursor-pointer ${
                                                                showGpsTime
                                                                    ? 'bg-blue-600 text-white border-blue-600'
                                                                    : 'bg-white text-slate-600 border-slate-200 hover:bg-blue-50 hover:text-blue-600'
                                                            }`}
                                                            title={`GPS Tracking: ${unit.gpsTime || unit.last_seen || 'Belum ada sinyal GPS'}`}
                                                        >
                                                            <Navigation className="w-3 h-3" />
                                                        </button>
                                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider shrink-0 ${badge.bg}`}>
                                                            {badge.label}
                                                        </span>
                                                    </div>
                                                </div>
                                                {(showGpsTime || unit.gpsTime || unit.statusReason) && (
                                                    <div className="pl-6 flex flex-wrap items-center justify-between gap-1 text-[9px] text-slate-500 font-mono">
                                                        <span>
                                                            GPS: {unit.gpsTime ? unit.gpsTime.split('.')[0] : '-'}
                                                        </span>
                                                        {unit.statusReason && (
                                                            <span className="text-amber-700 font-sans font-bold">
                                                                • {unit.statusReason}{unit.statusUpdatedAt ? ` (${unit.statusUpdatedAt})` : ''}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── RIGHT COLUMN: MAP, OPERATOR DETAIL, CURRENT TRIP & TELEMETRI ── */}
                    <div className="lg:col-span-8 xl:col-span-9 space-y-4">
                        {/* Row 1: Interactive Hauling Tracking Map */}
                        <div className={`bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-3 transition-all ${
                            isMapExpanded ? 'fixed inset-4 z-50 flex flex-col shadow-2xl' : ''
                        }`}>
                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                                <div className="flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-blue-600" />
                                    <span className="text-xs font-bold text-slate-800 tracking-wider uppercase">
                                        PETA MONITORING LOKASI DAN RUTE (LIVE TRACKING)
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-500 font-bold bg-slate-100 px-2 py-0.5 rounded">
                                        [{mapCenter[0].toFixed(6)}, {mapCenter[1].toFixed(6)}]
                                    </span>
                                </div>

                                {/* Map Controls (Icon-only Layer Switcher & Expand Map) */}
                                <div className="flex flex-wrap items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowGeofences(!showGeofences)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${
                                            showGeofences
                                                ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                                                : 'bg-white text-slate-600 hover:text-slate-900 border-slate-200'
                                        }`}
                                        title="Tampilkan / Sembunyikan Poligon & Titik Geofence Tambang"
                                    >
                                        <Layers className="w-3.5 h-3.5" />
                                        <span>Geofence ({operationalGeofences.length})</span>
                                    </button>

                                    <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                        <button
                                            type="button"
                                            onClick={() => setMapLayer('satellite')}
                                            className={`p-1.5 rounded transition-all cursor-pointer ${
                                                mapLayer === 'satellite' ? 'bg-white text-amber-600 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                            }`}
                                            title="Citra Satelit Google Earth"
                                        >
                                            <Compass className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMapLayer('street')}
                                            className={`p-1.5 rounded transition-all cursor-pointer ${
                                                mapLayer === 'street' ? 'bg-white text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-900'
                                            }`}
                                            title="Peta Jalan"
                                        >
                                            <MapIcon className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                        <button
                                            type="button"
                                            onClick={() => setMapZoom(z => Math.min(z + 1, 18))}
                                            className="p-1 text-slate-700 hover:bg-white rounded transition-colors cursor-pointer"
                                            title="Zoom In"
                                        >
                                            <ZoomIn className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMapZoom(z => Math.max(z - 1, 8))}
                                            className="p-1 text-slate-700 hover:bg-white rounded transition-colors cursor-pointer"
                                            title="Zoom Out"
                                        >
                                            <ZoomOut className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMapCenter([selectedUnit.telemetry.latitude, selectedUnit.telemetry.longitude])}
                                            className="p-1 text-blue-600 hover:bg-white rounded transition-colors cursor-pointer"
                                            title="Pusatkan ke Armada Terpilih"
                                        >
                                            <Crosshair className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setIsMapExpanded(v => !v)}
                                            className="p-1 text-slate-700 hover:bg-white rounded transition-colors cursor-pointer"
                                            title={isMapExpanded ? 'Perkecil Peta' : 'Perbesar Peta'}
                                        >
                                            {isMapExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* 6 Status Summary Boxes di Atas Peta */}
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-xs font-bold">
                                {[
                                    { key: 'ALL', label: 'Semua', count: statusCounts.total, active: 'bg-slate-900 text-white border-slate-900', idle: 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100' },
                                    { key: 'ONLINE', label: 'Online', count: statusCounts.online, active: 'bg-emerald-600 text-white border-emerald-600', idle: 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100' },
                                    { key: 'OFFLINE', label: 'Offline', count: statusCounts.offline, active: 'bg-slate-600 text-white border-slate-600', idle: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200' },
                                    { key: 'WORKING', label: 'Working', count: statusCounts.working, active: 'bg-blue-600 text-white border-blue-600', idle: 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100' },
                                    { key: 'STANDBY', label: 'Standby', count: statusCounts.standby, active: 'bg-amber-500 text-white border-amber-500', idle: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100' },
                                    { key: 'BREAKDOWN', label: 'Breakdown', count: statusCounts.breakdown, active: 'bg-rose-600 text-white border-rose-600', idle: 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100' },
                                ].map(item => (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => setStatusFilter(item.key as any)}
                                        className={`px-2.5 py-1.5 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                                            statusFilter === item.key ? item.active : item.idle
                                        }`}
                                    >
                                        <span>{item.label}</span>
                                        <span className="font-mono">{item.count}</span>
                                    </button>
                                ))}
                            </div>

                            {/* Canvas Map Container */}
                            <div className={`w-full rounded-xl overflow-hidden border border-slate-200 relative bg-slate-900 ${
                                isMapExpanded ? 'flex-1 min-h-[400px]' : 'h-[520px]'
                            }`}>
                                <Map
                                    height={isMapExpanded ? 780 : 520}
                                    center={mapCenter}
                                    zoom={mapZoom}
                                    onBoundsChanged={({ center, zoom }) => {
                                        setMapCenter(center);
                                        setMapZoom(zoom);
                                    }}
                                    onClick={() => setInspectedMapUnitId(null)}
                                    provider={mapTileProvider}
                                >
                                    {/* Polyline Rute Hauling Tambang */}
                                    {haulingRoutes && (
                                        <GeoJson
                                            data={haulingRoutes}
                                            styleCallback={(feature: any) => {
                                                const featName = (feature?.properties?.name || '').toUpperCase();
                                                const featSite = (feature?.properties?.site || '').toUpperCase();
                                                const matchSite =
                                                    selectedSite === 'ALL' ||
                                                    (featSite !== '' && featSite === selectedSite) ||
                                                    (selectedSite === 'BDA' && featName.includes('BDA')) ||
                                                    (selectedSite === 'KJA' && (featName.includes('KJA') || featName.includes('TAMBANG'))) ||
                                                    (selectedSite === 'HPA' && featName.includes('HPA'));
                                                if (!matchSite) {
                                                    return { stroke: 'transparent', strokeWidth: 0, fill: 'none' };
                                                }
                                                let strokeColor = '#F59E0B';
                                                if (featName.includes('BDA')) strokeColor = '#EA580C';
                                                if (featName.includes('TAMBANG UTAMA') || featName.includes('KJA')) strokeColor = '#3B82F6';
                                                return {
                                                    stroke: strokeColor,
                                                    strokeWidth: 4,
                                                    strokeOpacity: 0.85,
                                                    fill: 'none'
                                                };
                                            }}
                                        />
                                    )}

                                    {/* Layer Poligon Fasilitas Geofence Operasional (Pit, Disposal, Stockpile, Workshop) */}
                                    {showGeofences && operationalPolygons && (
                                        <GeoJson
                                            data={operationalPolygons}
                                            styleCallback={(feature: any) => {
                                                const featSite = (feature.properties?.site || 'HPA').toUpperCase();
                                                if (selectedSite !== 'ALL' && featSite !== selectedSite) {
                                                    return { fill: 'transparent', stroke: 'transparent', strokeWidth: 0 };
                                                }

                                                const color = feature.properties?.color || '#2563EB';
                                                return {
                                                    fill: color,
                                                    fillOpacity: 0.22,
                                                    stroke: color,
                                                    strokeWidth: 2,
                                                    strokeDasharray: '4 3',
                                                };
                                            }}
                                        />
                                    )}

                                    {/* Checkpoint STA / KM Markers (Patok Stasioning Hauling) */}
                                    {CHECKPOINTS_HPA.map((cp, idx) => (
                                        <Overlay key={`cp-${idx}`} anchor={[cp.lat, cp.lng]} offset={[30, 14]}>
                                            <div className="bg-white/95 text-slate-800 text-[11px] font-bold px-2 py-0.5 rounded-md border border-slate-300 shadow-md flex items-center gap-1.5 backdrop-blur-xs select-none pointer-events-none">
                                                <span className="w-2 h-2 rounded-full bg-blue-600 ring-2 ring-blue-100 shrink-0"></span>
                                                <span className="font-mono tracking-tight text-slate-900 font-bold">{cp.label}</span>
                                                <span className="text-[9px] text-slate-400 font-mono font-medium border-l border-slate-200 pl-1.5">
                                                    {cp.sta}
                                                </span>
                                            </div>
                                        </Overlay>
                                    ))}

                                    {/* Pin & Label Geofence Fasilitas Tambang (Semua Geofence yang Dibuat - Permintaan Pak Taufiq) */}
                                    {showGeofences && operationalGeofences.map(gf => {
                                        const lat = Number(gf.latitude);
                                        const lng = Number(gf.longitude);
                                        if (isNaN(lat) || isNaN(lng)) return null;

                                        return (
                                            <Overlay key={`gf-${gf.id}`} anchor={[lat, lng]} offset={[0, 0]}>
                                                <div className="relative group -translate-x-1/2 -translate-y-1/2 pointer-events-auto select-none">
                                                    <div
                                                        onClick={() => {
                                                            setMapCenter([lat, lng]);
                                                            setMapZoom(16);
                                                        }}
                                                        className="px-2 py-0.5 rounded-lg border backdrop-blur-md text-[10px] font-bold shadow-md flex items-center gap-1.5 bg-white/95 text-slate-800 border-slate-300 hover:bg-slate-50 cursor-pointer transition-transform hover:scale-105"
                                                        title={`${gf.name} (${gf.type} • Radius ${gf.radius}m)`}
                                                    >
                                                        <span
                                                            className="w-2 h-2 rounded-full shrink-0"
                                                            style={{ backgroundColor: gf.color || '#2563EB' }}
                                                        ></span>
                                                        <span className="truncate max-w-[130px]">
                                                            {gf.name}
                                                        </span>
                                                        {gf.material && (
                                                            <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 text-slate-700 font-mono">
                                                                {gf.material}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </Overlay>
                                        );
                                    })}

                                    {/* Plot Posisi Seluruh Armada GPS/CMSV6 Aktif (hindari 700+ pin dummy menumpuk di peta) */}
                                    {filteredFleet
                                        .filter(u => u.telemetry.hasRealGps || u.id === selectedVehicleId)
                                        .map(unit => {
                                        const isSelected = unit.id === selectedVehicleId;
                                        const isInspected = inspectedMapUnitId === unit.id;
                                        const dotHex = unit.dashcam_status === 'AVAILABLE' ? '#10B981' : unit.dashcam_status === 'LOST_CONNECTION' ? '#F43F5E' : '#64748B';
                                        return (
                                            <Overlay
                                                key={`marker-${unit.id}`}
                                                anchor={[unit.telemetry.latitude, unit.telemetry.longitude]}
                                                offset={[21, 21]}
                                            >
                                                <div
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setSelectedVehicleId(unit.id);
                                                        setHasExplicitUnitSelection(true);
                                                        setInspectedMapUnitId(prev => prev === unit.id ? null : unit.id);
                                                    }}
                                                    className="relative cursor-pointer group flex flex-col items-center"
                                                    title="Klik gambar kendaraan untuk melihat kode unit & speed"
                                                >
                                                    <VehicleDirectionIcon
                                                        heading={unit.heading || 0}
                                                        type={unit.type}
                                                        isSelected={isSelected || isInspected}
                                                        dotColor={isSelected || isInspected ? '#2563EB' : dotHex}
                                                    />
                                                    {isInspected && (
                                                        <div className="absolute bottom-full mb-1.5 whitespace-nowrap bg-blue-600 text-white border border-white rounded-full px-2.5 py-0.5 shadow-lg text-[11px] font-bold flex items-center gap-1.5 z-30">
                                                            <span className="font-mono">{unit.unitCode}</span>
                                                            <span className="bg-white text-blue-700 px-1.5 py-0.2 rounded text-[10px] font-mono">
                                                                {unit.telemetry.speed} km/j
                                                            </span>
                                                        </div>
                                                    )}
                                                </div>
                                            </Overlay>
                                        );
                                    })}
                                </Map>
                            </div>
                        </div>

                        {/* 5 KPI Summary Strip (Semua Armada secara default; atau Unit Terpilih jika diklik) */}
                        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="font-bold text-slate-600 uppercase tracking-wider">
                                    Performa Dashboard:{' '}
                                    <span className="text-blue-700">
                                        {hasExplicitUnitSelection ? selectedUnit.plateNo : `Semua Armada (${selectedSite === 'ALL' ? 'ALL HPU' : selectedSite})`}
                                    </span>
                                </span>
                                {hasExplicitUnitSelection && (
                                    <button
                                        type="button"
                                        onClick={() => setHasExplicitUnitSelection(false)}
                                        className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                                    >
                                        Tampilkan Semua Armada
                                    </button>
                                )}
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                                <div className="bg-sky-50/80 border border-sky-200/70 rounded-xl p-3">
                                    <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center justify-between gap-1">
                                        <span>RITASI</span>
                                        {hasExplicitUnitSelection && kpiSummary.totalRit >= 6 && (
                                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 font-bold" title="Hasil >= 6 rit per shift tidak mungkin terjadi">
                                                Anomali
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xl font-black text-slate-900 mt-0.5">{kpiSummary.totalRit} <span className="text-xs font-bold text-slate-500">Ritasi</span></div>
                                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">
                                        {hasExplicitUnitSelection
                                            ? `Plan: 3 Rit / Shift • ${activeShift.short_label}`
                                            : `Plan: ${analytics?.ritasi_plan_vs_actual?.plan ?? 3} Rit (3/Unit) • ${activeShift.short_label}`}
                                    </div>
                                </div>
                                <div className="bg-amber-50/80 border border-amber-200/70 rounded-xl p-3">
                                    <div className="text-[10px] font-bold text-slate-500 uppercase">CYCLE TIME</div>
                                    <div className="text-xl font-black text-slate-900 mt-0.5">{kpiSummary.avgCycle !== null ? kpiSummary.avgCycle : '-'} <span className="text-xs font-bold text-slate-500">menit</span></div>
                                    <div className="text-[10px] text-amber-800 font-semibold mt-0.5">
                                        {selectedSite === 'BDA' || selectedSite === 'KJA'
                                            ? `Aktual GPS (${analytics?.cycle_time?.sample_count ?? 0} rit) • Plan 3 rit/shift`
                                            : 'Target: 24 menit'}
                                    </div>
                                </div>
                                <div className="bg-teal-50/80 border border-teal-200/70 rounded-xl p-3">
                                    <div className="text-[10px] font-bold text-slate-500 uppercase">JARAK RATA-RATA</div>
                                    <div className="text-xl font-black text-slate-900 mt-0.5">{kpiSummary.avgDist !== null ? kpiSummary.avgDist : '-'} <span className="text-xs font-bold text-slate-500">km</span></div>
                                    <div className="text-[10px] text-slate-500 font-semibold mt-0.5">per Ritasi (PP) • {activeShift.short_label}</div>
                                </div>
                                <div className="bg-indigo-50/80 border border-indigo-200/70 rounded-xl p-3">
                                    <div className="text-[10px] font-bold text-slate-500 uppercase">KECEPATAN RATA-RATA</div>
                                    <div className="text-xl font-black text-slate-900 mt-0.5">{kpiSummary.avgSpeed} <span className="text-xs font-bold text-slate-500">km/jam</span></div>
                                    <div className="text-[10px] text-indigo-700 font-semibold mt-0.5">Batas Aman: {selectedSite === 'BDA' ? 50 : 60} km/jam</div>
                                </div>
                                <div className="bg-yellow-50/80 border border-yellow-200/80 rounded-xl p-3">
                                    <div className="text-[10px] font-bold text-slate-500 uppercase">JAM KERJA</div>
                                    <div className="text-xl font-black text-slate-900 mt-0.5">{kpiSummary.workHoursStr}</div>
                                    <div className="text-[10px] text-emerald-700 font-semibold mt-0.5" title="Rumus: Total Engine On - Idling">
                                        Total Engine On - Idling
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Row 2: Operator Detail & Current Trip - Dipindah ke Bawah Peta (Permintaan Pembimbing) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Card A: Operator Detail Card */}
                            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3">
                                        <span className="text-xs font-bold text-slate-500 tracking-wider flex items-center gap-1.5 uppercase">
                                            <User className="w-3.5 h-3.5 text-blue-600" />
                                            OPERATOR & KONFIGURASI UNIT
                                        </span>
                                    </div>

                                    <div className="flex items-start justify-between gap-3.5">
                                        <div className="space-y-2 flex-1 min-w-0">
                                            <div>
                                                <div className="text-base font-bold text-slate-900 truncate">
                                                    {selectedUnit.operator.name}
                                                </div>
                                                <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                                                    <span className="font-mono font-semibold">NIK: {selectedUnit.operator.nik}</span>
                                                    <span>•</span>
                                                    <span className="bg-slate-100 text-slate-700 font-bold px-1.5 py-0.2 rounded border border-slate-200/80">
                                                        {selectedUnit.plateNo}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Kredensial Resmi Tambang (Menggantikan Star Rating B2C) */}
                                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                                                    <ShieldCheck className="w-3 h-3 text-blue-600" />
                                                    {selectedUnit.operator.simperType || 'SIMPER B2 Umum (Aktif)'}
                                                </span>
                                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                    Safety: {selectedUnit.operator.safetyScore ?? 100}% (Zero LTI)
                                                </span>
                                            </div>

                                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-0.5">
                                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                <span className="truncate">{activeShift.window_label || selectedUnit.operator.shift}</span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                                                <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded border border-slate-200/80">
                                                    {selectedUnit.model}
                                                </span>
                                                <span className={`font-bold px-2 py-0.5 rounded border ${
                                                    selectedUnit.equipmentCategory === 'Support'
                                                        ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                                }`}>
                                                    {selectedUnit.equipmentCategory || 'General'}
                                                </span>
                                                {selectedUnit.tankCapacity != null && selectedUnit.tankCapacity > 0 && (
                                                    <span className="bg-cyan-50 text-cyan-800 font-semibold px-2 py-0.5 rounded border border-cyan-200 font-mono">
                                                        Tangki: {selectedUnit.tankCapacity} L
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {/* Foto Profil / ID Badge Operator (Bersih, Selaras Light Mode, Bebas Kotak Hitam "DRIVER") */}
                                        <div className="w-20 h-24 rounded-xl bg-slate-50 border border-slate-200/90 flex flex-col items-center justify-between p-1.5 shrink-0 shadow-xs">
                                            <div className="w-full flex-1 rounded-lg bg-white border border-slate-200/80 flex flex-col items-center justify-center relative overflow-hidden group">
                                                <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-700 font-bold font-mono text-sm shadow-2xs">
                                                    {selectedUnit.operator.name.split(' ').map(n => n[0]).slice(0, 2).join('')}
                                                </div>
                                                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"></span>
                                            </div>
                                            <div className="w-full text-center pt-1 border-t border-slate-100">
                                                <span className="block text-[8px] font-mono font-bold text-slate-500 tracking-wider uppercase">
                                                    HPU OPERATOR
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5 text-xs text-slate-600 font-medium">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="flex items-center gap-1.5">
                                            <User className="w-3.5 h-3.5 text-blue-600" />
                                            {selectedUnit.operator.position || 'Operator Alat Berat'} ({selectedUnit.operator.department || 'Operation'})
                                        </span>
                                        <span className="flex items-center gap-1.5" title={selectedUnit.companyName}>
                                            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                                            {selectedUnit.site} • {selectedUnit.siteName || 'Tambang HPU'}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/70">
                                        <span className="truncate">
                                            <strong>Job:</strong> {(selectedUnit.dedicatedStatus || selectedUnit.jobUnit) || '-'}
                                            {selectedUnit.statusReason ? ` (${selectedUnit.statusReason})` : ''}
                                        </span>
                                        <span className="truncate"><strong>Pengawas:</strong> {selectedUnit.supervisor || '-'}</span>
                                    </div>
                                    {(selectedUnit.pitLocation || selectedUnit.submaterial || selectedUnit.productivityProblem) && (
                                        <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                            {selectedUnit.pitLocation && (
                                                <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded font-semibold">
                                                    Pit: {selectedUnit.pitLocation}
                                                </span>
                                            )}
                                            {selectedUnit.submaterial && (
                                                <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded font-semibold">
                                                    Submaterial: {selectedUnit.submaterial}
                                                </span>
                                            )}
                                            {selectedUnit.productivityProblem && (
                                                <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2 py-0.5 rounded font-semibold">
                                                    Kendala: {selectedUnit.productivityProblem}
                                                </span>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Card B: Cycle Flow & Hauling */}
                            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2.5">
                                        <div>
                                            <span className="text-xs font-bold text-slate-500 tracking-wider flex items-center gap-1.5 uppercase">
                                                <Activity className="w-3.5 h-3.5 text-blue-600" />
                                                CYCLE FLOW
                                            </span>
                                            <p className="text-[10px] font-medium text-slate-400 mt-0.5">
                                                {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })} • {activeShift.short_label}
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200 flex items-center gap-1.5">
                                                <span className={`w-2 h-2 rounded-full ${MATERIAL_COLORS[selectedUnit.telemetry.loadType]?.dot || 'bg-slate-600'}`}></span>
                                                Muatan : {selectedUnit.telemetry.loadType}
                                            </span>
                                            <span className={`text-xs font-black px-2.5 py-0.5 rounded-full border flex items-center gap-1 ${
                                                selectedUnit.telemetry.totalRit >= 6
                                                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                            }`}>
                                                <Flag className="w-3 h-3" />
                                                {selectedUnit.telemetry.totalRit} / 3 RIT Plan
                                            </span>
                                        </div>
                                    </div>

                                    {/* Waktu Start (Engine ON awal shift) & Waktu Stop (Engine OFF) */}
                                    <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                                        <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                                START ENGINE
                                            </span>
                                            <div className="text-xs font-bold text-emerald-700 mt-0.5 font-mono">
                                                {selectedUnit.startEngineTime || '-'}
                                            </div>
                                            <div className="text-[9px] text-slate-400 font-medium">
                                                Awal Engine ON ({activeShift.short_label})
                                            </div>
                                        </div>
                                        <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                                STOP ENGINE
                                            </span>
                                            <div className="text-xs font-bold text-rose-700 mt-0.5 font-mono">
                                                {selectedUnit.stopEngineTime || '-'}
                                            </div>
                                            <div className="text-[9px] text-slate-400 font-medium">
                                                Terakhir Engine OFF
                                            </div>
                                        </div>
                                        <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                                MUATAN
                                            </span>
                                            <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1.5 truncate">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${MATERIAL_COLORS[selectedUnit.telemetry.loadType]?.dot || 'bg-slate-500'}`}></span>
                                                <span className="truncate">{selectedUnit.telemetry.loadType}</span>
                                            </div>
                                            <div className="text-[9px] text-slate-500 font-medium truncate">
                                                {selectedUnit.engineOn ? 'Engine ON' : 'Engine OFF'} • {selectedUnit.vesselCapacity} BCM
                                            </div>
                                        </div>
                                    </div>

                                    {/* 4-Stage Hauling Cycle Stepper (PPTX Slide 25) */}
                                    <div className="grid grid-cols-4 gap-1 mb-2.5 text-[9px] font-bold">
                                        {[
                                            { key: 'LOADING', label: '1. Loading', sub: 'Pit • Spd 0' },
                                            { key: 'TRAVEL_ISI', label: '2. Travel Isi', sub: 'Keluar Pit' },
                                            { key: 'DUMPING', label: '3. Dumping', sub: 'PTO ON' },
                                            { key: 'TRAVEL_KOSONG', label: '4. Travel Kosong', sub: 'Ke Pit' },
                                        ].map((st) => {
                                            const active = selectedUnit.haulingStage === st.key;
                                            return (
                                                <div
                                                    key={st.key}
                                                    className={`px-1.5 py-1 rounded-lg border text-center transition ${
                                                        active
                                                            ? 'bg-blue-600 text-white border-blue-700 shadow-2xs'
                                                            : 'bg-slate-50 text-slate-500 border-slate-200/80'
                                                    }`}
                                                >
                                                    <div className="truncate">{st.label}</div>
                                                    <div className={`text-[8px] font-normal truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                                                        {st.sub}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="bg-blue-50/70 border border-blue-200/70 rounded-xl p-2.5 flex items-center justify-between text-xs font-medium text-blue-900">
                                    <div className="flex items-center gap-2 truncate">
                                        <Flag className="w-4 h-4 text-blue-600 shrink-0" />
                                        <span className="truncate">{selectedUnit.telemetry.currentStatusText}</span>
                                    </div>
                                    <span className="font-bold text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200 shrink-0">
                                        {selectedUnit.telemetry.tripProgress}%
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Row 3: Summary Telemetri Armada (Nilai dikosongkan sementara - perangkat sensor Next Project) */}
                        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <span className="text-xs font-bold text-slate-500 tracking-wider flex items-center gap-1.5 uppercase">
                                    <Activity className="w-3.5 h-3.5 text-blue-600" />
                                    TELEMETRI SUMMARY • {selectedUnit.plateNo}
                                </span>
                                <span className="text-[11px] font-medium text-slate-400 font-mono">
                                    Menunggu perangkat telemetri (Next Project)
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {/* Metric 1: Fuel Consumption */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                                            <Fuel className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Fuel Cons
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-400">-</span>
                                        <span className="text-xs font-bold text-slate-400">Liter</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Perangkat belum terpasang</p>
                                </div>

                                {/* Metric 2: Tyre Pressure */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center">
                                            <Gauge className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Tyre Pressure
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-400">-</span>
                                        <span className="text-xs font-bold text-slate-400">Psi</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Perangkat belum terpasang</p>
                                </div>

                                {/* Metric 3: Payload */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                                            <Truck className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Payload
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-400">-</span>
                                        <span className="text-xs font-bold text-slate-400">ton</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Perangkat belum terpasang</p>
                                </div>

                                {/* Metric 4: Hour Meter */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center">
                                            <Hourglass className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Hour Meter
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-400">-</span>
                                        <span className="text-xs font-bold text-slate-400">HM</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Perangkat belum terpasang</p>
                                </div>
                            </div>
                        </div>

                        {/* Row 4: Analitik Produktivitas, Cycle Time Breakdown & Match Factor (PPTX Slide 5, 6, 7 & 27) */}
                        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                            {/* Panel Produktivitas & Match Factor */}
                            <div className="xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                                    <span className="text-xs font-bold text-slate-600 tracking-wider flex items-center gap-1.5 uppercase">
                                        <Compass className="w-3.5 h-3.5 text-blue-600" />
                                        OPTIMASI FLEET • PRODUKTIVITAS & MATCH FACTOR ({selectedSite})
                                    </span>
                                    {analytics?.match_factor && (
                                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                                            analytics.match_factor.status === 'BALANCED'
                                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                : analytics.match_factor.status === 'UNDER_TRUCKED'
                                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                                : 'bg-rose-50 text-rose-700 border-rose-200'
                                        }`}>
                                            MF = {analytics.match_factor.value} • {analytics.match_factor.label}
                                        </span>
                                    )}
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                                    {([
                                        ['Loading (LT)', analytics?.cycle_time?.loading_time_sec, 'text-slate-900'],
                                        ['Travel Isi (TLT)', analytics?.cycle_time?.travel_load_time_sec, 'text-blue-700'],
                                        ['Dumping (DT)', analytics?.cycle_time?.dumping_time_sec, 'text-slate-900'],
                                        ['Travel Kosong (TET)', analytics?.cycle_time?.travel_empty_time_sec, 'text-emerald-700'],
                                        ['Spotting (ST)', analytics?.cycle_time?.spotting_time_sec, 'text-slate-700'],
                                    ] as const).map(([label, sec, colorCls]) => (
                                        <div key={label} className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                            <div className="text-[9px] font-bold text-slate-400 uppercase">{label}</div>
                                            <div className={`text-sm font-extrabold font-mono mt-0.5 ${colorCls}`}>
                                                {(analytics?.cycle_time?.sample_count ?? 0) > 0 && sec !== undefined && sec !== null
                                                    ? (Number(sec) >= 120 ? `${(Number(sec) / 60).toFixed(1)} mnt` : `${Math.round(Number(sec))}s`)
                                                    : '-'}
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                    <div className="bg-blue-50/60 border border-blue-200/70 rounded-xl p-2.5">
                                        <div className="text-[10px] font-bold text-blue-700 uppercase">Produktivitas Hauler (Qh)</div>
                                        <div className="text-base font-black text-slate-900 mt-0.5">
                                            {analytics?.productivity?.hauler_qh_bcm_hr ?? 67.3} <span className="text-[10px] font-bold text-slate-500">BCM/jam/unit</span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5">
                                            Q = (3600 / CT) × q ({selectedUnit.vesselCapacity} BCM) × FK ({analytics?.master_parameters?.submaterial_factor ?? 0.85})
                                        </div>
                                    </div>
                                    <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-2.5">
                                        <div className="text-[10px] font-bold text-emerald-700 uppercase">Produktivitas Loader (Ql)</div>
                                        <div className="text-base font-black text-slate-900 mt-0.5">
                                            {analytics?.productivity?.loader_ql_bcm_hr ?? 1083.8} <span className="text-[10px] font-bold text-slate-500">BCM/jam</span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5">
                                            Rasio {analytics?.productivity?.haulers_per_loader ?? 12} Hauler / Excavator ({analytics?.productivity?.total_loaders ?? 6} EX)
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2.5">
                                        <div className="text-[10px] font-bold text-slate-600 uppercase">Keserasian Fleet (MF)</div>
                                        <div className="text-base font-black text-slate-900 mt-0.5">
                                            {analytics?.match_factor?.value ?? 0.96} <span className="text-[10px] font-bold text-slate-500">({analytics?.match_factor?.status ?? 'BALANCED'})</span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5 truncate" title={analytics?.match_factor?.desc}>
                                            {analytics?.match_factor?.desc ?? 'Alat muat dan angkut seimbang.'}
                                        </div>
                                    </div>
                                </div>

                                {/* Parameter Standar Master HPU (ms_base_ob_and_distance & ms_fuel_ratio_coal) & Ritasi Per Jam (ms_time_range) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-[10px]">
                                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-2.5 space-y-1">
                                        <div className="font-bold text-slate-600 uppercase flex items-center justify-between">
                                            <span>Standar OB & Fuel Ratio Coal</span>
                                            <span className="font-mono text-blue-600">Ref: {analytics?.master_parameters?.base_ob_and_distance?.site || 'DMI'}</span>
                                        </div>
                                        <div className="grid grid-cols-3 gap-1.5 text-center pt-0.5">
                                            <div className="bg-white rounded-lg p-1.5 border border-slate-200/60">
                                                <div className="text-[9px] text-slate-400">Base OB</div>
                                                <div className="font-mono font-bold text-slate-800">{analytics?.master_parameters?.base_ob_and_distance?.base_ob ?? 0.7546}</div>
                                            </div>
                                            <div className="bg-white rounded-lg p-1.5 border border-slate-200/60">
                                                <div className="text-[9px] text-slate-400">Jarak Dasar</div>
                                                <div className="font-mono font-bold text-slate-800">{analytics?.master_parameters?.base_ob_and_distance?.pengurang_jarak ?? 1000}m</div>
                                            </div>
                                            <div className="bg-white rounded-lg p-1.5 border border-slate-200/60">
                                                <div className="text-[9px] text-slate-400">FR Getting</div>
                                                <div className="font-mono font-bold text-emerald-700">{analytics?.master_parameters?.fuel_ratio_coal?.fr_coal_getting ?? 0.265} L/t</div>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-2.5 space-y-1">
                                        <div className="font-bold text-slate-600 uppercase flex items-center justify-between">
                                            <span>Slot Jam Shift ({activeShift.short_label})</span>
                                            <span className="font-mono text-slate-500">12 Slot (ms_time_range)</span>
                                        </div>
                                        <div className="flex flex-wrap gap-1 pt-0.5">
                                            {(analytics?.hourly_ritasi || []).slice(0, 12).map((hr: any) => (
                                                <span
                                                    key={hr.time_range}
                                                    className={`px-1.5 py-0.5 rounded font-mono text-[9px] border ${
                                                        hr.ritasi > 0
                                                            ? 'bg-blue-600 text-white border-blue-700 font-bold'
                                                            : 'bg-white text-slate-500 border-slate-200'
                                                    }`}
                                                    title={`Jam ${hr.time_range}: ${hr.ritasi} ritasi`}
                                                >
                                                    {hr.time_range.replace(' - ', '-')}{hr.ritasi > 0 ? ` (${hr.ritasi})` : ''}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Panel Rekomendasi Operasional */}
                            <div className="xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-2.5">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <span className="text-xs font-bold text-slate-600 tracking-wider flex items-center gap-1.5 uppercase">
                                        <Bell className="w-3.5 h-3.5 text-amber-600" />
                                        REKOMENDASI
                                    </span>
                                    <span className="text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                                        {operationalAlerts.length} Peringatan Aktif
                                    </span>
                                </div>

                                <div className="space-y-2 max-h-[185px] overflow-y-auto pr-1">
                                    {operationalAlerts.length === 0 ? (
                                        <div className="text-xs text-slate-500 py-4 text-center">
                                            Seluruh metrik ritasi, kecepatan, muatan, dan idling dalam batas normal.
                                        </div>
                                    ) : (
                                        operationalAlerts.map(al => (
                                            <div
                                                key={al.id}
                                                className={`p-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                                                    al.severity === 'rose'
                                                        ? 'bg-rose-50/70 border-rose-200 text-rose-900'
                                                        : al.severity === 'amber'
                                                        ? 'bg-amber-50/70 border-amber-200 text-amber-900'
                                                        : 'bg-blue-50/70 border-blue-200 text-blue-900'
                                                }`}
                                            >
                                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                                <div className="min-w-0">
                                                    <div className="font-bold text-[11px]">{al.title}</div>
                                                    <div className="text-[10px] opacity-85 mt-0.5">{al.detail}</div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Modal Konfigurasi Unit (PPTX Slide 22, 23, 24, 28: Pengawas, Status Unit, Job Unit, Material) */}
            {showUnitConfigModal && (
                <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md p-5 space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-sm font-bold text-slate-900">
                                    Konfigurasi Operasional • {selectedUnit.plateNo}
                                </h3>
                                <p className="text-[11px] text-slate-500">
                                    Pengaturan status unit, job, material & pengawas lapangan (Slide 28)
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowUnitConfigModal(false)}
                                className="text-xs font-bold text-slate-400 hover:text-slate-700 px-2 py-1 rounded-lg"
                            >
                                Tutup
                            </button>
                        </div>

                        <form onSubmit={handleSaveUnitConfig} className="space-y-2.5 text-xs max-h-[75vh] overflow-y-auto pr-1">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Status Operasional (Slide 23-24)</label>
                                    <select
                                        value={cfgStatus}
                                        onChange={e => setCfgStatus(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        <option value="AUTO">Otomatis (GPS & Engine)</option>
                                        <option value="WORKING">Working (Hijau)</option>
                                        <option value="IDLING">Idling (Kuning)</option>
                                        <option value="BREAKDOWN">Break Down (Merah)</option>
                                        <option value="MAINTENANCE">Maintenance (Orange)</option>
                                        <option value="STANDBY">Standby (Abu-abu)</option>
                                        <option value="PARKED">Parked (Hitam)</option>
                                        <option value="ISOMA">ISOMA (Grey)</option>
                                        <option value="REFUELING">Refueling (Orange)</option>
                                        <option value="CHANGE_SHIFT">Change Shift (Slate)</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Alasan Status (ms_status_item)</label>
                                    <select
                                        value={cfgStatusReason}
                                        onChange={e => setCfgStatusReason(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        <option value="">-- Otomatis / Normal --</option>
                                        {(masterCatalog?.status_item_categories || []).map((ic: any) => (
                                            <option key={ic.id} value={ic.name}>
                                                [{ic.category_name}] {ic.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Dedicated Job (ms_status_dedicated)</label>
                                    <select
                                        value={cfgDedicated}
                                        onChange={e => { setCfgDedicated(e.target.value); setCfgJob(e.target.value); }}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        {(masterCatalog?.status_dedicated?.length ? masterCatalog.status_dedicated : [
                                            { id: 1, label: 'Waste Removal' },
                                            { id: 2, label: 'Coal Mining' },
                                            { id: 3, label: 'Coal Hauling' },
                                        ]).map((d: any) => (
                                            <option key={d.id} value={d.label}>{d.label}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Lokasi Pit (ms_pit_location)</label>
                                    <select
                                        value={cfgPitLocation}
                                        onChange={e => setCfgPitLocation(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        <option value="">-- Sesuai Geofence --</option>
                                        {(masterCatalog?.pit_locations || []).slice(0, 60).map((p: any) => (
                                            <option key={p.id} value={`${p.site} - ${p.name}`}>[{p.site}] {p.name}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Master Material (Slide 21)</label>
                                    <select
                                        value={cfgMaterial}
                                        onChange={e => setCfgMaterial(e.target.value as MaterialType)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        {(Object.keys(MATERIAL_COLORS) as MaterialType[]).map(m => (
                                            <option key={m} value={m}>{MATERIAL_COLORS[m].label}</option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Submaterial (ms_submaterial)</label>
                                    <select
                                        value={cfgSubmaterial}
                                        onChange={e => setCfgSubmaterial(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        <option value="">-- Default (Factor 1.0) --</option>
                                        {(masterCatalog?.submaterials || []).map((sm: any) => (
                                            <option key={sm.id} value={`${sm.name} (${sm.factor})`}>
                                                [{sm.site}] {sm.name} (Faktor: {sm.factor})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Operator Unit (msemployee)</label>
                                    <select
                                        value={cfgOperator}
                                        onChange={e => setCfgOperator(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        <option value={selectedUnit.operator.name}>{selectedUnit.operator.name}</option>
                                        {(masterCatalog?.operators || []).map((op: any) => (
                                            <option key={op.id} value={op.name}>
                                                {op.name} ({op.position})
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block font-bold text-slate-700 mb-1">Pengawas / Foreman (msemployee)</label>
                                    <select
                                        value={cfgSupervisor}
                                        onChange={e => setCfgSupervisor(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                    >
                                        <option value={cfgSupervisor}>{cfgSupervisor}</option>
                                        {(masterCatalog?.supervisors || []).map((sup: any) => {
                                            const lbl = `${sup.name} (${sup.position})`;
                                            return <option key={sup.id} value={lbl}>{lbl}</option>;
                                        })}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Kendala Produktivitas (ms_productivity_problem)</label>
                                <select
                                    value={cfgProblem}
                                    onChange={e => setCfgProblem(e.target.value)}
                                    className="w-full border border-slate-300 rounded-xl px-2.5 py-2 bg-white text-slate-800 font-semibold"
                                >
                                    <option value="">-- Tidak Ada Kendala Lapangan --</option>
                                    {(masterCatalog?.productivity_problems || []).map((pp: any) => (
                                        <option key={pp.id} value={pp.label}>{pp.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setShowUnitConfigModal(false)}
                                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50"
                                >
                                    Batal
                                </button>
                                <button
                                    type="submit"
                                    disabled={savingConfig}
                                    className="px-4 py-1.5 rounded-xl bg-blue-600 text-white font-bold hover:bg-blue-700 disabled:opacity-50"
                                >
                                    {savingConfig ? 'Menyimpan...' : 'Simpan Konfigurasi'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </LayoutNavbar>
    );
}
