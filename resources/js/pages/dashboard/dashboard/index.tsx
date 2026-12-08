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
    Bell
} from 'lucide-react';
import { HPU_FLEET } from '../dashcam/index';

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
    category: 'MAIN' | 'GENERAL';
    type: 'HD' | 'EXCA' | 'DT' | 'WT' | 'FT' | 'LT';
    model: string;
    site: 'HPA' | 'BDA';
    status: UnitOperationalStatus;
    manualStatus?: string;
    jobUnit: string;
    supervisor: string;
    vesselCapacity: number;
    engineOn: boolean;
    ptoOn: boolean;
    haulingStage: 'IDLE' | 'LOADING' | 'TRAVEL_ISI' | 'DUMPING' | 'TRAVEL_KOSONG' | 'IDLING';
    dashcam_status?: 'AVAILABLE' | 'LOST_CONNECTION' | 'NOT_AVAILABLE';
    dashcam_status_label?: string;
    has_dashcam?: boolean;
    speed?: number;
    last_seen?: string | null;
    operator: {
        name: string;
        nik: string;
        phone: string;
        rating?: number;
        simperType: string;
        safetyScore: number;
        shift: string;
    };
    telemetry: {
        speed: number;
        fuelCons: number;
        cycleTimeMinutes: number;
        hourMeter: number;
        tripProgress: number;
        totalRit: number;
        loadType: MaterialType;
        startTime: string;
        currentStatusText: string;
        latitude: number;
        longitude: number;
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
    const isExca = cv.type === 'EXCA' || cv.id.startsWith('EX') || (cv.model && cv.model.toUpperCase().includes('PC'));
    const isHd = cv.type === 'HD' || cv.id.startsWith('HD') || (cv.model && (cv.model.includes('777') || cv.model.includes('785')));
    const isMain = isExca || isHd || (cv.model && (cv.model.includes('P460') || cv.model.includes('Hauler') || cv.model.includes('RU-') || cv.type === 'DT'));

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

    const site = (cv.site || 'HPA').toUpperCase().includes('BDA') ? 'BDA' : 'HPA';
    const devNum = parseInt(String(cv.deviceNo || '').slice(-4) || '1000', 10);
    const op = OPERATOR_POOL[devNum % OPERATOR_POOL.length];

    const lat = (typeof cv.latitude === 'number' && !isNaN(cv.latitude) && cv.latitude !== 0) 
        ? cv.latitude 
        : (site === 'BDA' ? -1.135000 + ((devNum % 30) - 15) * 0.001 : 2.052100 + ((devNum % 30) - 15) * 0.001);
    const lng = (typeof cv.longitude === 'number' && !isNaN(cv.longitude) && cv.longitude !== 0) 
        ? cv.longitude 
        : (site === 'BDA' ? 114.920000 + ((devNum % 30) - 15) * 0.001 : 117.214500 + ((devNum % 30) - 15) * 0.001);

    const speed = cv.speed !== undefined ? cv.speed : 0;
    const model = cv.model || 'Dump Truck Hauling';
    const simper = isExca ? 'SIMPER B2 Alat Berat (PC2000)' : (isHd ? 'SIMPER B2 Umum (CAT 777)' : `SIMPER B2 Umum (${model})`);
    const rawMat = String(cv.material || (cv.id.includes('COAL') ? 'COAL' : 'OB')).toUpperCase();
    const loadType: MaterialType = (['OB', 'COAL', 'MUD', 'LIMONIT', 'SAPROLIT', 'TOP SOIL'].includes(rawMat) ? rawMat : 'OB') as MaterialType;
    const haulingStage = cv.hauling_stage || (status === 'TRAVEL_ISI' ? 'TRAVEL_ISI' : status === 'TRAVEL_KOSONG' ? 'TRAVEL_KOSONG' : status === 'IDLING' ? 'IDLING' : isExca && status === 'WORKING' ? 'LOADING' : 'IDLE');

    return {
        id: cv.id,
        unitCode: cv.id,
        plateNo: cv.plateNo || cv.id,
        deviceNo: cv.deviceNo || '',
        category: isMain ? 'MAIN' : 'GENERAL',
        type: isExca ? 'EXCA' : (isHd ? 'HD' : (cv.type || 'DT')),
        model: model,
        site: site as 'HPA' | 'BDA',
        status: status,
        manualStatus: cv.manual_status || 'AUTO',
        jobUnit: cv.job_unit || (cv.id.includes('COAL') ? 'Coal Hauling' : 'OB Removal (TopSoil / Mud Removal)'),
        supervisor: cv.supervisor || 'Rahmat H. (Pengawas Pit)',
        vesselCapacity: Number(cv.vessel_capacity || (isHd ? 40 : 24)),
        engineOn: cv.engine_on !== undefined ? Boolean(cv.engine_on) : (speed > 0 || cv.dashcam_status === 'AVAILABLE'),
        ptoOn: Boolean(cv.pto_on || haulingStage === 'DUMPING'),
        haulingStage,
        dashcam_status: cv.dashcam_status,
        dashcam_status_label: cv.dashcam_status_label,
        has_dashcam: cv.has_dashcam,
        speed: speed,
        last_seen: cv.last_seen,
        operator: {
            name: op.name,
            nik: op.nik,
            phone: op.phone,
            simperType: simper,
            safetyScore: 100,
            shift: 'Shift 1 Siang (06:00 - 18:00 WITA)'
        },
        telemetry: {
            speed: speed,
            fuelCons: Math.round((35 + (devNum % 35)) * 10) / 10,
            cycleTimeMinutes: Math.round((19 + (devNum % 8)) * 10) / 10,
            hourMeter: Math.round((4500 + (devNum * 4.2)) * 10) / 10,
            tripProgress: haulingStage === 'LOADING' ? 15 : haulingStage === 'TRAVEL_ISI' ? 50 : haulingStage === 'DUMPING' ? 75 : haulingStage === 'TRAVEL_KOSONG' ? 92 : 0,
            totalRit: 12 + (devNum % 16),
            loadType,
            startTime: '06:00 WITA',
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
    const [selectedSite, setSelectedSite] = useState<'ALL' | 'HPA' | 'BDA'>('ALL');
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'AVAILABLE' | 'LOST_CONNECTION' | 'NOT_AVAILABLE'>('ALL');
    const [typeFilter, setTypeFilter] = useState<'ALL' | 'MAIN' | 'GENERAL'>('ALL');
    const [searchQuery, setSearchQuery] = useState<string>('');
    const [selectedVehicleId, setSelectedVehicleId] = useState<string>('HPA-DT47103VV');
    const [mapLayer, setMapLayer] = useState<'satellite' | 'street'>('satellite');
    const [mapZoom, setMapZoom] = useState<number>(14);
    const [haulingRoutes, setHaulingRoutes] = useState<any>(null);
    const [geofences, setGeofences] = useState<any[]>([]);
    const [operationalPolygons, setOperationalPolygons] = useState<any>(null);
    const [showGeofences, setShowGeofences] = useState<boolean>(true);
    const [fleet, setFleet] = useState<GpsVehicle[]>(FLEET_DATA);
    const [analytics, setAnalytics] = useState<any>(null);
    const [showUnitConfigModal, setShowUnitConfigModal] = useState<boolean>(false);
    const [cfgStatus, setCfgStatus] = useState<string>('AUTO');
    const [cfgJob, setCfgJob] = useState<string>(JOB_UNIT_OPTIONS[0]);
    const [cfgMaterial, setCfgMaterial] = useState<MaterialType>('OB');
    const [cfgSupervisor, setCfgSupervisor] = useState<string>('Rahmat H. (Pengawas Pit)');
    const [savingConfig, setSavingConfig] = useState<boolean>(false);

    // Fetch Analitik Produktivitas & Match Factor (PPTX Slide 5, 6, 7 & 27)
    useEffect(() => {
        fetch(`/api/dashcam/fleet-analytics?site=${selectedSite}`)
            .then(res => res.json())
            .then(data => {
                if (data.status === 'ok') setAnalytics(data);
            })
            .catch(() => {});
    }, [selectedSite]);

    // Ambil data armada lengkap & status real-time langsung dari server CMSV6 HPU (10.10.0.33) + polling tiap 5 detik
    useEffect(() => {
        let isInitialLoad = true;
        const fetchVehicles = () => {
            fetch('/api/cmsv6/vehicles')
                .then(res => res.json())
                .then(data => {
                    if (data.result === 0 && Array.isArray(data.vehicles) && data.vehicles.length > 0) {
                        const mapped = data.vehicles.map(mapCmsVehicleToGpsVehicle);
                        setFleet(mapped);

                        if (isInitialLoad) {
                            isInitialLoad = false;
                            const onlineUnit = mapped.find((u: GpsVehicle) => u.dashcam_status === 'AVAILABLE' && u.plateNo.startsWith('HPA'))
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
                .catch(() => {});
        };

        fetchVehicles();
        const interval = setInterval(fetchVehicles, 5000);
        return () => clearInterval(interval);
    }, []);

    const statusCounts = useMemo(() => {
        const avail = fleet.filter(v => v.dashcam_status === 'AVAILABLE').length;
        const lost = fleet.filter(v => v.dashcam_status === 'LOST_CONNECTION').length;
        const notAvail = fleet.filter(v => v.dashcam_status === 'NOT_AVAILABLE').length;
        return { avail, lost, notAvail };
    }, [fleet]);

    // Ambil data unit aktif yang dipilih
    const selectedUnit = useMemo(() => {
        return fleet.find(u => u.id === selectedVehicleId) || fleet[0];
    }, [fleet, selectedVehicleId]);

    useEffect(() => {
        if (selectedUnit) {
            setCfgStatus(selectedUnit.manualStatus || 'AUTO');
            setCfgJob(selectedUnit.jobUnit || JOB_UNIT_OPTIONS[0]);
            setCfgMaterial(selectedUnit.telemetry.loadType || 'OB');
            setCfgSupervisor(selectedUnit.supervisor || 'Rahmat H. (Pengawas Pit)');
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
                    material: cfgMaterial,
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
                title: `Ritasi Aktual < Plan (${analytics.ritasi_plan_vs_actual.actual}/${analytics.ritasi_plan_vs_actual.plan} Rit)`,
                detail: `Selisih ${analytics.ritasi_plan_vs_actual.gap} rit terhadap target shift saat ini.`,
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
            const firstUnit = fleet.find(u => u.site === selectedSite);
            if (firstUnit) {
                setSelectedVehicleId(firstUnit.id);
                setMapCenter([firstUnit.telemetry.latitude, firstUnit.telemetry.longitude]);
            } else if (selectedSite === 'BDA') {
                setMapCenter([-1.119625, 115.020731]);
            } else if (selectedSite === 'HPA') {
                setMapCenter([2.045000, 117.200000]);
            }
        }
    }, [selectedSite, fleet]);

    // Filter armada berdasarkan Site, Status Ketersediaan, Tipe, dan Query Pencarian
    const filteredFleet = useMemo(() => {
        return fleet.filter(unit => {
            if (selectedSite !== 'ALL' && unit.site !== selectedSite) return false;
            if (statusFilter !== 'ALL' && unit.dashcam_status !== statusFilter) return false;
            if (typeFilter !== 'ALL' && unit.category !== typeFilter) return false;
            if (searchQuery.trim()) {
                const q = searchQuery.toLowerCase();
                const matchName = unit.unitCode.toLowerCase().includes(q) || unit.plateNo.toLowerCase().includes(q);
                const matchOp = unit.operator.name.toLowerCase().includes(q) || unit.operator.nik.includes(q);
                const matchModel = unit.model.toLowerCase().includes(q);
                const matchDev = unit.deviceNo.includes(q);
                return matchName || matchOp || matchModel || matchDev;
            }
            return true;
        });
    }, [fleet, selectedSite, statusFilter, typeFilter, searchQuery]);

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
                                Pemantauan spasial pergerakan armada, estimasi siklus ritasi, dan koridor hauling 94.5 KM PT Harmoni Panca Utama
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
                                className="bg-white border border-slate-200 text-xs font-bold text-slate-800 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer shadow-xs min-w-[210px]"
                                title="Pilih Site Konsesi Tambang PT HPU"
                            >
                                    <option value="ALL">Semua Site (ALL HPU)</option>
                                    <option value="HPA">Site HPA (Berau)</option>
                                    <option value="BDA">Site BDA (Barito)</option>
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
                                        <p className="text-[11px] text-gray-400">Total {fleet.length} Unit Terdaftar</p>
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

                            {/* Status Ketersediaan / Dashcam Readiness Filters (Persis Dashcam!) */}
                            <div className="grid grid-cols-2 gap-1 text-[10px] font-bold">
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('ALL')}
                                    className={`py-1 px-2 rounded-lg text-center transition cursor-pointer flex items-center justify-between border ${
                                        statusFilter === 'ALL'
                                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                                    }`}
                                >
                                    <span>Semua Unit</span>
                                    <span className="font-mono">{fleet.length}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('AVAILABLE')}
                                    className={`py-1 px-1.5 rounded-lg text-center transition cursor-pointer flex items-center justify-between border ${
                                        statusFilter === 'AVAILABLE'
                                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                    }`}
                                >
                                    <span className="flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                        Live Siap
                                    </span>
                                    <span className="font-mono">{statusCounts.avail}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('LOST_CONNECTION')}
                                    className={`py-1 px-1.5 rounded-lg text-center transition cursor-pointer flex items-center justify-between border ${
                                        statusFilter === 'LOST_CONNECTION'
                                            ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                                            : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                                    }`}
                                >
                                    <span className="flex items-center gap-1">
                                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                        Lost Conn
                                    </span>
                                    <span className="font-mono">{statusCounts.lost}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('NOT_AVAILABLE')}
                                    className={`py-1 px-1.5 rounded-lg text-center transition cursor-pointer flex items-center justify-between border ${
                                        statusFilter === 'NOT_AVAILABLE'
                                            ? 'bg-slate-600 text-white border-slate-600 shadow-xs'
                                            : 'bg-slate-100 text-slate-500 border-slate-200 hover:bg-slate-200'
                                    }`}
                                >
                                    <span>Non-Dashcam</span>
                                    <span className="font-mono">{statusCounts.notAvail}</span>
                                </button>
                            </div>

                            {/* Type Filter Tabs */}
                            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[11px] font-medium">
                                <button
                                    type="button"
                                    onClick={() => setTypeFilter('ALL')}
                                    className={`flex-1 py-1 rounded text-center transition cursor-pointer text-xs ${
                                        typeFilter === 'ALL'
                                            ? 'bg-white text-gray-900 shadow-xs font-bold'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    Semua
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTypeFilter('MAIN')}
                                    className={`flex-1 py-1 rounded text-center transition cursor-pointer text-xs ${
                                        typeFilter === 'MAIN'
                                            ? 'bg-white text-gray-900 shadow-xs font-bold'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    Main Unit
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setTypeFilter('GENERAL')}
                                    className={`flex-1 py-1 rounded text-center transition cursor-pointer text-xs ${
                                        typeFilter === 'GENERAL'
                                            ? 'bg-white text-gray-900 shadow-xs font-bold'
                                            : 'text-gray-500 hover:text-gray-900'
                                    }`}
                                >
                                    Support
                                </button>
                            </div>

                            {/* Equipment List (Sama Persis dengan Dashcam) */}
                            <div className="space-y-1.5 max-h-[500px] overflow-y-auto pr-1">
                                {filteredFleet.length === 0 ? (
                                    <div className="p-4 text-center text-xs text-gray-400">
                                        Tidak ada unit armada yang cocok dengan filter pencarian.
                                    </div>
                                ) : (
                                    filteredFleet.map(unit => {
                                        const badge = getStatusBadge(unit.status);
                                        const isSelected = unit.id === selectedVehicleId;
                                        return (
                                            <div
                                                key={unit.id}
                                                onClick={() => setSelectedVehicleId(unit.id)}
                                                className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                                    isSelected
                                                        ? 'bg-blue-50/90 border-blue-400 shadow-xs ring-1 ring-blue-400'
                                                        : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100 hover:border-slate-300'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                                        isSelected ? 'bg-blue-600 text-white' : 'bg-white border border-slate-200 text-slate-600'
                                                    }`}>
                                                        {unit.type === 'EXCA' ? (
                                                            <Activity className="w-4 h-4" />
                                                        ) : (
                                                            <Truck className="w-4 h-4" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-bold text-slate-900 truncate flex items-center gap-1.5">
                                                            <span>{unit.plateNo}</span>
                                                            {unit.site && (
                                                                <span className="text-[9px] px-1 py-0.2 rounded bg-slate-100 text-slate-600 font-mono font-semibold">
                                                                    {unit.site}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[10px] text-slate-500 truncate flex items-center gap-1 mt-0.5 font-mono">
                                                            <span>Dev: {unit.deviceNo}</span>
                                                            {unit.telemetry.speed > 0 && (
                                                                <span className="text-blue-600 font-bold">• {unit.telemetry.speed} km/j</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <span className={`w-2.5 h-2.5 rounded-full ${
                                                        unit.dashcam_status === 'AVAILABLE' ? 'bg-emerald-500 shadow-xs animate-pulse' :
                                                        unit.dashcam_status === 'LOST_CONNECTION' ? 'bg-rose-500' : 'bg-slate-300'
                                                    }`} title={unit.dashcam_status_label || badge.label}></span>
                                                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0 flex items-center gap-1 ${badge.bg}`}>
                                                        {badge.label}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>

                    {/* ── RIGHT COLUMN: MAP, OPERATOR DETAIL, CURRENT TRIP & TELEMETRI ── */}
                    <div className="lg:col-span-8 xl:col-span-9 space-y-4">
                        {/* Row 1: Interactive Hauling Tracking Map - Peta Diperbesar (Permintaan Pembimbing) */}
                        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <MapPin className="w-4 h-4 text-blue-600" />
                                    <span className="text-xs font-bold text-slate-800 tracking-wider uppercase">
                                        PETA MONITORING KORIDOR HAULING & ARMADA (LIVE TRACKING)
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-500 font-bold bg-slate-100 px-2 py-0.5 rounded">
                                        [{mapCenter[0].toFixed(6)}, {mapCenter[1].toFixed(6)}]
                                    </span>
                                </div>

                                {/* Map Controls */}
                                <div className="flex flex-wrap items-center gap-2">
                                    {/* Toggle Layer Geofence Tambang (Permintaan Pak Taufiq: Semua Geofence Ditampilkan) */}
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
                                        <span>Geofence ({operationalGeofences.length} Zona)</span>
                                    </button>

                                    <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs font-bold">
                                        <button
                                            type="button"
                                            onClick={() => setMapLayer('satellite')}
                                            className={`px-2.5 py-1 rounded transition-all cursor-pointer ${
                                                mapLayer === 'satellite' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                                            }`}
                                        >
                                            Satelit Google Earth
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMapLayer('street')}
                                            className={`px-2.5 py-1 rounded transition-all cursor-pointer ${
                                                mapLayer === 'street' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                                            }`}
                                        >
                                            Peta Jalan
                                        </button>
                                    </div>

                                    <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                                        <button
                                            type="button"
                                            onClick={() => setMapZoom(z => Math.min(z + 1, 18))}
                                            className="p-1 text-slate-700 hover:bg-white rounded transition-colors"
                                            title="Zoom In"
                                        >
                                            <ZoomIn className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMapZoom(z => Math.max(z - 1, 8))}
                                            className="p-1 text-slate-700 hover:bg-white rounded transition-colors"
                                            title="Zoom Out"
                                        >
                                            <ZoomOut className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setMapCenter([selectedUnit.telemetry.latitude, selectedUnit.telemetry.longitude])}
                                            className="p-1 text-blue-600 hover:bg-white rounded transition-colors"
                                            title="Pusatkan ke Armada Terpilih"
                                        >
                                            <Crosshair className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Canvas Map Container */}
                            <div className="w-full h-[520px] rounded-xl overflow-hidden border border-slate-200 relative bg-slate-900">
                                <Map
                                    height={520}
                                    center={mapCenter}
                                    zoom={mapZoom}
                                    onBoundsChanged={({ center, zoom }) => {
                                        setMapCenter(center);
                                        setMapZoom(zoom);
                                    }}
                                    provider={mapTileProvider}
                                >
                                    {/* Polyline Rute Hauling Tambang */}
                                    {haulingRoutes && (
                                        <GeoJson
                                            data={haulingRoutes}
                                            styleCallback={(feature: any) => {
                                                const featName = (feature?.properties?.name || '').toUpperCase();
                                                let strokeColor = '#F59E0B';
                                                if (featName.includes('BDA')) strokeColor = '#EA580C';
                                                if (featName.includes('TAMBANG UTAMA')) strokeColor = '#3B82F6';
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

                                    {/* Plot Posisi Seluruh Armada Aktif */}
                                    {filteredFleet.map(unit => {
                                        const isSelected = unit.id === selectedVehicleId;
                                        const badge = getStatusBadge(unit.status);
                                        return (
                                            <Overlay
                                                key={`marker-${unit.id}`}
                                                anchor={[unit.telemetry.latitude, unit.telemetry.longitude]}
                                                offset={[45, 20]}
                                            >
                                                <div
                                                    onClick={() => setSelectedVehicleId(unit.id)}
                                                    className={`cursor-pointer transition-all transform hover:scale-110 flex items-center gap-1 px-2 py-1 rounded-full shadow-lg border text-xs font-bold ${
                                                        isSelected
                                                            ? 'bg-blue-600 text-white border-white ring-2 ring-blue-400'
                                                            : 'bg-white text-slate-800 border-slate-300'
                                                    }`}
                                                >
                                                    <span className={`w-2 h-2 rounded-full ${badge.dot}`}></span>
                                                    <span className="font-mono">{unit.unitCode}</span>
                                                    {isSelected && (
                                                        <span className="text-[9px] bg-white text-blue-700 px-1 rounded font-sans">
                                                            {unit.telemetry.speed} km/j
                                                        </span>
                                                    )}
                                                </div>
                                            </Overlay>
                                        );
                                    })}
                                </Map>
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
                                        <div className="flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => setShowUnitConfigModal(true)}
                                                className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 flex items-center gap-1 cursor-pointer transition"
                                                title="Konfigurasi Status, Job Unit, Material & Pengawas (Slide 28)"
                                            >
                                                <SlidersHorizontal className="w-3 h-3" />
                                                <span>Konfigurasi</span>
                                            </button>
                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getStatusBadge(selectedUnit.status).bg}`}>
                                                {getStatusBadge(selectedUnit.status).label}
                                            </span>
                                        </div>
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
                                                <span className="truncate">{selectedUnit.operator.shift}</span>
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
                                            <Phone className="w-3.5 h-3.5 text-blue-600" />
                                            {selectedUnit.operator.phone}
                                        </span>
                                        <span className="flex items-center gap-1.5">
                                            <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                                            Site {selectedUnit.site} Tambang
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200/70">
                                        <span className="truncate"><strong>Job:</strong> {selectedUnit.jobUnit}</span>
                                        <span className="truncate"><strong>Pengawas:</strong> {selectedUnit.supervisor}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Card B: Current Trip Card (Slide 19 + Poin 10: Waktu Start & Stop + Poin 14: Tanggal & Shift) */}
                            <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-xs flex flex-col justify-between">
                                <div>
                                    <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2.5">
                                        <div>
                                            <span className="text-xs font-bold text-slate-500 tracking-wider flex items-center gap-1.5 uppercase">
                                                <Activity className="w-3.5 h-3.5 text-blue-600" />
                                                CURRENT TRIP & HAULING
                                            </span>
                                            {/* Poin 14: Penanda Tanggal & Shift Operasional pada Tampilan Ritase */}
                                            <p className="text-[10px] font-medium text-slate-400 mt-0.5">
                                                {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })} • Shift 1 Siang
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <span className="bg-blue-50 text-blue-700 text-xs font-black px-2.5 py-0.5 rounded-full border border-blue-200 flex items-center gap-1">
                                                <Flag className="w-3 h-3 text-blue-600" />
                                                {selectedUnit.telemetry.totalRit} RIT SELESAI
                                            </span>
                                            <span className="text-[9px] text-slate-400 block mt-0.5 font-medium">Target: 30 RIT / Shift</span>
                                        </div>
                                    </div>

                                    {/* Poin 10: Informasi Waktu Start & Waktu Stop pada Equipment */}
                                    <div className="grid grid-cols-3 gap-2 text-xs mb-3">
                                        <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                                WAKTU START
                                            </span>
                                            <div className="text-xs font-bold text-emerald-700 mt-0.5 font-mono">
                                                {selectedUnit.telemetry.startTime || '06:00 WITA'}
                                            </div>
                                            <div className="text-[9px] text-slate-400 font-medium">
                                                Mulai Operasi
                                            </div>
                                        </div>
                                        <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                                WAKTU STOP
                                            </span>
                                            <div className="text-xs font-bold text-rose-700 mt-0.5 font-mono">
                                                18:00 WITA
                                            </div>
                                            <div className="text-[9px] text-slate-400 font-medium">
                                                Selesai Shift
                                            </div>
                                        </div>
                                        <div className="bg-slate-50 p-2 rounded-xl border border-slate-200/70">
                                            <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block">
                                                MUATAN (SLIDE 21)
                                            </span>
                                            <div className="text-xs font-bold text-slate-900 mt-0.5 flex items-center gap-1.5 truncate">
                                                <span className={`w-2 h-2 rounded-full shrink-0 ${MATERIAL_COLORS[selectedUnit.telemetry.loadType]?.dot || 'bg-slate-500'}`}></span>
                                                <span className="truncate">{selectedUnit.telemetry.loadType}</span>
                                            </div>
                                            <div className="text-[9px] text-slate-500 font-medium truncate">
                                                Vessel {selectedUnit.vesselCapacity} BCM • {selectedUnit.engineOn ? 'Engine ON' : 'Engine OFF'}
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

                        {/* Row 3: Summary Telemetri Armada (4 Metric Cards per Slide 19 Mockup) */}
                        <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-3">
                            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                <span className="text-xs font-bold text-slate-500 tracking-wider flex items-center gap-1.5 uppercase">
                                    <Activity className="w-3.5 h-3.5 text-blue-600" />
                                    TELEMETRI SUMMARY • {selectedUnit.plateNo}
                                </span>
                                <span className="text-xs font-bold text-slate-500 font-mono">
                                    Device: {selectedUnit.deviceNo}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {/* Metric 1: Fuel Consumption */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 hover:bg-white hover:shadow-xs transition-all">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center">
                                            <Fuel className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Fuel Cons
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-900">
                                            {selectedUnit.telemetry.fuelCons}
                                        </span>
                                        <span className="text-xs font-bold text-slate-400">Liter</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Konsumsi Bahan Bakar</p>
                                </div>

                                {/* Metric 2: Current Speed */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 hover:bg-white hover:shadow-xs transition-all">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center">
                                            <Gauge className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Kecepatan
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-900">
                                            {selectedUnit.telemetry.speed}
                                        </span>
                                        <span className="text-xs font-bold text-slate-400">km/jam</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Batas Site: {selectedUnit.site === 'HPA' ? '60' : '50'} km/j</p>
                                </div>

                                {/* Metric 3: Cycle Time */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 hover:bg-white hover:shadow-xs transition-all">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-600 flex items-center justify-center">
                                            <Clock className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Cycle Time
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-900">
                                            {selectedUnit.telemetry.cycleTimeMinutes}
                                        </span>
                                        <span className="text-xs font-bold text-slate-400">menit</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Rata-rata 1 Siklus Ritasi</p>
                                </div>

                                {/* Metric 4: Hour Meter */}
                                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3 hover:bg-white hover:shadow-xs transition-all">
                                    <div className="flex items-center gap-2 mb-1.5 text-slate-500">
                                        <div className="w-7 h-7 rounded-lg bg-purple-100 text-purple-600 flex items-center justify-center">
                                            <Hourglass className="w-4 h-4" />
                                        </div>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                            Hour Meter
                                        </span>
                                    </div>
                                    <div className="flex items-baseline gap-1">
                                        <span className="text-xl font-extrabold text-slate-900">
                                            {selectedUnit.telemetry.hourMeter.toLocaleString('id-ID')}
                                        </span>
                                        <span className="text-xs font-bold text-slate-400">HM</span>
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-0.5">Total Jam Operasional</p>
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
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                        <div className="text-[9px] font-bold text-slate-400 uppercase">Loading (LT)</div>
                                        <div className="text-sm font-extrabold text-slate-900 font-mono mt-0.5">
                                            {analytics?.cycle_time?.loading_time_sec ?? 180}s
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                        <div className="text-[9px] font-bold text-slate-400 uppercase">Travel Isi (TLT)</div>
                                        <div className="text-sm font-extrabold text-blue-700 font-mono mt-0.5">
                                            {analytics?.cycle_time?.travel_load_time_sec ?? 480}s
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                        <div className="text-[9px] font-bold text-slate-400 uppercase">Dumping (DT)</div>
                                        <div className="text-sm font-extrabold text-slate-900 font-mono mt-0.5">
                                            {analytics?.cycle_time?.dumping_time_sec ?? 90}s
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                        <div className="text-[9px] font-bold text-slate-400 uppercase">Travel Kosong (TET)</div>
                                        <div className="text-sm font-extrabold text-emerald-700 font-mono mt-0.5">
                                            {analytics?.cycle_time?.travel_empty_time_sec ?? 420}s
                                        </div>
                                    </div>
                                    <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-2">
                                        <div className="text-[9px] font-bold text-slate-400 uppercase">Spotting (ST)</div>
                                        <div className="text-sm font-extrabold text-slate-700 font-mono mt-0.5">
                                            {analytics?.cycle_time?.spotting_time_sec ?? 35}s
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                                    <div className="bg-blue-50/60 border border-blue-200/70 rounded-xl p-2.5">
                                        <div className="text-[10px] font-bold text-blue-700 uppercase">Produktivitas Hauler (Qh)</div>
                                        <div className="text-base font-black text-slate-900 mt-0.5">
                                            {analytics?.productivity?.hauler_qh_bcm_hr ?? 67.3} <span className="text-[10px] font-bold text-slate-500">BCM/jam/unit</span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5">
                                            Q = (3600 / CT) × q ({selectedUnit.vesselCapacity} BCM) × 0.85
                                        </div>
                                    </div>
                                    <div className="bg-emerald-50/60 border border-emerald-200/70 rounded-xl p-2.5">
                                        <div className="text-[10px] font-bold text-emerald-700 uppercase">Produktivitas Loader (Ql)</div>
                                        <div className="text-base font-black text-slate-900 mt-0.5">
                                            {analytics?.productivity?.loader_ql_bcm_hr ?? 1083.8} <span className="text-[10px] font-bold text-slate-500">BCM/jam</span>
                                        </div>
                                        <div className="text-[10px] text-slate-500 mt-0.5">
                                            Rasio {analytics?.productivity?.haulers_per_loader ?? 12} Hauler / Excavator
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
                            </div>

                            {/* Panel Notifikasi Operasional HPU (PPTX Slide 27) */}
                            <div className="xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl shadow-xs p-4 space-y-2.5">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <span className="text-xs font-bold text-slate-600 tracking-wider flex items-center gap-1.5 uppercase">
                                        <Bell className="w-3.5 h-3.5 text-amber-600" />
                                        NOTIFIKASI OPERASIONAL (SLIDE 27)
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

                        <form onSubmit={handleSaveUnitConfig} className="space-y-3 text-xs">
                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Status Operasional Unit (Slide 23-24)</label>
                                <select
                                    value={cfgStatus}
                                    onChange={e => setCfgStatus(e.target.value)}
                                    className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-800 font-semibold"
                                >
                                    <option value="AUTO">Otomatis (Sensor GPS, Speed & Engine ON)</option>
                                    <option value="WORKING">Working — Operasi Berjalan (Hijau)</option>
                                    <option value="IDLING">Idling — Speed 0 Engine ON (Kuning)</option>
                                    <option value="BREAKDOWN">Break Down — Unscheduled / Accident (Merah)</option>
                                    <option value="MAINTENANCE">Maintenance — Workshop / Pit Stop (Orange)</option>
                                    <option value="STANDBY">Standby — Rain / Blasting / No Material (Abu-abu)</option>
                                    <option value="PARKED">Parked — Ready Tanpa Job / Standby Fee (Hitam)</option>
                                    <option value="ISOMA">ISOMA — Istirahat / Ibadah / Makan (Grey)</option>
                                    <option value="REFUELING">Refueling — Pengisian Bahan Bakar (Orange)</option>
                                    <option value="CHANGE_SHIFT">Change Shift — Pergantian Shift (Slate)</option>
                                </select>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Job Unit (Slide 22)</label>
                                <select
                                    value={cfgJob}
                                    onChange={e => setCfgJob(e.target.value)}
                                    className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-800 font-semibold"
                                >
                                    {JOB_UNIT_OPTIONS.map(j => (
                                        <option key={j} value={j}>{j}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Master Material (Slide 21 & 28)</label>
                                <select
                                    value={cfgMaterial}
                                    onChange={e => setCfgMaterial(e.target.value as MaterialType)}
                                    className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-800 font-semibold"
                                >
                                    {(Object.keys(MATERIAL_COLORS) as MaterialType[]).map(m => (
                                        <option key={m} value={m}>{MATERIAL_COLORS[m].label}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block font-bold text-slate-700 mb-1">Pengawas Lapangan (MCR / Pit)</label>
                                <input
                                    type="text"
                                    value={cfgSupervisor}
                                    onChange={e => setCfgSupervisor(e.target.value)}
                                    className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white text-slate-800 font-semibold"
                                    placeholder="Nama Pengawas Pit / MCR"
                                />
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
