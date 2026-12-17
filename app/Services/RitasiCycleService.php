<?php

namespace App\Services;

use App\Models\RitasiLog;
use Carbon\Carbon;

/**
 * Mesin deteksi ritasi & cycle time dari riwayat GPS CMSV6 (terkalibrasi pada log BDA & KJA).
 *
 * Temuan empiris log production (16-17 Des 2026):
 * - Bit PTO (s2 & 1) tidak aktif (0 di seluruh MDVR), sehingga dumping dideteksi via dwell di geofence Jetty/Port/ROM.
 * - Clock device (gt) campuran WIB (+0h vs rt server) dan WITA (+1h vs rt server); dinormalisasi via modus (gt - rt) pada titik non-supplement.
 * - queryTrackDetail(distance=50, parkTime=30) memadatkan puluhan ribu titik menjadi ratusan titik stop/turning dengan sp sering null.
 * - BDA hauling ~44 km searah (~88 km PP, ~160-200 mnt/siklus); KJA hauling ~30 km searah (~60 km PP, ~110-140 mnt/siklus).
 */
class RitasiCycleService
{
    public const EXCAVATOR_RADIUS_M = 250.0;
    public const PIT_COMPLEX_RADIUS_M = 1250.0;
    public const DUMP_TOLERANCE_M = 100.0;
    public const MIN_LONG_HAUL_KM = 5.0;
    public const LOAD_MERGE_GAP_SEC = 2700;     // 45 menit
    public const DUMP_MERGE_GAP_SEC = 1800;     // 30 menit
    public const DUMP_DEDUP_SEC = 1800;         // 30 menit antar ritasi
    public const MAX_LOAD_TO_DUMP_SEC = 43200;  // 12 jam (tetap hitung rit jika truk bermuatan parkir saat ganti shift)
    public const MAX_CLEAN_LEG_SEC = 14400;     // 4 jam (di atas ini ditandai completed_delayed agar tidak merusak rata-rata CT)
    public const MAX_CLEAN_LOAD_SEC = 5400;     // 90 menit (cap loading dwell agar parkir ganti shift tidak dihitung LT)
    public const MAX_CLEAN_DUMP_SEC = 3600;     // 60 menit

    public static function haversineMeters(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $r = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);
        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
        return $r * 2 * atan2(sqrt($a), sqrt(max(0.0, 1.0 - $a)));
    }

    public static function isPointInPolygon(float $lat, float $lng, array $polygon): bool
    {
        $inside = false;
        $count = count($polygon);
        if ($count < 3) return false;
        for ($i = 0, $j = $count - 1; $i < $count; $j = $i++) {
            $xi = (float) ($polygon[$i][0] ?? 0);
            $yi = (float) ($polygon[$i][1] ?? 0);
            $xj = (float) ($polygon[$j][0] ?? 0);
            $yj = (float) ($polygon[$j][1] ?? 0);
            $intersect = (($yi > $lng) !== ($yj > $lng))
                && ($lat < ($xj - $xi) * ($lng - $yi) / (($yj - $yi) ?: 1e-9) + $xi);
            if ($intersect) $inside = !$inside;
        }
        return $inside;
    }

    public static function isInsideGeofence(float $lat, float $lng, array $gf, float $extraRadiusM = 0.0): bool
    {
        if (($gf['geometry_type'] ?? '') === 'polygon' && !empty($gf['_polygon']) && is_array($gf['_polygon'])) {
            if (self::isPointInPolygon($lat, $lng, $gf['_polygon'])) {
                return true;
            }
        }
        $radius = max(50.0, (float) ($gf['radius'] ?? 150)) + $extraRadiusM;
        return self::haversineMeters($lat, $lng, (float) $gf['latitude'], (float) $gf['longitude']) <= $radius;
    }

    public static function isCoalDumpingZone(array $gf, string $site): bool
    {
        if (($gf['type'] ?? '') !== 'dumping') return false;
        $siteUpper = strtoupper($site);
        $name = strtolower((string) ($gf['name'] ?? ''));
        if (in_array($siteUpper, MasterFleetService::COAL_ONLY_SITES, true)) {
            if (preg_match('/disposal\s+ob|\bopd\b|\bipd\b|\bwmp\b/', $name)) {
                return false;
            }
            return (bool) preg_match('/jetty|port|pelabuhan|\brom\b/', $name);
        }
        return true;
    }

    public static function prepareGeofences(array $geofences): array
    {
        foreach ($geofences as &$gf) {
            if (($gf['geometry_type'] ?? '') === 'polygon' && !empty($gf['coordinates_json'])) {
                $poly = is_array($gf['coordinates_json'])
                    ? $gf['coordinates_json']
                    : json_decode((string) $gf['coordinates_json'], true);
                $gf['_polygon'] = (is_array($poly) && count($poly) >= 3) ? $poly : null;
            } else {
                $gf['_polygon'] = null;
            }
        }
        unset($gf);
        return $geofences;
    }

    /**
     * Normalisasi titik track CMSV6 ke UTC epoch seconds, urut kronologis, dan buang glitch GPS.
     *
     * @return array{points: array, offset_hours: int}
     */
    public static function normalizeTrackPoints(array $rawTracks, ?int $defaultOffsetHours = null): array
    {
        $offsets = [];
        foreach ($rawTracks as $p) {
            if (!empty($p['ifSupplement'])) continue;
            $gt = self::parseRawTimestamp($p['gt'] ?? null);
            $rt = self::parseRawTimestamp($p['rt'] ?? null);
            if ($gt !== null && $rt !== null) {
                $diff = $gt - $rt;
                if (abs($diff) <= 43200) {
                    $h = (int) round($diff / 3600);
                    $offsets[$h] = ($offsets[$h] ?? 0) + 1;
                }
            }
        }
        if (!empty($offsets)) {
            arsort($offsets);
            $offsetHours = (int) array_key_first($offsets);
        } else {
            $offsetHours = $defaultOffsetHours ?? 0;
        }

        $parsed = [];
        foreach ($rawTracks as $p) {
            $gt = self::parseRawTimestamp($p['gt'] ?? null);
            if ($gt === null) continue;

            $lat = isset($p['lat']) ? ((float) $p['lat']) / 1_000_000.0 : (float) ($p['mlat'] ?? 0);
            $lng = isset($p['lng']) ? ((float) $p['lng']) / 1_000_000.0 : (float) ($p['mlng'] ?? 0);
            if (($lat == 0.0 && $lng == 0.0) || abs($lat) > 90 || abs($lng) > 180) {
                continue;
            }

            // Server CMSV6 `rt` berada di WIB (UTC+7); kurangi offset device -> WIB, lalu -7 jam -> UTC
            $wibTs = $gt - ($offsetHours * 3600);
            $utcTs = $wibTs - (7 * 3600);
            $s2 = (int) ($p['s2'] ?? 0);
            $s1 = (int) ($p['s1'] ?? 0);
            $parsed[$utcTs] = [
                'utc_ts'    => $utcTs,
                'lat'       => $lat,
                'lng'       => $lng,
                'speed'     => isset($p['sp']) && $p['sp'] !== null ? ((float) $p['sp']) / 10.0 : 0.0,
                'lc_m'      => isset($p['lc']) && $p['lc'] !== null ? (float) $p['lc'] : 0.0,
                'engine_on' => ($s1 & 1) === 1,
                'pto_on'    => ($s2 & 1) === 1,
            ];
        }

        ksort($parsed);
        $clean = [];
        foreach ($parsed as $pt) {
            if (!empty($clean)) {
                $prev = $clean[count($clean) - 1];
                $dt = $pt['utc_ts'] - $prev['utc_ts'];
                $dist = self::haversineMeters($prev['lat'], $prev['lng'], $pt['lat'], $pt['lng']);
                $dLc = abs($pt['lc_m'] - $prev['lc_m']);
                // Buang lompatan GPS mustahil (> 140 km/jam, atau > 5 km tapi odometer valid hampir tidak berubah)
                $impossibleSpeed = $dt > 0 && $dist > 2000 && ($dist / $dt) > 39.0;
                $staleOdometerJump = $dt > 0 && $dt < 3600 && $dist > 5000
                    && $pt['lc_m'] > 0 && $prev['lc_m'] > 0 && $dLc < $dist * 0.25;
                if ($impossibleSpeed || $staleOdometerJump) {
                    continue;
                }
            }
            $clean[] = $pt;
        }

        return ['points' => $clean, 'offset_hours' => $offsetHours];
    }

    public static function parseRawTimestamp(mixed $val): ?int
    {
        if (!is_string($val) || strlen(trim($val)) < 19) return null;
        $ts = strtotime(substr(trim($val), 0, 19) . ' UTC');
        return $ts === false ? null : $ts;
    }

    /**
     * Cari excavator batubara terdekat pada timestamp tertentu (fallback ke posisi terakhir excavator).
     */
    public static function findNearestExcavator(float $lat, float $lng, int $utcTs, array $excavators, float $maxMeters = self::EXCAVATOR_RADIUS_M): ?array
    {
        $best = null;
        $bestDist = $maxMeters;

        foreach ($excavators as $ex) {
            $exLat = null;
            $exLng = null;
            if (!empty($ex['points'])) {
                $bestDt = PHP_INT_MAX;
                foreach ($ex['points'] as $ep) {
                    $dt = abs($ep['utc_ts'] - $utcTs);
                    if ($dt < $bestDt) {
                        $bestDt = $dt;
                        $exLat = $ep['lat'];
                        $exLng = $ep['lng'];
                    }
                    if ($ep['utc_ts'] > $utcTs && $dt > $bestDt) break;
                }
            }
            if (($exLat === null || $exLng === null) && isset($ex['lat'], $ex['lng']) && $ex['lat'] != 0) {
                $exLat = (float) $ex['lat'];
                $exLng = (float) $ex['lng'];
            }
            if ($exLat === null || $exLng === null) continue;

            $d = self::haversineMeters($lat, $lng, $exLat, $exLng);
            if ($d <= $bestDist) {
                $bestDist = $d;
                $best = [
                    'unit_code'  => $ex['unit_code'],
                    'distance_m' => round($d),
                ];
            }
        }

        return $best;
    }

    /**
     * Deteksi seluruh ritasi & cycle time dari track GPS yang sudah dinormalisasi.
     *
     * @return array<int, array<string, mixed>>
     */
    public static function detectCycles(string $deviceId, string $unitCode, string $site, array $points, array $geofences, array $excavators): array
    {
        if (count($points) < 2) return [];

        $siteUpper = strtoupper($site);
        $isLongHaul = in_array($siteUpper, MasterFleetService::COAL_ONLY_SITES, true);
        $prepared = self::prepareGeofences($geofences);
        $dumpZones = array_values(array_filter($prepared, fn($g) => self::isCoalDumpingZone($g, $siteUpper)));
        $loadZones = array_values(array_filter($prepared, fn($g) => ($g['type'] ?? '') === 'loading'));

        if (empty($dumpZones)) return [];

        // 1. Klasifikasikan setiap titik menjadi DUMP / LOAD / OTHER lalu gabungkan menjadi kunjungan (visit)
        $visits = [];
        $cur = null;

        foreach ($points as $pt) {
            $kind = null;
            $dumpGf = null;
            $loadGf = null;
            $exMatch = null;
            $loadSource = null;

            foreach ($dumpZones as $gf) {
                if (self::isInsideGeofence($pt['lat'], $pt['lng'], $gf, self::DUMP_TOLERANCE_M)) {
                    $kind = 'DUMP';
                    $dumpGf = $gf;
                    break;
                }
            }

            if ($kind === null) {
                $exMatch = self::findNearestExcavator($pt['lat'], $pt['lng'], $pt['utc_ts'], $excavators, self::EXCAVATOR_RADIUS_M);
                if ($exMatch !== null) {
                    $kind = 'LOAD';
                    $loadSource = 'excavator';
                }
                foreach ($loadZones as $gf) {
                    if (self::isInsideGeofence($pt['lat'], $pt['lng'], $gf, 0.0)) {
                        $kind = 'LOAD';
                        $loadGf = $gf;
                        $loadSource = $loadSource ?? 'geofence';
                        break;
                    }
                }
                // Fallback kompleks pit (1.25 km dari geofence loading / excavator) untuk BDA & KJA
                // shortcut: menjaga ritasi tidak hilang saat front geser di luar poligon lama; persempit jika poligon pit diperbarui.
                if ($kind === null && $isLongHaul) {
                    $bestGf = null;
                    $bestD = self::PIT_COMPLEX_RADIUS_M;
                    foreach ($loadZones as $gf) {
                        $d = self::haversineMeters($pt['lat'], $pt['lng'], (float) $gf['latitude'], (float) $gf['longitude']);
                        if ($d <= $bestD) {
                            $bestD = $d;
                            $bestGf = $gf;
                        }
                    }
                    $farEx = self::findNearestExcavator($pt['lat'], $pt['lng'], $pt['utc_ts'], $excavators, self::PIT_COMPLEX_RADIUS_M);
                    if ($bestGf !== null || $farEx !== null) {
                        $kind = 'LOAD';
                        $loadGf = $bestGf;
                        $loadSource = 'pit_complex';
                    }
                }
            }

            if ($kind === null) {
                if ($cur !== null && $cur['kind'] === 'DUMP') {
                    // Biarkan tergabung jika titik DUMP berikutnya masih <= DUMP_MERGE_GAP_SEC
                }
                continue;
            }

            $mergeGap = $kind === 'DUMP' ? self::DUMP_MERGE_GAP_SEC : self::LOAD_MERGE_GAP_SEC;
            if ($cur !== null && $cur['kind'] === $kind && ($pt['utc_ts'] - $cur['last_ts']) <= $mergeGap) {
                $cur['last_ts'] = $pt['utc_ts'];
                $cur['last_lc'] = $pt['lc_m'] > 0 ? $pt['lc_m'] : $cur['last_lc'];
                $cur['pto'] = $cur['pto'] || $pt['pto_on'];
                if ($loadGf && !$cur['geofence']) $cur['geofence'] = $loadGf;
                if ($dumpGf && !$cur['geofence']) $cur['geofence'] = $dumpGf;
                if ($exMatch && (!$cur['excavator'] || $exMatch['distance_m'] < $cur['excavator']['distance_m'])) {
                    $cur['excavator'] = $exMatch;
                    $cur['source'] = 'excavator';
                }
                if ($kind === 'LOAD' && $loadSource === 'geofence' && $cur['source'] === 'pit_complex') {
                    $cur['source'] = 'geofence';
                }
            } else {
                if ($cur !== null) $visits[] = $cur;
                $cur = [
                    'kind'      => $kind,
                    'first_ts'  => $pt['utc_ts'],
                    'last_ts'   => $pt['utc_ts'],
                    'first_lc'  => $pt['lc_m'],
                    'last_lc'   => $pt['lc_m'],
                    'lat'       => $pt['lat'],
                    'lng'       => $pt['lng'],
                    'geofence'  => $dumpGf ?? $loadGf,
                    'excavator' => $exMatch,
                    'source'    => $loadSource ?? 'geofence',
                    'pto'       => $pt['pto_on'],
                ];
            }
        }
        if ($cur !== null) $visits[] = $cur;

        // 2. Pasangkan kunjungan LOAD -> DUMP (-> LOAD berikutnya untuk menutup Travel Kosong)
        $trips = [];
        $lastLoad = null;
        $lastDumpTs = null;
        $openTripIdx = null;
        $shiftCounts = [];

        foreach ($visits as $v) {
            if ($v['kind'] === 'LOAD') {
                if ($openTripIdx !== null) {
                    $open = &$trips[$openTripIdx];
                    $tet = max(60, $v['first_ts'] - $open['_dump_last_ts']);
                    if ($tet <= self::MAX_LOAD_TO_DUMP_SEC) {
                        $distEmpty = self::legDistanceKm(
                            $open['_dump_last_lc'],
                            $v['first_lc'],
                            $open['_dump_lat'],
                            $open['_dump_lng'],
                            $v['lat'],
                            $v['lng']
                        );
                        $isClean = $open['travel_load_time'] <= self::MAX_CLEAN_LEG_SEC
                            && $tet <= self::MAX_CLEAN_LEG_SEC
                            && $open['_raw_lt'] <= self::MAX_CLEAN_LOAD_SEC;
                        $open['travel_empty_time'] = $tet;
                        $open['distance_km'] = round($open['_dist_load_km'] + $distEmpty, 2);
                        $open['cycle_time_minutes'] = round(
                            ($open['loading_time'] + $open['travel_load_time'] + $open['dumping_time'] + $tet + 30) / 60.0,
                            1
                        );
                        $open['status'] = $isClean ? 'completed' : 'completed_delayed';
                    }
                    unset($open);
                    $openTripIdx = null;
                }
                // Simpan LOAD terbaru (pertahankan match excavator jika kunjungan masih dalam 1 siklus)
                if ($lastLoad === null || ($v['first_ts'] - $lastLoad['last_ts']) > self::LOAD_MERGE_GAP_SEC * 2) {
                    $lastLoad = $v;
                } else {
                    $lastLoad['last_ts'] = $v['last_ts'];
                    $lastLoad['last_lc'] = $v['last_lc'] > 0 ? $v['last_lc'] : $lastLoad['last_lc'];
                    if ($v['excavator'] && (!$lastLoad['excavator'] || $v['excavator']['distance_m'] < $lastLoad['excavator']['distance_m'])) {
                        $lastLoad['excavator'] = $v['excavator'];
                        $lastLoad['source'] = 'excavator';
                    }
                    if ($v['geofence'] && !$lastLoad['geofence']) {
                        $lastLoad['geofence'] = $v['geofence'];
                    }
                }
                continue;
            }

            // DUMP visit
            if ($lastLoad === null) continue;
            if ($lastDumpTs !== null && ($v['first_ts'] - $lastDumpTs) < self::DUMP_DEDUP_SEC) continue;

            $tlt = $v['first_ts'] - $lastLoad['last_ts'];
            if ($tlt < 60 || $tlt > self::MAX_LOAD_TO_DUMP_SEC) {
                continue;
            }

            $distLoad = self::legDistanceKm(
                $lastLoad['last_lc'],
                $v['first_lc'],
                $lastLoad['lat'],
                $lastLoad['lng'],
                $v['lat'],
                $v['lng']
            );
            if ($isLongHaul && $distLoad < self::MIN_LONG_HAUL_KM) {
                continue;
            }

            $enteredUtc = Carbon::createFromTimestampUTC($v['first_ts']);
            $shiftKey = MasterFleetService::shiftStartAtFor($siteUpper, $enteredUtc)->format('Y-m-d_H');
            $curShiftCnt = $shiftCounts[$shiftKey] ?? 0;
            if ($curShiftCnt >= (MasterFleetService::IMPOSSIBLE_RIT_PER_SHIFT - 1)) {
                $lastLoad = null;
                $lastDumpTs = $v['last_ts'];
                continue;
            }

            $rawLt = max(0, $lastLoad['last_ts'] - $lastLoad['first_ts']);
            $rawDt = max(0, $v['last_ts'] - $v['first_ts']);
            $lt = max(60, min($rawLt, self::MAX_CLEAN_LOAD_SEC));
            $dt = max(30, min($rawDt, self::MAX_CLEAN_DUMP_SEC));

            $dumpGf = $v['geofence'];
            $loadGf = $lastLoad['geofence'];
            $zoneLabel = trim(($dumpGf['name'] ?? '') . ' ' . ($loadGf['name'] ?? ''));

            $trips[] = [
                'device_id'           => $deviceId,
                'unit_code'           => $unitCode,
                'site'                => $siteUpper,
                'load_type'           => MasterFleetService::resolveMaterial($siteUpper, $zoneLabel, null),
                'geofence_id'         => (int) $dumpGf['id'],
                'pit_geofence_id'     => $loadGf ? (int) $loadGf['id'] : null,
                'dumping_geofence_id' => (int) $dumpGf['id'],
                'loading_time'        => $lt,
                'travel_load_time'    => $tlt,
                'dumping_time'        => $dt,
                'travel_empty_time'   => 0,
                'cycle_time_minutes'  => round(($lt + $tlt + $dt + 30) / 60.0, 1),
                'distance_km'         => round($distLoad, 2),
                'pto_confirmed'       => (bool) $v['pto'],
                'status'              => 'returning',
                'entered_at_utc'      => $v['first_ts'],
                'shift_key'           => $shiftKey,
                'matched_excavator'   => $lastLoad['excavator']['unit_code'] ?? null,
                'loading_source'      => $lastLoad['source'],
                'pit_name'            => $lastLoad['excavator']['unit_code'] ?? ($loadGf['name'] ?? 'Pit Area'),
                'dumping_name'        => $dumpGf['name'] ?? 'Jetty',
                '_raw_lt'             => $rawLt,
                '_dist_load_km'       => $distLoad,
                '_dump_last_ts'       => $v['last_ts'],
                '_dump_last_lc'       => $v['last_lc'],
                '_dump_lat'           => $v['lat'],
                '_dump_lng'           => $v['lng'],
            ];

            $shiftCounts[$shiftKey] = $curShiftCnt + 1;
            $openTripIdx = count($trips) - 1;
            $lastDumpTs = $v['last_ts'];
            $lastLoad = null;
        }

        return $trips;
    }

    private static function legDistanceKm(float $lc1M, float $lc2M, float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $straightKm = self::haversineMeters($lat1, $lng1, $lat2, $lng2) / 1000.0;
        if ($lc1M > 0 && $lc2M > $lc1M) {
            $dKm = ($lc2M - $lc1M) / 1000.0;
            // Odometer jalan tidak boleh lebih pendek dari jarak garis lurus (terjadi saat blind spot)
            if ($dKm >= max(0.5, $straightKm * 0.9) && $dKm <= 200.0) {
                return $dKm;
            }
        }
        return round($straightKm * 1.38, 2);
    }

    /**
     * Simpan ritasi hasil replay secara idempoten (dedup +-30 menit per device_id + guard < 6 rit/shift).
     *
     * @return array{inserted: int, updated: int, skipped: int}
     */
    public static function persistTrips(array $trips): array
    {
        $appTz = (string) config('app.timezone', 'UTC');
        $inserted = 0;
        $updated = 0;
        $skipped = 0;

        foreach ($trips as $t) {
            $enteredUtc = Carbon::createFromTimestampUTC((int) $t['entered_at_utc']);
            $enteredApp = $enteredUtc->copy()->timezone($appTz);
            $winStart = $enteredApp->copy()->subSeconds(self::DUMP_DEDUP_SEC);
            $winEnd = $enteredApp->copy()->addSeconds(self::DUMP_DEDUP_SEC);

            $existing = RitasiLog::where('device_id', $t['device_id'])
                ->whereBetween('entered_at', [$winStart, $winEnd])
                ->first();

            if ($existing) {
                if ($existing->status === 'returning' && $t['status'] !== 'returning') {
                    $existing->update([
                        'travel_empty_time'  => $t['travel_empty_time'],
                        'cycle_time_minutes' => $t['cycle_time_minutes'],
                        'distance_km'        => $t['distance_km'],
                        'status'             => $t['status'],
                        'load_type'          => $t['load_type'],
                    ]);
                    $updated++;
                } else {
                    $skipped++;
                }
                continue;
            }

            $shiftStart = MasterFleetService::shiftStartAtFor($t['site'], $enteredUtc);
            $shiftEnd = $shiftStart->copy()->addHours(12);
            $dbShiftCount = RitasiLog::where('device_id', $t['device_id'])
                ->whereBetween('entered_at', [
                    $shiftStart->copy()->timezone($appTz),
                    $shiftEnd->copy()->timezone($appTz),
                ])
                ->count();

            if ($dbShiftCount >= (MasterFleetService::IMPOSSIBLE_RIT_PER_SHIFT - 1)) {
                $skipped++;
                continue;
            }

            RitasiLog::create([
                'device_id'           => $t['device_id'],
                'unit_code'           => $t['unit_code'],
                'load_type'           => $t['load_type'],
                'geofence_id'         => $t['geofence_id'],
                'pit_geofence_id'     => $t['pit_geofence_id'],
                'dumping_geofence_id' => $t['dumping_geofence_id'],
                'loading_time'        => $t['loading_time'],
                'travel_load_time'    => $t['travel_load_time'],
                'dumping_time'        => $t['dumping_time'],
                'travel_empty_time'   => $t['travel_empty_time'],
                'cycle_time_minutes'  => $t['cycle_time_minutes'],
                'distance_km'         => $t['distance_km'],
                'pto_confirmed'       => $t['pto_confirmed'],
                'status'              => $t['status'],
                'entered_at'          => $enteredApp,
            ]);
            $inserted++;
        }

        return ['inserted' => $inserted, 'updated' => $updated, 'skipped' => $skipped];
    }
}
