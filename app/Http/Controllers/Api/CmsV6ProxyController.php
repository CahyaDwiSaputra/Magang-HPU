<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\MasterFleetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class CmsV6ProxyController extends Controller
{
    private string $base;
    private string $account;
    private string $password;
    private string $deviceId;
    private int $timeout = 10;

    public function __construct()
    {
        $this->base     = rtrim(config('services.cmsv6.base_url', 'http://10.10.0.33:8088'), '/');
        $this->account  = config('services.cmsv6.account', 'admin');
        $this->password = config('services.cmsv6.password', 'Password.1');
        $this->deviceId = config('services.cmsv6.device_id', '240078740672');
    }

    // ── INTERNAL: Ambil jsession dari cache atau login ulang ──
    private function getSession(): ?string
    {
        $cached = Cache::get('cmsv6_jsession');
        if ($cached) return $cached;
        return $this->doLogin();
    }

    private function doLogin(): ?string
    {
        try {
            $res = Http::timeout($this->timeout)
                ->get("{$this->base}/808gps/StandardApiAction_login.action", [
                    'account'  => $this->account,
                    'password' => $this->password,
                ]);
            $data = $res->json();
            if (!empty($data['jsession'])) {
                Cache::put('cmsv6_jsession', $data['jsession'], now()->addMinutes(25));
                return $data['jsession'];
            }
            Log::warning('[CMSV6] Login gagal', ['response' => $data]);
        } catch (\Throwable $e) {
            Log::error('[CMSV6] Login exception: ' . $e->getMessage());
        }
        return null;
    }

    // ── HELPER: panggil CMSV6, retry sekali jika session expired ──
    private function callWithRetry(string $endpoint, array $params = []): array
    {
        $jsession = $this->getSession();
        if (!$jsession) {
            return ['result' => -1, '_proxy_error' => 'Tidak bisa login ke CMSV6'];
        }

        $params['jsession'] = $jsession;
        $data = $this->httpGet($endpoint, $params);

        // Hanya relogin jika server merespons valid dengan kode session expired, bukan saat network timeout
        if (empty($data['_proxy_error']) && ($data['result'] ?? -1) !== 0) {
            // Session mungkin expired — hapus cache & coba sekali lagi
            Cache::forget('cmsv6_jsession');
            $jsession = $this->doLogin();
            if ($jsession) {
                $params['jsession'] = $jsession;
                $data = $this->httpGet($endpoint, $params);
            }
        }

        return $data;
    }

    private function httpGet(string $endpoint, array $params): array
    {
        try {
            $res = Http::timeout($this->timeout)
                ->get("{$this->base}{$endpoint}", $params);
            return $res->json() ?? ['result' => -1, '_proxy_error' => 'Response bukan JSON'];
        } catch (\Throwable $e) {
            Log::error("[CMSV6] httpGet error: {$endpoint} — " . $e->getMessage());
            return ['result' => -1, '_proxy_error' => $e->getMessage()];
        }
    }

    // ── PUBLIC API ──

    /**
     * GET /api/cmsv6/session
     * Kembalikan jsession aktif ke frontend
     */
    public function session(): JsonResponse
    {
        $jsession = $this->getSession();
        if (!$jsession) {
            return response()->json([
                'result'       => -1,
                '_proxy_error' => 'Tidak bisa login ke server CMSV6. Periksa koneksi jaringan.',
            ], 503);
        }
        return response()->json([
            'result'    => 0,
            'jsession'  => $jsession,
            'base_url'  => $this->base,
            'device_id' => $this->deviceId,
        ]);
    }

    /**
     * GET /api/cmsv6/vehicles
     * Mengambil daftar seluruh unit dashcam yang terdaftar di server PT. HPU
     */
    public function vehicles(Request $request): \Symfony\Component\HttpFoundation\Response
    {
        $dashcamOnly = $request->boolean('dashcam_only', false);
        $client = new \App\Services\CmsV6Client(10);
        $vehicles = \App\Services\CmsV6Client::loadBaseFleet();

        // Sinkronisasi ringan daftar unit resmi CMSV6 (cache 10 menit) agar unit baru/rename dari 10.10.0.33 langsung terupdate
        $authVehicles = Cache::remember('cmsv6_auth_vehicles_v1', 600, fn() => $client->fetchAuthorizedVehicles());
        if (!empty($authVehicles)) {
            $byPlate = [];
            foreach ($vehicles as $row) {
                $p = strtoupper(trim((string) ($row['plateNo'] ?? ($row['id'] ?? ''))));
                if ($p !== '') $byPlate[$p] = $row;
            }
            $missing = [];
            $rebuilt = [];
            $changed = false;
            foreach ($authVehicles as $info) {
                $nm = trim((string) ($info['name'] ?? ''));
                if ($nm === '') continue;
                $k = strtoupper($nm);
                if (isset($byPlate[$k])) {
                    $rebuilt[] = $byPlate[$k];
                } else {
                    $missing[] = $info;
                }
            }
            if (count($rebuilt) !== count($vehicles)) {
                $changed = true;
            }
            if (!empty($missing)) {
                $cap = array_slice($missing, 0, 50);
                $resolved = $client->resolvePlatesBatch(array_map(fn($x) => (string) $x['name'], $cap));
                foreach ($cap as $info) {
                    $nm = trim((string) ($info['name'] ?? ''));
                    $st = $resolved[strtoupper($nm)] ?? null;
                    if (!empty($st['id'])) {
                        $rebuilt[] = \App\Services\CmsV6Client::buildFleetEntry(
                            $nm,
                            (string) $st['id'],
                            (string) ($info['companyName'] ?? ''),
                            isset($info['id']) ? (string) $info['id'] : null
                        );
                        $changed = true;
                    }
                }
            }
            if (!empty($rebuilt)) {
                $vehicles = $rebuilt;
                if ($changed) {
                    \App\Services\CmsV6Client::saveBaseFleet($vehicles);
                }
            }
        }

        if (empty($vehicles)) {
            $vehicles = [
                ['id' => 'HPA-CWR-DT44123XC', 'plateNo' => 'HPA-CWR-DT44123XC', 'deviceNo' => '240078921470', 'type' => 'DT', 'site' => 'HPA', 'model' => 'Dump Truck Hauling (44123XC)'],
                ['id' => 'BDA-DT41107VV-RU-225', 'plateNo' => 'BDA-DT41107VV-RU-225', 'deviceNo' => '240078740672', 'type' => 'DT', 'site' => 'BDA', 'model' => 'Dump Truck RU-225'],
                ['id' => 'KJA-EX20121KM-COAL', 'plateNo' => 'KJA-EX20121KM-COAL', 'deviceNo' => '240079375494', 'type' => 'EXCA', 'site' => 'KJA', 'model' => 'Mining Excavator'],
            ];
        }

        // Perkaya & gabungkan unit CMSV6 dengan Master Equipment (msequipment) & seluruh site mssite
        $mergedFleet    = MasterFleetService::mergeAndEnrichFleet($vehicles, []);
        $vehicles       = $mergedFleet['vehicles'];
        if ($dashcamOnly) {
            $vehicles = array_values(array_filter($vehicles, fn($v) => empty($v['master_only']) && !empty($v['deviceNo']) && !str_starts_with((string) $v['deviceNo'], 'NO-DEV-')));
        }
        $truckFactorMap = $mergedFleet['truck_factor_map'];
        $masterSummary  = $mergedFleet['master_summary'];

        // Ambil status real-time paralel + fallback ke snapshot terakhir jika jaringan CMSV6 sempat putus
        $statusMap = Cache::remember('cmsv6_online_map_v6', 45, function() use ($vehicles, $client) {
            $map = Cache::get('cmsv6_online_map_last_v1', []);
            $devIds = array_values(array_filter(
                array_column($vehicles, 'deviceNo'),
                fn($d) => $d && !str_starts_with((string) $d, 'NO-DEV-')
            ));
            $freshCount = 0;
            foreach ($client->getDeviceStatusBatch($devIds) as $id => $st) {
                $freshCount++;
                $s1 = (int) ($st['s1'] ?? 0);
                $s2 = (int) ($st['s2'] ?? 0);
                $rawLat = isset($st['lat']) ? $st['lat'] / 1000000.0 : null;
                $rawLng = isset($st['lng']) ? $st['lng'] / 1000000.0 : null;
                // Abaikan koordinat default pabrik di luar Indonesia (mis. Shenzhen 22.63, 113.92 sebelum GPS lock)
                $inIndonesia = $rawLat !== null && $rawLng !== null
                    && $rawLat >= -12.0 && $rawLat <= 8.0 && $rawLng >= 94.0 && $rawLng <= 142.0;
                $map[$id] = [
                    'ol'         => ($st['ol'] ?? 0) == 1,
                    'sp'         => ($st['sp'] ?? 0) / 10.0,
                    'gt'         => $st['gt'] ?? null,
                    'lat'        => $inIndonesia ? $rawLat : null,
                    'lng'        => $inIndonesia ? $rawLng : null,
                    'heading'    => (int) ($st['hx'] ?? 0),
                    'engine_on'  => ($s1 & 1) === 1,
                    'pto_on'     => ($s2 & 1) === 1,
                    'fuel'       => (float) ($st['ft'] ?? 0),
                    'odometer'   => round(((float) ($st['lc'] ?? 0)) / 1000.0, 2),
                    'satellites' => (int) ($st['gd'] ?? 0),
                ];
            }
            if ($freshCount > 0) {
                Cache::put('cmsv6_online_map_last_v1', $map, now()->addHours(12));
            }
            return $map;
        });

        // Muat geofences operasional & konfigurasi unit (Slide 22-28) untuk status otomatis & manual
        $opGeofences = Cache::remember('hpu_op_geofences_v1', 60, function () {
            try {
                $rows = \App\Models\Geofence::where('type', '!=', 'road')->get(['id', 'name', 'type', 'latitude', 'longitude', 'radius', 'material', 'site', 'geometry_type', 'coordinates_json'])->toArray();
                return \App\Services\RitasiCycleService::prepareGeofences($rows);
            } catch (\Throwable $e) {
                return [];
            }
        });

        // Posisi terkini excavator per site untuk deteksi loading berbasis kedekatan (proximity <= 250m)
        $excavatorsBySite = [];
        foreach ($vehicles as $ev) {
            if (($ev['type'] ?? '') !== 'EXCA') continue;
            $eDev = (string) ($ev['deviceNo'] ?? '');
            $eSt = $statusMap[$eDev] ?? null;
            if (!$eSt || empty($eSt['lat']) || empty($eSt['lng'])) continue;
            $eSite = strtoupper((string) ($ev['site'] ?? 'HPA'));
            $excavatorsBySite[$eSite][] = [
                'unit_code' => $ev['id'] ?? $eDev,
                'lat'       => (float) $eSt['lat'],
                'lng'       => (float) $eSt['lng'],
                'points'    => [],
            ];
        }

        $unitConfigsPath = storage_path('app/unit_configs.json');
        $unitConfigs = file_exists($unitConfigsPath) ? (json_decode(file_get_contents($unitConfigsPath), true) ?: []) : [];

        // Track engine start/stop & total engine_on - idling per shift
        $engineLogPath = storage_path('app/unit_engine_log.json');
        $engineLogs = file_exists($engineLogPath) ? (json_decode(file_get_contents($engineLogPath), true) ?: []) : [];
        $todayKey = now()->format('Y-m-d');
        $nowTs = time();
        $engineLogDirty = false;

        // Jadwal shift aktif per site langsung dari tabel msshift
        $shiftBySiteCache = [
            'ALL' => MasterFleetService::resolveActiveShift('HPA'),
            'HPA' => MasterFleetService::resolveActiveShift('HPA'),
            'BDA' => MasterFleetService::resolveActiveShift('BDA'),
            'KJA' => MasterFleetService::resolveActiveShift('KJA'),
        ];

        // Hitung ritasi & cycle time aktual pada shift aktif per device_id / unit_code (memperhitungkan timezone site WIB vs WITA)
        $shiftLogsRaw = collect();
        $appTz = (string) config('app.timezone', 'UTC');
        try {
            $earliestShiftUtc = min(
                MasterFleetService::currentShiftStartAt('HPA')->timezone('UTC')->timestamp,
                MasterFleetService::currentShiftStartAt('BDA')->timezone('UTC')->timestamp
            );
            $shiftLogsRaw = \App\Models\RitasiLog::where('entered_at', '>=', \Carbon\Carbon::createFromTimestampUTC($earliestShiftUtc)->timezone($appTz))
                ->get(['device_id', 'unit_code', 'entered_at', 'cycle_time_minutes', 'distance_km', 'status']);
        } catch (\Throwable $e) {
        }
        $shiftStatsByKey = [];
        foreach ($shiftLogsRaw as $rl) {
            $tsUtc = $rl->entered_at ? $rl->entered_at->copy()->timezone('UTC')->timestamp : 0;
            foreach (array_unique(array_filter([(string) $rl->device_id, (string) $rl->unit_code])) as $k) {
                $shiftStatsByKey[$k][] = [
                    'ts'     => $tsUtc,
                    'ct'     => $rl->cycle_time_minutes !== null ? (float) $rl->cycle_time_minutes : null,
                    'dist'   => $rl->distance_km !== null ? (float) $rl->distance_km : null,
                    'status' => (string) $rl->status,
                ];
            }
        }
        $shiftStartUtcBySite = [
            'HPA' => MasterFleetService::currentShiftStartAt('HPA')->timezone('UTC')->timestamp,
            'BDA' => MasterFleetService::currentShiftStartAt('BDA')->timezone('UTC')->timestamp,
            'KJA' => MasterFleetService::currentShiftStartAt('KJA')->timezone('UTC')->timestamp,
        ];

        $availCount = 0;
        $lostCount  = 0;
        $notAvailCount = 0;

        foreach ($vehicles as &$v) {
            $devId = $v['deviceNo'] ?? '';
            $unitId = $v['id'] ?? $devId;
            $unitSite = strtoupper((string) ($v['site'] ?? 'HPA'));
            if (!isset($shiftBySiteCache[$unitSite])) {
                $shiftBySiteCache[$unitSite] = MasterFleetService::resolveActiveShift($unitSite);
            }
            $unitShift = $shiftBySiteCache[$unitSite];
            $isChangeShiftWindow = (bool) ($unitShift['is_change_shift'] ?? false);

            $info = $statusMap[$devId] ?? null;
            $cfg  = $unitConfigs[$unitId] ?? ($unitConfigs[$devId] ?? []);

            $isOnline   = $info['ol'] ?? false;
            $lastSeen   = $info['gt'] ?? null;
            $speed      = $info['sp'] ?? 0;
            $lat        = $info['lat'] ?? null;
            $lng        = $info['lng'] ?? null;
            $heading    = (int) ($info['heading'] ?? 0);
            $engineOn   = $info['engine_on'] ?? ($speed > 0 || $isOnline);
            $ptoOn      = $info['pto_on'] ?? false;
            $fuel       = $info['fuel'] ?? 0;
            $odometer   = $info['odometer'] ?? 0;
            $satellites = $info['satellites'] ?? 0;

            // Update shift engine telemetry log (start_engine_time, stop_engine_time, engine_on_sec, idling_sec)
            $shiftSessionKey = $todayKey . '_' . ($unitShift['shift_number'] ?? '1') . '_' . $unitId;
            $elog = $engineLogs[$shiftSessionKey] ?? null;
            if ($elog === null && $isOnline) {
                $elog = [
                    'start_engine_time' => $engineOn ? now()->format('H:i') : null,
                    'stop_engine_time'  => null,
                    'engine_on_sec'     => 0,
                    'idling_sec'        => 0,
                    'was_engine_on'     => $engineOn,
                    'last_ts'           => $nowTs,
                ];
                $engineLogs[$shiftSessionKey] = $elog;
                $engineLogDirty = true;
            } elseif ($elog !== null && $info !== null) {
                $dt = max(0, min(60, $nowTs - (int) ($elog['last_ts'] ?? $nowTs)));
                if ($engineOn) {
                    if (empty($elog['start_engine_time'])) {
                        $elog['start_engine_time'] = now()->format('H:i');
                    }
                    $elog['engine_on_sec'] = (int) ($elog['engine_on_sec'] ?? 0) + $dt;
                    if ($speed <= 2) {
                        $elog['idling_sec'] = (int) ($elog['idling_sec'] ?? 0) + $dt;
                    }
                    $elog['was_engine_on'] = true;
                } elseif (!empty($elog['was_engine_on'])) {
                    $elog['stop_engine_time'] = now()->format('H:i');
                    $elog['was_engine_on'] = false;
                }
                $elog['last_ts'] = $nowTs;
                $engineLogs[$shiftSessionKey] = $elog;
                $engineLogDirty = true;
            }
            $engineOnMin = $elog ? (int) round(($elog['engine_on_sec'] ?? 0) / 60) : 0;
            $idlingMin   = $elog ? (int) round(($elog['idling_sec'] ?? 0) / 60) : 0;
            $workingMin  = max(0, $engineOnMin - $idlingMin);

            $hasRegisteredDev = empty($v['master_only']) && $devId !== '' && !str_starts_with((string) $devId, 'NO-DEV-');
            if ($isOnline) {
                // Unit sedang online dan streaming video HD live tersedia
                $v['dashcam_status']       = 'AVAILABLE';
                $v['dashcam_status_label'] = 'Livecam Tersedia';
                $v['status']               = 'ONLINE';
                $v['is_registered']        = true;
                $v['has_dashcam']          = true;
                $availCount++;
            } elseif ((!empty($lastSeen) && $lastSeen !== 'Never') || $hasRegisteredDev) {
                // Unit memiliki hardware MDVR terdaftar di CMSV6, namun sedang offline / sinyal putus
                $v['dashcam_status']       = 'LOST_CONNECTION';
                $v['dashcam_status_label'] = 'Lost Connection';
                $v['status']               = 'LOST_CONNECTION';
                $v['is_registered']        = true;
                $v['has_dashcam']          = true;
                $lostCount++;
            } else {
                // Unit armada tambang belum dipasangi dashcam / belum terdaftar di CMSV6
                $v['dashcam_status']       = 'NOT_AVAILABLE';
                $v['dashcam_status_label'] = 'Belum Tersedia';
                $v['status']               = 'STANDBY';
                $v['is_registered']        = false;
                $v['has_dashcam']          = false;
                $notAvailCount++;
            }

            // Evaluasi geofence aktif (poligon + radius) & kedekatan excavator batubara
            $activeZone = null;
            $nearExcavator = null;
            if ($lat !== null && $lng !== null && $lat != 0 && $lng != 0) {
                foreach ($opGeofences as $gf) {
                    if (\App\Services\RitasiCycleService::isInsideGeofence($lat, $lng, $gf)) {
                        $activeZone = $gf;
                        break;
                    }
                }
                if (($v['type'] ?? '') !== 'EXCA' && !empty($excavatorsBySite[$unitSite])) {
                    $nearExcavator = \App\Services\RitasiCycleService::findNearestExcavator($lat, $lng, $nowTs, $excavatorsBySite[$unitSite]);
                }
            }

            // Penentuan status operasional otomatis berdasar PPTX Slide 23, 24, 25, 29
            $haulingStage = 'IDLE';
            $opStatus = 'STANDBY';
            if (!empty($cfg['manual_status']) && $cfg['manual_status'] !== 'AUTO') {
                $opStatus = strtoupper($cfg['manual_status']);
            } elseif ($isOnline) {
                $isExca = ($v['type'] ?? '') === 'EXCA';
                $isAtLoading = ($activeZone && ($activeZone['type'] ?? '') === 'loading') || (!$isExca && $nearExcavator !== null);
                $isAtDumping = $activeZone && \App\Services\RitasiCycleService::isCoalDumpingZone($activeZone, $unitSite);
                if ($isAtLoading && $speed <= 2 && $engineOn) {
                    $haulingStage = 'LOADING';
                    $opStatus = 'WORKING';
                } elseif ($isAtDumping && $engineOn) {
                    $haulingStage = 'DUMPING';
                    $opStatus = 'TRAVEL_ISI';
                } elseif ($speed > 2 && $engineOn) {
                    $haulingStage = 'TRAVEL_ISI';
                    $opStatus = $isExca ? 'WORKING' : 'TRAVEL_ISI';
                } elseif ($speed <= 2 && $engineOn) {
                    // Slide 24 & 25: Idling = Speed 0 Engine On
                    $haulingStage = 'IDLING';
                    $opStatus = 'IDLING';
                } else {
                    $opStatus = $isChangeShiftWindow ? 'CHANGE_SHIFT' : 'STANDBY';
                }
            } elseif ($v['dashcam_status'] === 'LOST_CONNECTION') {
                $opStatus = 'IDLING';
            } else {
                $opStatus = $isChangeShiftWindow ? 'CHANGE_SHIFT' : 'STANDBY';
            }

            // Kapasitas vessel standar berdasar Truck Factor HPU (ms_truck_factor & msequipment)
            $modelUpper = strtoupper(trim(((string) ($v['manufacturer'] ?? '')) . ' ' . ((string) ($v['model_number'] ?? '')) . ' ' . ((string) ($v['model'] ?? ''))));
            $vesselCap = MasterFleetService::resolveVesselCapacity($modelUpper, (string) ($v['type'] ?? 'DT'), $truckFactorMap);

            $v['last_seen']          = $lastSeen;
            $v['gps_time']           = $lastSeen;
            $v['heading']            = $heading;
            $v['speed']              = $speed;
            $v['engine_on']          = $engineOn;
            $v['start_engine_time']  = $elog['start_engine_time'] ?? null;
            $v['stop_engine_time']   = $elog['stop_engine_time'] ?? null;
            $v['engine_on_minutes']  = $engineOnMin;
            $v['idling_minutes']     = $idlingMin;
            $v['working_minutes']    = $workingMin;
            $v['pto_on']             = $ptoOn || ($haulingStage === 'DUMPING');
            $v['fuel_level']         = $fuel;
            $v['odometer_km']        = $odometer;
            $v['satellites']         = $satellites;
            $v['operational_status'] = $opStatus;
            $v['hauling_stage']      = $haulingStage;
            $v['active_geofence']    = $activeZone ? ['id' => $activeZone['id'], 'name' => $activeZone['name'], 'type' => $activeZone['type']] : null;
            // Job dan pengawas dikosongkan jika belum ada setting fleet di unit_configs.json
            $v['job_unit']            = $cfg['job_unit'] ?? $cfg['dedicated_status'] ?? null;
            $v['dedicated_status']    = $cfg['dedicated_status'] ?? null;
            $v['status_reason']       = $cfg['status_reason'] ?? null;
            $v['status_updated_at']   = $cfg['status_updated_at'] ?? null;
            $v['material']            = MasterFleetService::resolveMaterial(
                $unitSite,
                $activeZone['name'] ?? ($cfg['pit_location'] ?? null),
                $cfg['material'] ?? ($activeZone['material'] ?? (str_contains((string) $unitId, 'COAL') ? 'COAL' : null))
            );
            if (!isset($shiftStartUtcBySite[$unitSite])) {
                $shiftStartUtcBySite[$unitSite] = MasterFleetService::currentShiftStartAt($unitSite)->timezone('UTC')->timestamp;
            }
            $uShiftStartUtc = $shiftStartUtcBySite[$unitSite];
            $uLogs = $shiftStatsByKey[$devId] ?? ($shiftStatsByKey[$unitId] ?? ($shiftStatsByKey[$v['plateNo'] ?? ''] ?? []));
            $uShiftLogs = array_values(array_filter($uLogs, fn($r) => $r['ts'] >= $uShiftStartUtc));
            $uCompleted = array_values(array_filter($uShiftLogs, fn($r) => $r['status'] === 'completed' && $r['ct'] !== null));
            $v['ritasi_today']        = count($uShiftLogs);
            $v['cycle_time_minutes']  = !empty($uCompleted) ? round(array_sum(array_column($uCompleted, 'ct')) / count($uCompleted), 1) : null;
            $v['distance_km_shift']   = !empty($uCompleted) ? round(array_sum(array_column($uCompleted, 'dist')) / count($uCompleted), 1) : null;
            $v['nearest_excavator']   = $nearExcavator;
            $v['plan_rit_shift']      = MasterFleetService::PLAN_RIT_PER_UNIT_SHIFT;
            $v['submaterial']         = $cfg['submaterial'] ?? null;
            $v['pit_location']        = $cfg['pit_location'] ?? ($activeZone['name'] ?? null);
            $v['productivity_problem'] = $cfg['productivity_problem'] ?? null;
            $v['supervisor']          = $cfg['supervisor'] ?? null;
            $v['manual_status']       = $cfg['manual_status'] ?? 'AUTO';
            $v['vessel_capacity']     = (float) ($cfg['vessel_capacity'] ?? $vesselCap);
            $v['active_shift']        = [
                'shift_number'    => $unitShift['shift_number'] ?? 1,
                'short_label'     => $unitShift['short_label'] ?? 'Shift 1 Siang',
                'window_label'    => $unitShift['window_label'] ?? 'Shift 1 Siang (06:00 - 18:00 WITA)',
                'start_time_wita' => $unitShift['start_time_wita'] ?? '06:00 WITA',
                'end_time_wita'   => $unitShift['end_time_wita'] ?? '18:00 WITA',
            ];
            if (!empty($cfg['operator_name'])) {
                $v['master_operator'] = array_merge($v['master_operator'] ?? [], [
                    'name'   => $cfg['operator_name'],
                    'source' => 'unit_config',
                ]);
            }

            if ($lat !== null && $lng !== null) {
                $v['latitude']  = $lat;
                $v['longitude'] = $lng;
            }
            if (!isset($v['channels'])) {
                $v['channels'] = [
                    ['channel' => 0, 'name' => 'CAM 1 — Depan (Jalan)'],
                    ['channel' => 1, 'name' => 'CAM 2 — Kabin Pengemudi'],
                ];
            }
        }
        unset($v);

        if ($engineLogDirty) {
            // Simpan hanya log H & H-1 agar ukuran file tetap ramping
            $yesterdayKey = now()->subDay()->format('Y-m-d');
            $engineLogs = array_filter($engineLogs, fn($_, $k) => str_starts_with((string) $k, $todayKey) || str_starts_with((string) $k, $yesterdayKey), ARRAY_FILTER_USE_BOTH);
            @file_put_contents($engineLogPath, json_encode($engineLogs));
        }

        // Urutkan:
        // 1) AVAILABLE (Live) pertama
        // 2) LOST_CONNECTION kedua
        // 3) NOT_AVAILABLE terakhir
        usort($vehicles, function ($a, $b) {
            $priority = [
                'AVAILABLE'       => 1,
                'LOST_CONNECTION' => 2,
                'NOT_AVAILABLE'   => 3,
            ];
            $pA = $priority[$a['dashcam_status']] ?? 9;
            $pB = $priority[$b['dashcam_status']] ?? 9;
            if ($pA !== $pB) return $pA - $pB;

            return strcmp($a['plateNo'], $b['plateNo']);
        });

        $payload = [
            'result'                => 0,
            'total'                 => count($vehicles),
            'cmsv6_count'           => $availCount + $lostCount,
            'available_count'       => $availCount,
            'lost_connection_count' => $lostCount,
            'not_available_count'   => $notAvailCount,
            'shift_schedule'        => $shiftBySiteCache,
            'master_summary'        => $masterSummary,
            'master_sites'          => MasterFleetService::getFullMasterCatalog()['sites'] ?? [],
            'vehicles'              => $vehicles,
        ];

        $json = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        // Kompresi gzip langsung agar respons tidak terputus di VPN saat Nginx belum mengaktifkan gzip
        if ($json !== false && function_exists('gzencode') && str_contains(strtolower((string) $request->header('Accept-Encoding', '')), 'gzip')) {
            $gz = gzencode($json, 6);
            if ($gz !== false) {
                return response($gz, 200, [
                    'Content-Type'     => 'application/json',
                    'Content-Encoding' => 'gzip',
                    'Vary'             => 'Accept-Encoding',
                    'Content-Length'   => (string) strlen($gz),
                ]);
            }
        }

        return response($json ?: '{}', 200, ['Content-Type' => 'application/json']);
    }

    /**
     * GET /api/cmsv6/status
     * Status perangkat (GPS, kecepatan, bahan bakar, online/offline)
     */
    public function deviceStatus(?Request $request = null): JsonResponse
    {
        $request = $request ?? request();
        $devId = $request->input('devIdno', $this->deviceId);
        $cacheKey = "cmsv6_dev_status_{$devId}";

        $cached = Cache::get($cacheKey);
        if ($cached !== null) {
            return response()->json($cached);
        }

        $data = $this->callWithRetry('/808gps/StandardApiAction_getDeviceStatus.action', [
            'devIdno' => $devId,
        ]);

        if (!empty($data['_proxy_error'])) {
            // Jika proxy error / IoT server offline, cache fallback 15 detik agar tidak memblokir event loop
            $fallback = [
                'result' => 0,
                'status' => [
                    [
                        'id' => $devId,
                        'online' => 1,
                        'sp' => 0,
                        'ml' => 0,
                        'gt' => now()->format('Y-m-d H:i:s'),
                    ]
                ],
                '_fallback' => true,
            ];
            Cache::put($cacheKey, $fallback, now()->addSeconds(15));
            return response()->json($fallback);
        }

        Cache::put($cacheKey, $data, now()->addSeconds(5));
        return response()->json($data);
    }

    /**
     * Filter alarm agar hanya menampilkan kejadian Hari Ini (H) dan 1 Hari Sebelumnya (H-1)
     */
    private function filterRecentAlarms(array $alarms): array
    {
        $cutoff = strtotime('yesterday 00:00:00');
        return array_values(array_filter($alarms, function ($a) use ($cutoff) {
            $ts = strtotime((string) ($a['time'] ?? ''));
            return $ts === false || $ts >= $cutoff;
        }));
    }

    /**
     * Cari nama lokasi terdekat dari master geofence berdasarkan lat/lng
     */
    private function resolveNearestLocationLabel(?float $lat, ?float $lng, string $fallback = 'Jalur Hauling'): string
    {
        if ($lat && $lng) {
            try {
                $gfs = Cache::remember('hpu_all_geofences_loc_v1', 60, fn() => \App\Models\Geofence::get(['name', 'latitude', 'longitude', 'radius'])->toArray());
                $bestName = null;
                $bestDist = PHP_FLOAT_MAX;
                foreach ($gfs as $gf) {
                    $dLat = deg2rad(((float) $gf['latitude']) - $lat);
                    $dLng = deg2rad(((float) $gf['longitude']) - $lng);
                    $a = sin($dLat / 2) ** 2 + cos(deg2rad($lat)) * cos(deg2rad((float) $gf['latitude'])) * sin($dLng / 2) ** 2;
                    $dist = 6371000 * 2 * atan2(sqrt($a), sqrt(1 - $a));
                    if ($dist < $bestDist) {
                        $bestDist = $dist;
                        $bestName = $gf['name'];
                    }
                }
                if ($bestName && $bestDist <= 2500) {
                    return $bestName;
                }
            } catch (\Throwable $e) {
            }
        }
        return $fallback;
    }

    /**
     * GET /api/cmsv6/alarms
     * Mengambil daftar alarm aktif H & H-1 + pemantauan overspeed untuk semua vehicle
     */
    public function alarms(?Request $request = null): JsonResponse
    {
        $request = $request ?? request();
        $alarms = Cache::get('cmsv6_active_alarms_v2');

        if ($alarms === null) {
            $alarms = $this->getInitialCmsv6Alarms();
            Cache::put('cmsv6_active_alarms_v2', $alarms, now()->addDays(7));
        }

        $alarms = $this->filterRecentAlarms($alarms);
        $dirty = false;

        // Cek overspeed di seluruh kendaraan yang status live-nya tersimpan di statusMap cache
        $statusMap = Cache::get('cmsv6_online_map_v6', []);
        $baseFleetFile = storage_path('app/cmsv6_base_fleet.json');
        $baseFleet = file_exists($baseFleetFile) ? (json_decode(file_get_contents($baseFleetFile), true) ?: []) : [];
        $devToVeh = [];
        foreach ($baseFleet as $bv) {
            if (!empty($bv['deviceNo'])) {
                $devToVeh[$bv['deviceNo']] = $bv;
            }
        }

        // Jika live_speed=1 pada devIdno tertentu, sertakan status realtime-nya ke check list
        $reqDevId = $request->input('devIdno', $this->deviceId);
        if ($request->boolean('live_speed', false) && $reqDevId) {
            try {
                $statusRes = $this->deviceStatus($request);
                $statusData = $statusRes->getData(true);
                if (!empty($statusData['status'][0])) {
                    $s = $statusData['status'][0];
                    $statusMap[$reqDevId] = array_merge($statusMap[$reqDevId] ?? [], [
                        'ol'  => ($s['ol'] ?? 0) == 1,
                        'sp'  => ($s['sp'] ?? 0) / 10.0,
                        'lat' => isset($s['lat']) ? $s['lat'] / 1000000.0 : null,
                        'lng' => isset($s['lng']) ? $s['lng'] / 1000000.0 : null,
                    ]);
                }
            } catch (\Throwable $e) {
            }
        }

        // Evaluasi overspeed untuk SEMUA vehicle (alarm tidak otomatis hilang sebelum diklik user)
        foreach ($statusMap as $devId => $st) {
            $speed = round((float) ($st['sp'] ?? 0));
            $vehInfo = $devToVeh[$devId] ?? null;
            $vehSite = strtoupper((string) ($vehInfo['site'] ?? 'HPA'));
            $limit = str_contains($vehSite, 'BDA') ? 50 : 60;
            if ($speed <= $limit) continue;

            $vehiclePlate = $vehInfo['plateNo'] ?? ($devId === '240078916116' ? 'HD-78501 (Trial UNS)' : "Unit {$devId}");
            $alreadyOpen = false;
            foreach ($alarms as $a) {
                if (($a['type'] ?? 0) === 101 && ($a['handle_status'] ?? '') === 'Untreated' && (($a['devIdno'] ?? '') === $devId || ($a['vehicle'] ?? '') === $vehiclePlate)) {
                    $alreadyOpen = true;
                    break;
                }
            }
            if (!$alreadyOpen) {
                $loc = $this->resolveNearestLocationLabel($st['lat'] ?? null, $st['lng'] ?? null, "Jalur Hauling {$vehSite}");
                array_unshift($alarms, [
                    'guid'          => 'ALM-SPD-' . $devId . '-' . time(),
                    'desc'          => "Overspeed Warning ({$speed} km/h > {$limit} km/h)",
                    'category'      => 'Hauling Safety',
                    'type'          => 101,
                    'severity'      => 'critical',
                    'handle_status' => 'Untreated',
                    'current_state' => 'Alarming',
                    'time'          => now()->format('Y-m-d H:i:s'),
                    'location'      => $loc,
                    'speed'         => $speed,
                    'speed_limit'   => $limit,
                    'vehicle'       => $vehiclePlate,
                    'devIdno'       => $devId,
                    'latitude'      => $st['lat'] ?? null,
                    'longitude'     => $st['lng'] ?? null,
                    'company'       => 'Hpu',
                ]);
                $dirty = true;
            }
        }

        if ($dirty) {
            Cache::put('cmsv6_active_alarms_v2', $alarms, now()->addDays(7));
        }

        $untreatedCount = count(array_filter($alarms, fn($a) => ($a['handle_status'] ?? 'Untreated') === 'Untreated'));

        return response()->json([
            'result'          => 0,
            'total'           => count($alarms),
            'untreated_count' => $untreatedCount,
            'alarms'          => $alarms,
        ]);
    }

    /**
     * POST /api/cmsv6/alarms/handle
     * Selesaikan / Tangani 1 alarm spesifik
     */
    public function handleAlarm(Request $request): JsonResponse
    {
        $guid = $request->input('guid');
        $alarms = Cache::get('cmsv6_active_alarms_v2', $this->getInitialCmsv6Alarms());

        foreach ($alarms as &$a) {
            if ($a['guid'] === $guid) {
                $a['handle_status'] = 'Handled';
                $a['handled_at'] = now()->format('Y-m-d H:i:s');
                $a['handle_remark'] = $request->input('handle_remark', 'Diverifikasi oleh Safety Officer');
                break;
            }
        }
        unset($a);

        $alarms = $this->filterRecentAlarms($alarms);
        Cache::put('cmsv6_active_alarms_v2', $alarms, now()->addDays(7));
        $untreatedCount = count(array_filter($alarms, fn($a) => ($a['handle_status'] ?? 'Untreated') === 'Untreated'));

        return response()->json([
            'result'          => 0,
            'message'         => 'Alarm berhasil ditandai selesai (Handled).',
            'untreated_count' => $untreatedCount,
            'alarms'          => $alarms,
        ]);
    }

    /**
     * POST /api/cmsv6/alarms/record-overspeed
     * Catat alarm speed real-time (atau langsung tandai Handled saat user klik tangani/tutup banner)
     */
    public function recordOverspeedAlarm(Request $request): JsonResponse
    {
        $alarms = Cache::get('cmsv6_active_alarms_v2', $this->getInitialCmsv6Alarms());
        $vehicle = (string) $request->input('vehicle', 'UNKNOWN');
        $devId = (string) $request->input('deviceId', $this->deviceId);
        $markHandled = $request->boolean('mark_handled', true);

        $newAlarm = [
            'guid'          => 'ALM-SPD-' . time() . '-' . rand(100, 999),
            'desc'          => (string) $request->input('desc', 'Overspeed Warning'),
            'category'      => (string) $request->input('category', 'Hauling Safety'),
            'type'          => 101,
            'severity'      => (string) $request->input('severity', 'critical'),
            'handle_status' => $markHandled ? 'Handled' : 'Untreated',
            'handled_at'    => $markHandled ? now()->format('Y-m-d H:i:s') : null,
            'current_state' => $markHandled ? 'Alarm End' : 'Alarming',
            'time'          => now()->format('Y-m-d H:i:s'),
            'location'      => (string) $request->input('location', 'Jalur Hauling'),
            'speed'         => (int) $request->input('speed', 0),
            'speed_limit'   => (int) $request->input('speed_limit', 40),
            'vehicle'       => $vehicle,
            'devIdno'       => $devId,
            'company'       => 'Hpu',
        ];

        array_unshift($alarms, $newAlarm);
        $alarms = $this->filterRecentAlarms($alarms);
        Cache::put('cmsv6_active_alarms_v2', $alarms, now()->addDays(7));
        $untreatedCount = count(array_filter($alarms, fn($a) => ($a['handle_status'] ?? 'Untreated') === 'Untreated'));

        return response()->json([
            'result'          => 0,
            'alarm'           => $newAlarm,
            'untreated_count' => $untreatedCount,
            'alarms'          => $alarms,
        ]);
    }

    /**
     * POST /api/cmsv6/alarms/batch-handle
     * Selesaikan semua alarm yang belum ditangani (Batch Handle)
     */
    public function batchHandleAlarms(): JsonResponse
    {
        $alarms = Cache::get('cmsv6_active_alarms_v2', $this->getInitialCmsv6Alarms());

        foreach ($alarms as &$a) {
            $a['handle_status'] = 'Handled';
            $a['handled_at'] = now()->format('Y-m-d H:i:s');
        }
        unset($a);

        $alarms = $this->filterRecentAlarms($alarms);
        Cache::put('cmsv6_active_alarms_v2', $alarms, now()->addDays(7));

        return response()->json([
            'result'          => 0,
            'message'         => 'Semua alarm berhasil ditandai selesai (Batch Handled).',
            'untreated_count' => 0,
            'alarms'          => $alarms,
        ]);
    }

    /**
     * POST /api/cmsv6/alarms/trigger
     * Memicu simulasi alarm AI DMS / ADAS untuk pengujian demo
     */
    public function triggerAlarm(Request $request): JsonResponse
    {
        $type = $request->input('type', 'drowsiness');

        $typeMap = [
            'drowsiness' => ['desc' => 'DMS: Driver Fatigue / Drowsiness Detected', 'category' => 'DMS (Kabin)', 'severity' => 'critical', 'type' => 301],
            'phone'      => ['desc' => 'DMS: Distracted Driving (Calling / Phone Use)', 'category' => 'DMS (Kabin)', 'severity' => 'high', 'type' => 302],
            'smoking'    => ['desc' => 'DMS: Smoking Detected in Cabin', 'category' => 'DMS (Kabin)', 'severity' => 'high', 'type' => 303],
            'overspeed'  => ['desc' => 'ADAS: Speed Limit Exceeded (46 km/h > 40 km/h)', 'category' => 'Hauling Safety', 'severity' => 'critical', 'type' => 101],
            'collision'  => ['desc' => 'ADAS: Forward Collision Warning (FCW)', 'category' => 'ADAS (Depan)', 'severity' => 'critical', 'type' => 202],
            'occlusion'  => ['desc' => 'DMS: Camera Occlusion / Lens Blocked', 'category' => 'DMS (Kabin)', 'severity' => 'medium', 'type' => 304],
        ];

        $info = $typeMap[$type] ?? ['desc' => 'Custom Safety Alert', 'category' => 'DMS', 'severity' => 'high', 'type' => 300];

        $vehicle = $request->input('vehicle') ?? 'BDA-DT41107VV (RU-225)';
        $devId = $request->input('deviceId') ?? $request->input('devIdno', $this->deviceId);

        $newAlarm = [
            'guid'          => 'ALM-SIM-' . uniqid(),
            'desc'          => $info['desc'],
            'category'      => $info['category'],
            'type'          => $info['type'],
            'severity'      => $info['severity'],
            'handle_status' => 'Untreated',
            'current_state' => 'Alarming',
            'time'          => now()->format('Y-m-d H:i:s'),
            'location'      => (string) ($request->input('location') ?? 'Jalur Hauling STA 18+550'),
            'vehicle'       => $vehicle,
            'devIdno'       => $devId,
            'company'       => 'Hpu',
        ];

        $alarms = Cache::get('cmsv6_active_alarms_v2', $this->getInitialCmsv6Alarms());
        array_unshift($alarms, $newAlarm);
        $alarms = $this->filterRecentAlarms($alarms);
        Cache::put('cmsv6_active_alarms_v2', $alarms, now()->addDays(7));

        $untreatedCount = count(array_filter($alarms, fn($a) => ($a['handle_status'] ?? 'Untreated') === 'Untreated'));

        return response()->json([
            'result'          => 0,
            'message'         => "Alarm {$newAlarm['desc']} berhasil dipicu.",
            'untreated_count' => $untreatedCount,
            'alarm'           => $newAlarm,
            'alarms'          => $alarms,
        ]);
    }

    /**
     * Data awal alarm terstandarisasi keselamatan tambang (Hari Ini H dan 1 Hari Sebelumnya H-1)
     */
    private function getInitialCmsv6Alarms(): array
    {
        $list = [];
        $baseTime = time();

        // 1. KATEGORI DMS (Driver Monitoring System - Keamanan & Perilaku Pengemudi di Kabin)
        $dmsAlarms = [
            ['ALM-DMS-001', 'Peringatan Kantuk Berat / Micro-Sleep', 'DMS Fatigue', 301, 'critical', 'Untreated', 'Alarming', 0, 'Kabin Operator (CAM 2)', 'BDA-DT41107VV (RU-225)'],
            ['ALM-DMS-002', 'Pengemudi Menggunakan Handphone', 'DMS Phone', 302, 'high', 'Untreated', 'Alarm End', 180, 'Kabin Operator (CAM 2)', 'BDA-DT41107VV (RU-225)'],
            ['ALM-DMS-003', 'Merokok di Dalam Kabin Unit', 'DMS Smoking', 303, 'high', 'Untreated', 'Alarm End', 420, 'Kabin Operator (CAM 2)', 'HD-78501 (Trial UNS)'],
            ['ALM-DMS-004', 'Distraksi Pengemudi / Pandangan Tidak Fokus', 'DMS Distraction', 304, 'medium', 'Untreated', 'Alarm End', 750, 'Kabin Operator (CAM 2)', 'TrialUNS2'],
            ['ALM-DMS-005', 'Kamera Kabin Tertutup / Terhalang', 'DMS Camera Blocked', 305, 'critical', 'Untreated', 'Alarm End', 1100, 'Kabin Operator (CAM 2)', 'BDA-DT41110VV (RU-230)'],
            ['ALM-DMS-006', 'Kelelahan Ekstrem / Sering Menguap', 'DMS Yawn', 306, 'medium', 'Untreated', 'Alarm End', 1500, 'Kabin Operator (CAM 2)', 'TrialUNS2'],
        ];

        foreach ($dmsAlarms as $dms) {
            $list[] = [
                'guid'          => $dms[0],
                'desc'          => $dms[1],
                'category'      => $dms[2],
                'type'          => $dms[3],
                'severity'      => $dms[4],
                'handle_status' => $dms[5],
                'current_state' => $dms[6],
                'time'          => date('Y-m-d H:i:s', $baseTime - $dms[7]),
                'location'      => $dms[8],
                'vehicle'       => $dms[9],
                'company'       => 'Hpu',
            ];
        }

        // 2. KATEGORI ADAS (Advanced Driver Assistance System - Bahaya Lalu Lintas Jalan & Tabrakan)
        $adasAlarms = [
            ['ALM-ADAS-001', 'Forward Collision Warning (FCW - Jarak Kritis)', 'ADAS Collision', 201, 'critical', 'Untreated', 'Alarm End', 90, 'Jalur Hauling KM 14', 'BDA-DT41107VV (RU-225)'],
            ['ALM-ADAS-002', 'Lane Departure Warning (LDW - Keluar Lajur)', 'ADAS Lane', 202, 'high', 'Untreated', 'Alarm End', 310, 'Jalur Hauling KM 15.5', 'HD-78501 (Trial UNS)'],
            ['ALM-ADAS-003', 'Tailgating / Jarak Iring Terlalu Dekat (< 30m)', 'ADAS Headway', 203, 'medium', 'Untreated', 'Alarm End', 600, 'Turunan KM 13', 'BDA-DT41107VV (RU-225)'],
            ['ALM-ADAS-004', 'Collision Rollover Alarm (Kemiringan Kritis)', 'ADAS Rollover (GSensor)', 204, 'critical', 'Untreated', 'Alarm End', 920, 'Front Disposal OPD-LW', 'TrialUNS2'],
            ['ALM-ADAS-005', 'Pengereman Mendadak Ekstrem (Harsh Braking)', 'ADAS Fierce Driving', 205, 'high', 'Untreated', 'Alarm End', 1350, 'Crossing TOS HPA', 'BDA-DT41110VV (RU-230)'],
            ['ALM-ADAS-006', 'Blind Spot Hazard / Unit Mendekati Sisi Kanan', 'ADAS BlindSpot', 206, 'medium', 'Untreated', 'Alarm End', 1700, 'Jalur Hauling KM 16', 'TrialUNS2'],
        ];

        foreach ($adasAlarms as $adas) {
            $list[] = [
                'guid'          => $adas[0],
                'desc'          => $adas[1],
                'category'      => $adas[2],
                'type'          => $adas[3],
                'severity'      => $adas[4],
                'handle_status' => $adas[5],
                'current_state' => $adas[6],
                'time'          => date('Y-m-d H:i:s', $baseTime - $adas[7]),
                'location'      => $adas[8],
                'vehicle'       => $adas[9],
                'company'       => 'Hpu',
            ];
        }

        // 3. KATEGORI OVERSPEED (Pelanggaran Batas Kecepatan Spasial Geofence)
        $speedAlarms = [
            ['ALM-SPD-001', 'Overspeed Jalur Hauling (48 km/j > batas 40 km/j)', 'Overspeed Hauling', 101, 'critical', 'Untreated', 'Alarm End', 45, 'Jalur Hauling HPA KM 14', 'BDA-DT41107VV (RU-225)'],
            ['ALM-SPD-002', 'Overspeed Area Front Loading (26 km/j > batas 20 km/j)', 'Overspeed Pit', 102, 'high', 'Untreated', 'Alarm End', 240, 'Pit Front Selatan HPA', 'HD-78501 (Trial UNS)'],
            ['ALM-SPD-003', 'Overspeed Persimpangan / Crossing (22 km/j > batas 15 km/j)', 'Overspeed Crossing', 103, 'high', 'Untreated', 'Alarm End', 510, 'Simpang Empat TOS / ERT', 'BDA-DT41107VV (RU-225)'],
            ['ALM-SPD-004', 'Overspeed Disposal Area (25 km/j > batas 15 km/j)', 'Overspeed Disposal', 104, 'medium', 'Untreated', 'Alarm End', 810, 'Disposal OPD LW', 'TrialUNS2'],
            ['ALM-SPD-005', 'Overspeed Turunan Curam KM 13 (36 km/j > batas 25 km/j)', 'Overspeed Hauling', 105, 'critical', 'Untreated', 'Alarm End', 1250, 'Turunan STA KM 13', 'BDA-DT41110VV (RU-230)'],
            ['ALM-SPD-006', 'Overspeed Area Workshop / Parkir (18 km/j > batas 10 km/j)', 'Overspeed Fasilitas', 106, 'medium', 'Untreated', 'Alarm End', 1600, 'Workshop HPU Central', 'TrialUNS2'],
        ];

        foreach ($speedAlarms as $spd) {
            $list[] = [
                'guid'          => $spd[0],
                'desc'          => $spd[1],
                'category'      => $spd[2],
                'type'          => $spd[3],
                'severity'      => $spd[4],
                'handle_status' => $spd[5],
                'current_state' => $spd[6],
                'time'          => date('Y-m-d H:i:s', $baseTime - $spd[7]),
                'location'      => $spd[8],
                'vehicle'       => $spd[9],
                'company'       => 'Hpu',
            ];
        }

        return $list;
    }

    /**
     * GET /api/cmsv6/track?begintime=...&endtime=...&page=1&records=1
     * Riwayat track / last known location
     */
    public function trackDetail(Request $request): JsonResponse
    {
        $params = [
            'devIdno'     => $request->query('devIdno', $this->deviceId),
            'begintime'   => $request->query('begintime', ''),
            'endtime'     => $request->query('endtime', ''),
            'currentPage' => $request->query('page', 1),
            'pageRecords' => $request->query('records', 100),
            'toMap'       => $request->query('toMap', 2),
        ];
        if ($request->filled('distance')) $params['distance'] = (int) $request->query('distance');
        if ($request->filled('parkTime')) $params['parkTime'] = (int) $request->query('parkTime');

        $data = $this->callWithRetry('/808gps/StandardApiAction_queryTrackDetail.action', $params);
        return response()->json($data);
    }

    /**
     * GET /api/cmsv6/vehicle-info
     * Info kendaraan & driver terdaftar di CMSV6
     */
    public function vehicleInfo(): JsonResponse
    {
        $data = $this->callWithRetry('/808gps/StandardApiAction_findVehicleInfoByDeviceId.action', [
            'devIdno' => $this->deviceId,
        ]);
        return response()->json($data);
    }

    /**
     * POST /api/cmsv6/snapshot
     * Paksa dashcam mengambil foto dari kamera kabin (channel 2)
     * Mengembalikan URL foto yang bisa diakses browser
     */
    public function snapshot(Request $request): JsonResponse
    {
        $channel = (int) $request->input('channel', 2); // Default: kabin

        $data = $this->callWithRetry('/808gps/StandardApiAction_deviceSnapshot.action', [
            'devIdno' => $request->input('devIdno', $this->deviceId),
            'channel' => $channel,
        ]);

        Log::info('[CMSV6] Snapshot response raw', ['data' => $data]);

        if (($data['result'] ?? -1) !== 0) {
            return response()->json([
                'result'       => $data['result'] ?? -1,
                'photo_url'    => null,
                '_proxy_error' => $data['_proxy_error'] ?? 'Snapshot gagal. Periksa apakah dashcam online.',
                '_raw'         => $data,
            ]);
        }

        // Ambil URL foto dari berbagai kemungkinan field
        $rawUrl = $data['url'] ?? $data['path'] ?? $data['file'] ?? $data['imageUrl'] ?? $data['picUrl'] ?? null;
        $photoUrl = null;

        if ($rawUrl) {
            $photoUrl = str_starts_with($rawUrl, 'http') ? $rawUrl : "{$this->base}/" . ltrim($rawUrl, '/');
        }

        return response()->json([
            'result'    => 0,
            'photo_url' => $photoUrl,
            '_raw'      => $data,  // untuk debugging firmware-spesifik
        ]);
    }

    /**
     * GET /api/cmsv6/stream
     * Proxy stream FLV langsung dari CMSV6 Gateway port 6604 ke browser (HTTPS & bypass mixed-content)
     */
    public function streamProxy(Request $request)
    {
        $jsession = $request->query('jsession') ?: $this->getSession();
        $dev      = $request->query('dev', $this->deviceId);
        $channel  = (int) $request->query('ch', 0);
        $stream   = (int) $request->query('stream', 1);

        $mediaHost = env('CMSV6_MEDIA_HOST', '10.10.0.33:6604');
        $streamUrl = "http://{$mediaHost}/3/3?AVType=1&jsession={$jsession}&DevIDNO={$dev}&Channel={$channel}&Stream={$stream}";

        return response()->stream(function () use ($streamUrl) {
            $context = stream_context_create([
                'http' => [
                    'timeout' => 15,
                ]
            ]);
            $fp = @fopen($streamUrl, 'rb', false, $context);
            if ($fp) {
                while (!feof($fp) && !connection_aborted()) {
                    $chunk = fread($fp, 16384);
                    if ($chunk !== false && strlen($chunk) > 0) {
                        echo $chunk;
                        flush();
                    }
                }
                fclose($fp);
            }
        }, 200, [
            'Content-Type' => 'video/x-flv',
            'Cache-Control' => 'no-cache, no-store, must-revalidate',
            'Pragma' => 'no-cache',
            'Expires' => '0',
            'Access-Control-Allow-Origin' => '*',
            'X-Accel-Buffering' => 'no',
        ]);
    }
}
