<?php

namespace App\Services;

use Illuminate\Http\Client\Pool;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Shared read-only HTTP client for CMSV6 production API (StandardApiAction / AccountAction).
 */
class CmsV6Client
{
    public const SESSION_CACHE_KEY = 'cmsv6_jsession';

    private string $base;
    private string $account;
    private string $password;
    private int $timeout;

    public function __construct(?int $timeout = 15)
    {
        $this->base     = rtrim((string) config('services.cmsv6.base_url', 'http://10.10.0.33:8088'), '/');
        $this->account  = (string) config('services.cmsv6.account', 'admin');
        $this->password = (string) config('services.cmsv6.password', 'Password.1');
        $this->timeout  = $timeout ?? 15;
    }

    public function baseUrl(): string
    {
        return $this->base;
    }

    public function getSession(bool $forceRefresh = false): ?string
    {
        if (!$forceRefresh) {
            $cached = Cache::get(self::SESSION_CACHE_KEY);
            if ($cached) return (string) $cached;
        }
        for ($attempt = 0; $attempt < 3; $attempt++) {
            try {
                $res = Http::timeout($this->timeout)->get("{$this->base}/808gps/StandardApiAction_login.action", [
                    'account'  => $this->account,
                    'password' => $this->password,
                ]);
                $data = $res->json();
                if (!empty($data['jsession'])) {
                    Cache::put(self::SESSION_CACHE_KEY, $data['jsession'], now()->addMinutes(25));
                    return (string) $data['jsession'];
                }
                Log::warning('[CMSV6] Login gagal', ['response' => $data]);
                break;
            } catch (\Throwable $e) {
                Log::warning("[CMSV6] Login attempt " . ($attempt + 1) . ": " . $e->getMessage());
                usleep(400_000);
            }
        }
        return null;
    }

    public function call(string $endpoint, array $params = [], int $retries = 2): array
    {
        $jsession = $this->getSession();
        if (!$jsession) {
            return ['result' => -1, '_proxy_error' => 'Tidak bisa login ke CMSV6'];
        }

        $data = ['result' => -1, '_proxy_error' => 'No attempt'];
        for ($i = 0; $i <= $retries; $i++) {
            $params['jsession'] = $jsession;
            try {
                $res = Http::timeout($this->timeout)->get("{$this->base}{$endpoint}", $params);
                $data = $res->json() ?? ['result' => -1, '_proxy_error' => 'Response bukan JSON'];
            } catch (\Throwable $e) {
                $data = ['result' => -1, '_proxy_error' => $e->getMessage()];
                usleep(350_000);
                continue;
            }

            // Re-login once on expired/invalid session codes (5 = errSessionNotExist)
            if (($data['result'] ?? -1) === 5 && $i < $retries) {
                $jsession = $this->getSession(true) ?? $jsession;
                continue;
            }
            break;
        }

        return $data;
    }

    /**
     * Ambil daftar seluruh kendaraan resmi dari CMSV6 (AccountAction_getUserDeviceAuthorization).
     * Mengembalikan array of ['id' => ..., 'name' => ..., 'companyName' => ...].
     */
    public function fetchAuthorizedVehicles(): array
    {
        $res = $this->call('/808gps/AccountAction_getUserDeviceAuthorization.action', []);
        if (($res['result'] ?? -1) !== 0) {
            return [];
        }
        $list = $res['vehicles'] ?? $res['infos'] ?? $res['data'] ?? $res['list'] ?? [];
        if (!is_array($list)) {
            foreach ($res as $k => $v) {
                if (is_array($v) && isset($v[0]['name'])) {
                    $list = $v;
                    break;
                }
            }
        }
        return is_array($list) ? $list : [];
    }

    /**
     * Resolve devIdno & status terbaru untuk 1 plat nomor (CMSV6 tidak mendukung batch koma pada vehiIdno).
     */
    public function getDeviceStatusByPlate(string $plate): ?array
    {
        $res = $this->call('/808gps/StandardApiAction_getDeviceStatus.action', ['vehiIdno' => $plate], 1);
        if (($res['result'] ?? -1) === 0 && !empty($res['status'][0])) {
            return $res['status'][0];
        }
        return null;
    }

    /**
     * Batch status untuk daftar devIdno secara paralel (chunk 50 lewat Http::pool).
     */
    public function getDeviceStatusBatch(array $devIds): array
    {
        $map = [];
        $clean = array_values(array_unique(array_filter($devIds, fn($d) => $d && !str_starts_with((string) $d, 'NO-DEV-'))));
        if (empty($clean)) {
            return [];
        }

        $jsession = $this->getSession();
        if (!$jsession) {
            return [];
        }

        $chunks = array_chunk($clean, 50);
        $responses = Http::pool(function (Pool $pool) use ($chunks, $jsession) {
            foreach ($chunks as $idx => $chunk) {
                $pool->as((string) $idx)->timeout($this->timeout)->get("{$this->base}/808gps/StandardApiAction_getDeviceStatus.action", [
                    'jsession' => $jsession,
                    'devIdno'  => implode(',', $chunk),
                ]);
            }
        });

        $needRetry = [];
        foreach ($chunks as $idx => $chunk) {
            $resp = $responses[(string) $idx] ?? null;
            $json = ($resp instanceof \Illuminate\Http\Client\Response && $resp->successful()) ? ($resp->json() ?? []) : null;
            if ($json && ($json['result'] ?? -1) === 0 && !empty($json['status']) && is_array($json['status'])) {
                foreach ($json['status'] as $st) {
                    if (!empty($st['id'])) {
                        $map[(string) $st['id']] = $st;
                    }
                }
            } elseif ($json && ($json['result'] ?? -1) === 5) {
                $needRetry[] = $chunk;
            }
        }

        if (!empty($needRetry) && ($fresh = $this->getSession(true))) {
            foreach ($needRetry as $chunk) {
                try {
                    $res = Http::timeout($this->timeout)->get("{$this->base}/808gps/StandardApiAction_getDeviceStatus.action", [
                        'jsession' => $fresh,
                        'devIdno'  => implode(',', $chunk),
                    ])->json() ?? [];
                    if (($res['result'] ?? -1) === 0 && !empty($res['status']) && is_array($res['status'])) {
                        foreach ($res['status'] as $st) {
                            if (!empty($st['id'])) {
                                $map[(string) $st['id']] = $st;
                            }
                        }
                    }
                } catch (\Throwable $e) {
                }
            }
        }

        return $map;
    }

    /**
     * Resolve devIdno untuk banyak plat nomor secara paralel via Http::pool.
     */
    public function resolvePlatesBatch(array $plates): array
    {
        $out = [];
        $clean = array_values(array_unique(array_filter(array_map('trim', $plates))));
        if (empty($clean)) return $out;
        $jsession = $this->getSession();
        if (!$jsession) return $out;

        foreach (array_chunk($clean, 25) as $batch) {
            $responses = Http::pool(function (Pool $pool) use ($batch, $jsession) {
                foreach ($batch as $idx => $plate) {
                    $pool->as((string) $idx)->timeout($this->timeout)->get("{$this->base}/808gps/StandardApiAction_getDeviceStatus.action", [
                        'jsession' => $jsession,
                        'vehiIdno' => $plate,
                    ]);
                }
            });
            foreach ($batch as $idx => $plate) {
                $resp = $responses[(string) $idx] ?? null;
                $json = ($resp instanceof \Illuminate\Http\Client\Response && $resp->successful()) ? ($resp->json() ?? []) : null;
                if ($json && ($json['result'] ?? -1) === 0 && !empty($json['status'][0]['id'])) {
                    $out[strtoupper($plate)] = $json['status'][0];
                }
            }
        }
        return $out;
    }

    /**
     * Ambil riwayat track GPS terfilter (distance/parkTime memadatkan ribuan titik menjadi ratusan titik penting).
     * shortcut: pageRecords=2000 dengan max 5 halaman (10.000 titik terfilter); tambah limit jika rentang > 7 hari.
     */
    public function queryTrack(string $devIdno, string $beginTime, string $endTime, int $distance = 50, int $parkTime = 30, int $maxPages = 5): array
    {
        $all = [];
        for ($page = 1; $page <= $maxPages; $page++) {
            $res = $this->call('/808gps/StandardApiAction_queryTrackDetail.action', [
                'devIdno'     => $devIdno,
                'begintime'   => $beginTime,
                'endtime'     => $endTime,
                'currentPage' => $page,
                'pageRecords' => 2000,
                'toMap'       => 2,
                'distance'    => $distance,
                'parkTime'    => $parkTime,
            ], 2);
            if (($res['result'] ?? -1) !== 0 || empty($res['tracks']) || !is_array($res['tracks'])) {
                break;
            }
            array_push($all, ...$res['tracks']);
            $pag = $res['pagination'] ?? [];
            $totalPages = (int) ($pag['totalPages'] ?? 1);
            if ($page >= $totalPages || count($res['tracks']) < 2000) {
                break;
            }
        }
        return $all;
    }

    public static function normalizeSiteCode(string $companyName, string $plate = ''): string
    {
        $c = strtoupper(trim($companyName));
        if ($c !== '' && $c !== 'HARMONI PANCA UTAMA' && $c !== 'HPU' && preg_match('/^[A-Z0-9]{2,6}$/', $c)) {
            return $c;
        }
        if (preg_match('/^([A-Z]{2,4})[-_]/', strtoupper(trim($plate)), $m)) {
            if (!in_array($m[1], ['DT', 'EX', 'HD', 'FT', 'WT', 'LV', 'LT', 'AT'], true)) {
                return $m[1];
            }
        }
        return 'HPU';
    }

    public static function loadBaseFleet(): array
    {
        $path = storage_path('app/cmsv6_base_fleet.json');
        if (!file_exists($path)) return [];
        $data = json_decode((string) file_get_contents($path), true);
        return is_array($data) ? $data : [];
    }

    public static function saveBaseFleet(array $fleet): void
    {
        $path = storage_path('app/cmsv6_base_fleet.json');
        file_put_contents($path, json_encode(array_values($fleet), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
    }

    public static function buildFleetEntry(string $name, string $devIdno, string $companyName, ?string $cmsv6Id = null): array
    {
        $site = self::normalizeSiteCode($companyName, $name);
        $type = MasterFleetService::inferUnitType($name);
        $model = match ($type) {
            'EXCA' => 'Mining Excavator',
            'HD'   => 'Heavy Dump Truck',
            'FT'   => 'Fuel Truck',
            'WT'   => 'Water Truck',
            'LT'   => 'Support Unit',
            default => 'Dump Truck Hauling',
        };
        return [
            'id'         => $name,
            'plateNo'    => $name,
            'deviceNo'   => $devIdno,
            'cmsv6_id'   => $cmsv6Id,
            'cmsv6_site' => $site,
            'type'       => $type,
            'model'      => $model,
            'site'       => $site,
            'channels'   => [
                ['channel' => 0, 'name' => $type === 'EXCA' ? 'CAM 1 — Area Kerja (Loading)' : 'CAM 1 — Depan (Jalan)'],
                ['channel' => 1, 'name' => $type === 'EXCA' ? 'CAM 2 — Kabin Operator' : 'CAM 2 — Kabin Pengemudi'],
            ],
        ];
    }
}
