<?php

namespace App\Console\Commands;

use App\Models\Geofence;
use App\Services\CmsV6Client;
use App\Services\MasterFleetService;
use App\Services\RitasiCycleService;
use Carbon\Carbon;
use Illuminate\Console\Command;

class SyncRitasiHistory extends Command
{
    protected $signature = 'ritasi:sync-history
        {--site=BDA,KJA : Daftar site comma-separated}
        {--hours=36 : Rentang jam ke belakang dari sekarang (WIB)}
        {--date= : Tanggal spesifik YYYY-MM-DD (menggantikan --hours, ambil 24 jam + buffer 6 jam)}
        {--unit= : Filter 1 kode unit/plat (substring match) untuk simulasi cepat}
        {--dry-run : Hanya simulasi & tampilkan hasil tanpa menulis ke database}';

    protected $description = 'Replay riwayat GPS CMSV6 (queryTrackDetail) untuk menghitung & menyimpan ritasi + cycle time aktual BDA/KJA.';

    public function handle(): int
    {
        $sites = array_values(array_filter(array_map(fn($s) => strtoupper(trim($s)), explode(',', (string) $this->option('site')))));
        $dryRun = (bool) $this->option('dry-run');
        $unitFilter = strtoupper(trim((string) $this->option('unit')));

        if ($dateOpt = trim((string) $this->option('date'))) {
            $beginWib = Carbon::parse($dateOpt . ' 00:00:00', 'Asia/Jakarta')->subHours(2);
            $endWib = Carbon::parse($dateOpt . ' 23:59:59', 'Asia/Jakarta')->addHours(4);
        } else {
            $hours = max(2, min(168, (int) $this->option('hours')));
            $endWib = Carbon::now('Asia/Jakarta')->addHours(2); // buffer clock WITA (+1h)
            $beginWib = Carbon::now('Asia/Jakarta')->subHours($hours + 2);
        }

        $beginStr = $beginWib->format('Y-m-d H:i:s');
        $endStr = $endWib->format('Y-m-d H:i:s');
        $cutoffLastSeenUtc = $beginWib->copy()->subDays(1)->timezone('UTC')->timestamp;

        $this->info(sprintf(
            '[%s] Sync ritasi %s | window CMSV6: %s .. %s WIB',
            $dryRun ? 'DRY-RUN' : 'LIVE',
            implode(',', $sites),
            $beginStr,
            $endStr
        ));

        $client = new CmsV6Client(20);
        $baseFleet = CmsV6Client::loadBaseFleet();
        $siteUnits = array_values(array_filter($baseFleet, function ($v) use ($sites) {
            $s = strtoupper(trim((string) ($v['cmsv6_site'] ?? ($v['site'] ?? ''))));
            $d = (string) ($v['deviceNo'] ?? '');
            return in_array($s, $sites, true) && $d !== '' && !str_starts_with($d, 'NO-DEV-');
        }));

        if (empty($siteUnits)) {
            $this->error('Tidak ada unit CMSV6 untuk site ' . implode(',', $sites) . '. Jalankan php artisan cmsv6:sync-fleet terlebih dahulu.');
            return self::FAILURE;
        }

        // Batch status terbaru untuk menyaring unit yang memang aktif dalam rentang waktu
        $statusMap = $client->getDeviceStatusBatch(array_column($siteUnits, 'deviceNo'));
        $geofencesBySite = [];
        foreach ($sites as $s) {
            $geofencesBySite[$s] = Geofence::where('site', $s)
                ->where('type', '!=', 'road')
                ->get(['id', 'name', 'site', 'type', 'latitude', 'longitude', 'radius', 'material', 'geometry_type', 'coordinates_json'])
                ->toArray();
        }

        // Kumpulkan posisi excavator batubara per site (track + posisi terakhir)
        $excavatorsBySite = [];
        foreach ($siteUnits as $u) {
            $type = MasterFleetService::inferUnitType((string) ($u['id'] ?? ''));
            if ($type !== 'EXCA') continue;
            $s = strtoupper((string) ($u['cmsv6_site'] ?? $u['site']));
            $dev = (string) $u['deviceNo'];
            $st = $statusMap[$dev] ?? null;
            $rawTrack = $client->queryTrack($dev, $beginStr, $endStr, 100, 120, 2);
            $norm = RitasiCycleService::normalizeTrackPoints($rawTrack, $s === 'KJA' ? 1 : 0);
            $excavatorsBySite[$s][] = [
                'unit_code' => $u['id'],
                'device_id' => $dev,
                'lat'       => isset($st['lat']) ? ((float) $st['lat']) / 1_000_000.0 : null,
                'lng'       => isset($st['lng']) ? ((float) $st['lng']) / 1_000_000.0 : null,
                'points'    => $norm['points'],
            ];
            $this->line(sprintf('  [EXCA %s] %s (%s): %d pts, last=(%.5f, %.5f)',
                $s, $u['id'], $dev, count($norm['points']),
                isset($st['lat']) ? $st['lat'] / 1e6 : 0,
                isset($st['lng']) ? $st['lng'] / 1e6 : 0
            ));
        }

        $allTrips = [];
        $checked = 0;
        $skippedStale = 0;
        $rows = [];

        foreach ($siteUnits as $u) {
            if (!MasterFleetService::isActiveHauler($u)) continue;
            $unitCode = (string) $u['id'];
            if ($unitFilter !== '' && !str_contains(strtoupper($unitCode), $unitFilter)) continue;

            $site = strtoupper((string) ($u['cmsv6_site'] ?? $u['site']));
            $dev = (string) $u['deviceNo'];
            $st = $statusMap[$dev] ?? null;

            if ($unitFilter === '' && $st !== null && !empty($st['gt'])) {
                $gtTs = RitasiCycleService::parseRawTimestamp($st['gt']);
                if ($gtTs !== null && ($gtTs - 7 * 3600) < $cutoffLastSeenUtc) {
                    $skippedStale++;
                    continue;
                }
            }

            $checked++;
            $rawTrack = $client->queryTrack($dev, $beginStr, $endStr, 50, 30, 4);
            $norm = RitasiCycleService::normalizeTrackPoints($rawTrack, $site === 'KJA' ? 1 : 0);
            $trips = RitasiCycleService::detectCycles(
                $dev,
                $unitCode,
                $site,
                $norm['points'],
                $geofencesBySite[$site] ?? [],
                $excavatorsBySite[$site] ?? []
            );

            $tz = MasterFleetService::siteTimezone($site);
            foreach ($trips as $t) {
                $allTrips[] = $t;
                $localTime = Carbon::createFromTimestampUTC($t['entered_at_utc'])->timezone($tz)->format('m-d H:i');
                $rows[] = [
                    $site,
                    $unitCode,
                    $localTime,
                    $t['load_type'],
                    $t['pit_name'] . ($t['matched_excavator'] ? ' *' : ''),
                    $t['dumping_name'],
                    round($t['loading_time'] / 60) . '/' . round($t['travel_load_time'] / 60) . '/' . round($t['dumping_time'] / 60) . '/' . round($t['travel_empty_time'] / 60),
                    $t['cycle_time_minutes'],
                    $t['distance_km'],
                    $t['status'],
                ];
            }
        }

        $this->info("Diperiksa: {$checked} hauler aktif (skip stale: {$skippedStale}), terdeteksi: " . count($allTrips) . ' ritasi.');
        if (!empty($rows)) {
            $this->table(
                ['Site', 'Unit', 'Tiba Jetty', 'Mat', 'Loading (*=Exca)', 'Dumping', 'LT/TLT/DT/TET (m)', 'CT (m)', 'Jarak (km)', 'Status'],
                array_slice($rows, 0, 80)
            );
            if (count($rows) > 80) {
                $this->line('  ... dan ' . (count($rows) - 80) . ' ritasi lainnya.');
            }
        }

        // Ringkasan per site
        foreach ($sites as $s) {
            $stTrips = array_values(array_filter($allTrips, fn($t) => $t['site'] === $s));
            $clean = array_values(array_filter($stTrips, fn($t) => $t['status'] === 'completed'));
            $exMatched = count(array_filter($stTrips, fn($t) => !empty($t['matched_excavator'])));
            $avgCt = !empty($clean) ? round(array_sum(array_column($clean, 'cycle_time_minutes')) / count($clean), 1) : 0;
            $avgDist = !empty($clean) ? round(array_sum(array_column($clean, 'distance_km')) / count($clean), 1) : 0;
            $this->info("  Ringkasan {$s}: total=" . count($stTrips) . " rit, clean_cycle=" . count($clean) . ", match_exca={$exMatched}, avg_CT={$avgCt} mnt, avg_dist={$avgDist} km PP.");
        }

        if (!$dryRun && !empty($allTrips)) {
            $res = RitasiCycleService::persistTrips($allTrips);
            $this->info("Tersimpan ke ritasi_logs: inserted={$res['inserted']}, updated={$res['updated']}, skipped={$res['skipped']}.");
        }

        return self::SUCCESS;
    }
}
