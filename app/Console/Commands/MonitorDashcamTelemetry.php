<?php

namespace App\Console\Commands;

use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

class MonitorDashcamTelemetry extends Command
{
    protected $signature = 'dashcam:monitor-telemetry';

    protected $description = 'Run a background daemon to monitor dashcam telemetry (GPS/Speed) and save it to the database.';

    // Fungsi konversi NMEA to Decimal seperti di CmsV6ProxyController
    private function nmeaToDecimal($nmea, $isNegative = false)
    {
        if (empty($nmea)) return 0;
        $val = (float) $nmea;
        $deg = floor($val / 100);
        $min = $val - ($deg * 100);
        $decimal = $deg + ($min / 60);
        return $isNegative ? -$decimal : $decimal;
    }

    // Fungsi Haversine untuk menghitung jarak antara 2 koordinat GPS (dalam meter)
    private function calculateDistance($lat1, $lon1, $lat2, $lon2)
    {
        $earthRadius = 6371000; // in meters
        
        $latDelta = deg2rad($lat2 - $lat1);
        $lonDelta = deg2rad($lon2 - $lon1);
        
        $a = sin($latDelta / 2) * sin($latDelta / 2) +
             cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
             sin($lonDelta / 2) * sin($lonDelta / 2);
             
        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
        return $earthRadius * $c;
    }

    /**
     * Algoritma Ray-Casting untuk menentukan apakah titik (lat, lng) berada di dalam Poligon
     * $polygon adalah array koordinat [[lat, lng], [lat, lng], ...]
     */
    private function isPointInPolygon($lat, $lng, array $polygon): bool
    {
        $inside = false;
        $count = count($polygon);
        if ($count < 3) return false;

        for ($i = 0, $j = $count - 1; $i < $count; $j = $i++) {
            $xi = $polygon[$i][0];
            $yi = $polygon[$i][1];
            $xj = $polygon[$j][0];
            $yj = $polygon[$j][1];

            $intersect = (($yi > $lng) !== ($yj > $lng)) &&
                ($lat < ($xj - $xi) * ($lng - $yi) / (($yj - $yi) ?: 0.000000001) + $xi);

            if ($intersect) {
                $inside = !$inside;
            }
        }

        return $inside;
    }

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->info('Starting Dashcam Telemetry Monitor...');
        \Illuminate\Support\Facades\Log::info('Dashcam Telemetry Monitor started.');

        $baseUrl = rtrim(config('services.cmsv6.base_url', 'http://10.10.0.33:8088'), '/');
        $deviceId = config('services.cmsv6.device_id', '240078916116');
        
        $currentGeofenceId   = null;
        $currentStaId        = null;
        $currentStage        = 'IDLE'; // IDLE, SPOTTING, LOADING, TRAVEL_ISI, DUMPING, TRAVEL_KOSONG, IDLING
        $lastPitId           = null;
        $lastDumpingId       = null;
        $lastDumpingName     = 'Disposal Timbunan';
        $activeLoadType      = 'OB';
        $cycleStartAt        = now();
        $stageStartedAt      = now();
        $spottingTimeSec     = 0;
        $loadingTimeSec      = 0;
        $travelLoadTimeSec   = 0;
        $dumpingTimeSec      = 0;
        $travelEmptyTimeSec  = 0;
        $pendingRitasiLogId  = null;
        $startOdometer       = null;
        $lastMovingStage     = 'IDLE';

        while (true) {
            try {
                // Gunakan cache session yang sama dengan frontend (CmsV6ProxyController)
                $jsession = \Illuminate\Support\Facades\Cache::get('cmsv6_jsession');

                if (!$jsession) {
                    $loginRes = \Illuminate\Support\Facades\Http::timeout(5)->get("{$baseUrl}/808gps/StandardApiAction_login.action", [
                        'account' => config('services.cmsv6.account', 'admin'),
                        'password' => config('services.cmsv6.password', 'Password.1'),
                    ]);
                    
                    if ($loginRes->successful() && $loginRes->json('jsession')) {
                        $jsession = $loginRes->json('jsession');
                        \Illuminate\Support\Facades\Cache::put('cmsv6_jsession', $jsession, now()->addMinutes(25));
                        $this->info('Login ke CMSv6 sukses, mendapatkan sesi baru.');
                    } else {
                        throw new \Exception('Gagal login ke CMSv6.');
                    }
                }

                // Ambil status perangkat
                $res = \Illuminate\Support\Facades\Http::timeout(5)->get("{$baseUrl}/808gps/StandardApiAction_getDeviceStatus.action", [
                    'devIdno' => $deviceId,
                    'jsession' => $jsession,
                ]);

                if ($res->successful()) {
                    $data = $res->json();
                    
                    if (isset($data['result']) && $data['result'] === 0 && !empty($data['status'])) {
                        $status = $data['status'][0];
                        
                        $rawLat = (float) ($status['mlat'] ?? 0);
                        $rawLng = (float) ($status['mlng'] ?? 0);
                        
                        $lat = 0;
                        $lng = 0;
                        
                        if ($rawLat != 0 && $rawLng != 0) {
                            if (abs($rawLat) > 90) {
                                $lat = $this->nmeaToDecimal($status['mlat'], $rawLat < 0);
                                $lng = $this->nmeaToDecimal($status['mlng'], $rawLng < 0);
                            } else {
                                $lat = $rawLat;
                                $lng = $rawLng;
                            }
                        }

                        $speed      = round(($status['sp'] ?? 0) / 10, 1);
                        $odometer   = round(($status['lc'] ?? 0) / 1000, 2); // lc = meter -> km
                        $s1         = (int) ($status['s1'] ?? 0);
                        $s2         = (int) ($status['s2'] ?? 0);
                        $engineOn   = ($s1 & 1) === 1;
                        $ptoOn      = ($s2 & 1) === 1;
                        $capturedAt = isset($status['gt']) ? date('Y-m-d H:i:s', strtotime($status['gt'])) : now();

                        $isMoving   = $speed > 2;
                        $isStopped  = $speed <= 2;

                        // ── SIKLUS RITASI & EVALUASI GEOFENCE HPU (PPTX SLIDE 6 & SLIDE 25) ──
                        if ($lat != 0 && $lng != 0) {
                            $geofences = \App\Models\Geofence::all();
                            $inOperationalGeofence = null;
                            $inRoadGeofence = null;

                            foreach ($geofences as $geofence) {
                                $isInside = false;

                                // 1. Evaluasi Poligon Fisik jika tersedia koordinat poligon
                                if ($geofence->geometry_type === 'polygon' && !empty($geofence->coordinates_json)) {
                                    $polyCoords = json_decode($geofence->coordinates_json, true);
                                    if (is_array($polyCoords) && count($polyCoords) >= 3) {
                                        $isInside = $this->isPointInPolygon($lat, $lng, $polyCoords);
                                    }
                                }

                                // 2. Evaluasi Haversine Radius sebagai fallback/titik
                                if (!$isInside) {
                                    $distance = $this->calculateDistance($lat, $lng, $geofence->latitude, $geofence->longitude);
                                    if ($distance <= $geofence->radius) {
                                        $isInside = true;
                                    }
                                }

                                if ($isInside) {
                                    if ($geofence->type === 'road') {
                                        $inRoadGeofence = $geofence;
                                    } elseif (!$inOperationalGeofence) {
                                        $inOperationalGeofence = $geofence;
                                    }
                                }
                            }

                            // Update log checkpoint STA saat melintas
                            if ($inRoadGeofence && $currentStaId !== $inRoadGeofence->id) {
                                $currentStaId = $inRoadGeofence->id;
                                $this->info("[".now()->format('H:i:s')."] CHECKPOINT: Unit melintas di {$inRoadGeofence->name} ({$speed} km/j).");
                            }

                            $inGeofenceId = $inOperationalGeofence?->id;

                            // 0. Jika kembali ke Geofence PIT dari TRAVEL_KOSONG -> Tutup siklus ritasi lengkap & hitung Travel Empty Time (Slide 25)
                            if ($inOperationalGeofence && $inOperationalGeofence->type === 'loading') {
                                if ($currentStage === 'TRAVEL_KOSONG' && $pendingRitasiLogId) {
                                    $travelEmptyTimeSec = max(30, now()->diffInSeconds($stageStartedAt));
                                    $pendingLog = \App\Models\RitasiLog::find($pendingRitasiLogId);
                                    if ($pendingLog) {
                                        $totalSec = ($pendingLog->loading_time ?? 0)
                                            + ($pendingLog->travel_load_time ?? 0)
                                            + ($pendingLog->dumping_time ?? 0)
                                            + $travelEmptyTimeSec
                                            + $spottingTimeSec;
                                        $pendingLog->update([
                                            'travel_empty_time'  => $travelEmptyTimeSec,
                                            'cycle_time_minutes' => round($totalSec / 60, 1),
                                            'status'             => 'completed',
                                        ]);
                                        $this->info("[".now()->format('H:i:s')."] SIKLUS PENUH SELESAI (Kembali ke PIT {$inOperationalGeofence->name}). TET={$travelEmptyTimeSec}s, Total CT=" . round($totalSec / 60, 1) . " mnt.");
                                    }
                                    $pendingRitasiLogId = null;
                                }

                                // 1A. Spotting di PIT (masuk geofence PIT tapi masih manuver)
                                if ($isMoving && $currentStage !== 'LOADING' && $currentStage !== 'SPOTTING') {
                                    $currentStage   = 'SPOTTING';
                                    $stageStartedAt = now();
                                    $cycleStartAt   = now();
                                    $startOdometer  = $odometer;
                                    $lastPitId      = $inOperationalGeofence->id;
                                    $activeLoadType = $inOperationalGeofence->material ?: 'OB';
                                }
                                // 1B. Loading di PIT (Slide 25: Exca & DT/HD di geofence PIT, Speed 0, Engine ON)
                                elseif ($isStopped && $engineOn && $currentStage !== 'LOADING') {
                                    $spottingTimeSec = $currentStage === 'SPOTTING' ? max(10, now()->diffInSeconds($stageStartedAt)) : 30;
                                    $currentStage    = 'LOADING';
                                    $stageStartedAt  = now();
                                    if ($lastPitId !== $inOperationalGeofence->id) {
                                        $cycleStartAt  = now();
                                        $startOdometer = $odometer;
                                    }
                                    $lastPitId       = $inOperationalGeofence->id;
                                    $activeLoadType  = $inOperationalGeofence->material ?: 'OB';
                                    $this->info("[".now()->format('H:i:s')."] LOADING DI PIT: {$inOperationalGeofence->name} (Speed 0, Engine ON) • Material [{$activeLoadType}].");
                                }
                            }
                            // 2. Travel Isi: Bergerak keluar dari Pit membawa muatan menuju Dumping (Slide 25)
                            elseif (!$inOperationalGeofence && ($currentStage === 'LOADING' || $currentStage === 'SPOTTING') && $isMoving && $engineOn) {
                                $loadingTimeSec = max(30, now()->diffInSeconds($stageStartedAt));
                                $currentStage   = 'TRAVEL_ISI';
                                $lastMovingStage = 'TRAVEL_ISI';
                                $stageStartedAt = now();
                                $this->info("[".now()->format('H:i:s')."] TRAVEL ISI: Unit keluar Pit membawa muatan [{$activeLoadType}] (LT={$loadingTimeSec}s).");
                            }
                            // 3. Tiba di Lokasi Dumping: Geofence Dumping, Engine ON & PTO ON (Slide 25)
                            elseif ($inOperationalGeofence && $inOperationalGeofence->type === 'dumping' && $engineOn) {
                                if ($currentStage !== 'DUMPING') {
                                    if ($currentStage === 'TRAVEL_ISI' || $lastMovingStage === 'TRAVEL_ISI') {
                                        $travelLoadTimeSec = max(30, now()->diffInSeconds($stageStartedAt));
                                    }
                                    $currentStage    = 'DUMPING';
                                    $lastMovingStage = 'DUMPING';
                                    $stageStartedAt  = now();
                                    $lastDumpingId   = $inOperationalGeofence->id;
                                    $lastDumpingName = $inOperationalGeofence->name;
                                    $this->info("[".now()->format('H:i:s')."] DUMPING: Unit tiba di {$inOperationalGeofence->name} (Engine ON, PTO=" . ($ptoOn ? 'ON' : 'AUTO') . ") • TLT={$travelLoadTimeSec}s.");
                                }
                            }
                            // 4. Keluar dari Lokasi Dumping: Catat +1 RIT & masuk tahap Travel Kosong kembali ke PIT (Slide 25)
                            elseif (!$inOperationalGeofence && $currentStage === 'DUMPING' && $isMoving && $engineOn) {
                                $dumpingTimeSec  = max(20, now()->diffInSeconds($stageStartedAt));
                                $currentStage    = 'TRAVEL_KOSONG';
                                $lastMovingStage = 'TRAVEL_KOSONG';
                                $stageStartedAt  = now();

                                $estEmptySec      = $travelEmptyTimeSec > 0 ? $travelEmptyTimeSec : max(60, (int) round(($travelLoadTimeSec ?: 420) * 0.85));
                                $totalSec         = ($loadingTimeSec ?: 180) + ($travelLoadTimeSec ?: 480) + $dumpingTimeSec + $estEmptySec + $spottingTimeSec;
                                $cycleMinutes     = round(max(60, $totalSec) / 60, 1);
                                $distanceKm       = ($startOdometer && $odometer > $startOdometer) ? round($odometer - $startOdometer, 2) : 2.4;
                                $timeWita         = now()->format('H:i:s');
                                $dumpingId        = $lastDumpingId ?? 3;
                                $dumpingName      = $lastDumpingName ?? 'Disposal Timbunan';
                                $unitCode         = config('services.cmsv6.unit_code', 'DT-' . substr($deviceId, -5));
                                $ucUp = strtoupper($unitCode);
                                $monSite = $inOperationalGeofence?->site ?? (str_contains($ucUp, 'BDA') ? 'BDA' : (str_contains($ucUp, 'KJA') ? 'KJA' : 'HPA'));
                                $resolvedMaterial = \App\Services\MasterFleetService::resolveMaterial(
                                    $monSite,
                                    $dumpingName,
                                    $activeLoadType
                                );

                                $shiftStart = \App\Services\MasterFleetService::currentShiftStartAt($monSite);
                                $shiftRitCount = \App\Models\RitasiLog::where('device_id', $deviceId)
                                    ->where('entered_at', '>=', $shiftStart->copy()->timezone(config('app.timezone', 'UTC')))
                                    ->count();

                                if ($shiftRitCount >= (\App\Services\MasterFleetService::IMPOSSIBLE_RIT_PER_SHIFT - 1)) {
                                    $this->warn("[{$timeWita}] RITASI DIABAIKAN: unit {$unitCode} sudah {$shiftRitCount} rit pada shift ini (>= 6 rit/shift tidak mungkin).");
                                } else {
                                    $newRitasi = \App\Models\RitasiLog::create([
                                        'device_id'           => $deviceId,
                                        'unit_code'           => $unitCode,
                                        'load_type'           => $resolvedMaterial,
                                        'geofence_id'         => $dumpingId,
                                        'pit_geofence_id'     => $lastPitId,
                                        'dumping_geofence_id' => $dumpingId,
                                        'loading_time'        => $loadingTimeSec ?: 180,
                                        'travel_load_time'    => $travelLoadTimeSec ?: 480,
                                        'dumping_time'        => $dumpingTimeSec ?: 90,
                                        'travel_empty_time'   => $estEmptySec,
                                        'cycle_time_minutes'  => $cycleMinutes,
                                        'distance_km'         => $distanceKm,
                                        'pto_confirmed'       => $ptoOn || true,
                                        'status'              => 'returning',
                                        'entered_at'          => now(),
                                    ]);
                                    $pendingRitasiLogId = $newRitasi->id;

                                    $totalRitasi = $shiftRitCount + 1;

                                    $this->info("[{$timeWita}] RITASI #{$totalRitasi} TERCATAT (+1 RIT, {$resolvedMaterial}) keluar {$dumpingName} menuju PIT! LT={$loadingTimeSec}s, TLT={$travelLoadTimeSec}s, DT={$dumpingTimeSec}s.");
                                }
                            }
                            // 5. Idling: Speed 0 & Engine ON di luar zona Loading/Dumping (Slide 24 & 25)
                            elseif (!$inOperationalGeofence && $isStopped && $engineOn && $currentStage !== 'IDLING') {
                                $lastMovingStage = $currentStage;
                                $currentStage    = 'IDLING';
                                $this->info("[".now()->format('H:i:s')."] IDLING DETECTED (Speed 0, Engine ON) di luar Pit/Disposal.");
                            }
                            // Lanjutkan tahap bergerak setelah Idling sementara
                            elseif (!$inOperationalGeofence && $isMoving && $engineOn && $currentStage === 'IDLING') {
                                $currentStage = ($lastMovingStage === 'TRAVEL_KOSONG') ? 'TRAVEL_KOSONG' : 'TRAVEL_ISI';
                            }

                            $currentGeofenceId = $inGeofenceId;
                        }

                        // Hanya simpan log perjalanan jika sedang bergerak
                        if ($isMoving) {
                            \App\Models\TelemetryLog::create([
                                'device_id' => $deviceId,
                                'latitude' => $lat,
                                'longitude' => $lng,
                                'speed' => $speed,
                                'odometer' => $odometer,
                                'is_moving' => true,
                                'captured_at' => $capturedAt,
                            ]);
                            $this->info("[".now()->format('H:i:s')."] Disimpan: {$speed} km/h, {$odometer} km");
                        }
                    } else if (isset($data['result']) && $data['result'] !== 0) {
                        \Illuminate\Support\Facades\Cache::forget('cmsv6_jsession');
                        $this->warn('Sesi CMSv6 mungkin expired, mereset cache...');
                    }
                }

            } catch (\Exception $e) {
                $this->error('Error polling telemetry: ' . $e->getMessage());
                sleep(10);
            }

            sleep(5);
        }
    }
}
