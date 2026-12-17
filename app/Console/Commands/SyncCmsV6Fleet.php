<?php

namespace App\Console\Commands;

use App\Services\CmsV6Client;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

class SyncCmsV6Fleet extends Command
{
    protected $signature = 'cmsv6:sync-fleet
        {--sites= : Filter site comma-separated (default: semua site CMSV6)}
        {--refresh-all : Resolve ulang devIdno meski sudah ada di cmsv6_base_fleet.json}
        {--fix-kja-geofences : Perbaiki label site HPA -> KJA untuk geofence konsesi KJA (Tambang Utama)}';

    protected $description = 'Sinkronkan daftar unit & devIdno dari CMSV6 production (AccountAction_getUserDeviceAuthorization) ke storage/app/cmsv6_base_fleet.json.';

    public function handle(): int
    {
        if ($this->option('fix-kja-geofences')) {
            $this->fixKjaGeofences();
        }

        $client = new CmsV6Client(15);
        $this->info("Mengambil daftar unit resmi dari CMSV6 ({$client->baseUrl()})...");
        $infos = $client->fetchAuthorizedVehicles();

        if (empty($infos)) {
            $this->error('Gagal mengambil daftar unit dari CMSV6 (infos kosong / tidak terkoneksi).');
            return self::FAILURE;
        }

        $existing = CmsV6Client::loadBaseFleet();
        $byPlate = [];
        $byDev = [];
        foreach ($existing as $row) {
            $p = strtoupper(trim((string) ($row['plateNo'] ?? ($row['id'] ?? ''))));
            $d = trim((string) ($row['deviceNo'] ?? ''));
            if ($p !== '' && $d !== '' && !str_starts_with($d, 'NO-DEV-')) {
                $byPlate[$p] = $d;
                $byDev[$d] = $row;
            }
        }

        $filterSites = [];
        if ($opt = trim((string) $this->option('sites'))) {
            $filterSites = array_values(array_filter(array_map(fn($s) => strtoupper(trim($s)), explode(',', $opt))));
        }
        $refreshAll = (bool) $this->option('refresh-all');

        $synced = [];
        $resolvedNow = 0;
        $reused = 0;
        $skipped = 0;
        $countsBySite = [];

        foreach ($infos as $info) {
            $name = trim((string) ($info['name'] ?? ''));
            if ($name === '') continue;
            $company = trim((string) ($info['companyName'] ?? ''));
            $site = CmsV6Client::normalizeSiteCode($company, $name);
            if (!empty($filterSites) && !in_array($site, $filterSites, true)) {
                continue;
            }

            $key = strtoupper($name);
            $devIdno = (!$refreshAll && isset($byPlate[$key])) ? $byPlate[$key] : '';
            if ($devIdno !== '') {
                $reused++;
            } else {
                $st = $client->getDeviceStatusByPlate($name);
                $devIdno = trim((string) ($st['id'] ?? ''));
                if ($devIdno !== '') {
                    $resolvedNow++;
                } else {
                    $skipped++;
                    $this->warn("  [skip] {$name} ({$site}) — devIdno tidak ditemukan.");
                    continue;
                }
            }

            $synced[$devIdno] = CmsV6Client::buildFleetEntry($name, $devIdno, $company, isset($info['id']) ? (string) $info['id'] : null);
            $countsBySite[$site] = ($countsBySite[$site] ?? 0) + 1;
        }

        // Jika dijalankan dengan --sites, pertahankan entri site lain yang sudah valid sebelumnya
        if (!empty($filterSites)) {
            foreach ($existing as $row) {
                $d = trim((string) ($row['deviceNo'] ?? ''));
                $s = strtoupper(trim((string) ($row['cmsv6_site'] ?? ($row['site'] ?? ''))));
                if ($d !== '' && !isset($synced[$d]) && !in_array($s, $filterSites, true) && !str_starts_with($d, 'NO-DEV-')) {
                    $synced[$d] = $row;
                }
            }
        }

        CmsV6Client::saveBaseFleet(array_values($synced));
        Cache::forget('cmsv6_online_map_v6');
        Cache::forget('cmsv6_online_map_v7');
        Cache::forget('hpu_op_geofences_v1');

        ksort($countsBySite);
        $this->info("Selesai! Total tersimpan: " . count($synced) . " unit (reused={$reused}, resolved={$resolvedNow}, skipped={$skipped}).");
        foreach ($countsBySite as $s => $c) {
            $this->line("  {$s}: {$c}");
        }
        return self::SUCCESS;
    }

    private function fixKjaGeofences(): void
    {
        $kjaOpNames = [
            'TURUNAN CURAM (GRADE 5.2%)',
            'PORT TAMBANG UTAMA',
            'OFFICE TAMBANG',
            'GD. HANDAK (ZONA BAHAYA)',
            'PIT MUSTAQIM',
            'IPD PANEL 1',
            'PIT WEST',
            'PANEL 2',
            'MESS KARYAWAN HPU (TAMBANG)',
            'WMP 04',
            'POS TOS',
            'POS ERT (EMERGENCY)',
            'JEMBATAN EAST',
            'WMP 14',
            'PIT EAST (COAL)',
            'BUKIT TINGGI',
            'PIT EAST (OB)',
            'PIT SINDORO',
            'WMP 15',
            'OPD SWB',
            'OPD SWT',
            'OPD HW',
            'VIEW POINT TAMBANG',
            'WMP 13',
            'WMP 11',
        ];

        $opUpdated = \App\Models\Geofence::where('site', 'HPA')
            ->where(function ($q) use ($kjaOpNames) {
                $q->whereIn('name', $kjaOpNames)
                  ->orWhere('name', 'like', '%(Tambang)%');
            })
            ->update(['site' => 'KJA']);

        $this->info("Geofence KJA diperbarui (site HPA -> KJA): {$opUpdated} baris.");
    }
}
