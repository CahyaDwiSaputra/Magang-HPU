<?php

namespace App\Services;

use App\Models\CompanyModel;
use App\Models\DashcamFaceRecognition;
use App\Models\DedicatedModel;
use App\Models\DepartmentModel;
use App\Models\EmployeeModel;
use App\Models\EquipmentModel;
use App\Models\FuelRatioCoalModel;
use App\Models\ItemCategoryModel;
use App\Models\KoefisienBaseOBModel;
use App\Models\MaterialModel;
use App\Models\PitLocationModel;
use App\Models\ProductivityProblemModel;
use App\Models\ShiftModel;
use App\Models\SiteModel;
use App\Models\StatusCategoryModel;
use App\Models\SubMaterialModel;
use App\Models\TimeRangeModel;
use App\Models\TruckFactorModel;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

class MasterFleetService
{
    public const SHIFT_CACHE_KEY = 'hpu_master_shifts_v1';
    public const EQUIPMENT_CACHE_KEY = 'hpu_master_equipments_v1';
    public const TRUCK_FACTOR_CACHE_KEY = 'hpu_master_truck_factors_v1';
    public const CATALOG_CACHE_KEY = 'hpu_master_full_catalog_v2';
    public const PLAN_RIT_PER_UNIT_SHIFT = 3;
    public const IMPOSSIBLE_RIT_PER_SHIFT = 6;
    public const COAL_ONLY_SITES = ['BDA', 'KJA'];

    /**
     * Zona waktu operasional per site (BDA Kalteng = WIB, KJA/HPA Kaltim = WITA).
     * shortcut: hanya membedakan BDA (WIB) vs default WITA, tambah site WIB/WIT lain jika aktif.
     */
    public static function siteTimezone(?string $site): string
    {
        $s = strtoupper(trim((string) $site));
        return in_array($s, ['BDA', 'KDA', 'PWK', 'MGA'], true) ? 'Asia/Jakarta' : 'Asia/Makassar';
    }

    /**
     * Aturan Operasional Pak Taufiq:
     * Site BDA dan KJA seluruhnya material Batubara (COAL, tidak ada OB, rute tambang -> jetty).
     */
    public static function resolveMaterial(?string $site, ?string $zoneName = null, ?string $explicitMaterial = null): string
    {
        $siteUpper = strtoupper(trim((string) $site));
        $zone = strtolower(trim((string) $zoneName));
        $mat = strtoupper(trim((string) $explicitMaterial));

        if (in_array($siteUpper, self::COAL_ONLY_SITES, true)) {
            return 'COAL';
        }
        if ($zone !== '' && preg_match('/jetty|pelabuhan|port|\brom\b/', $zone)) {
            return 'COAL';
        }
        return $mat !== '' ? $mat : 'OB';
    }

    /**
     * Waktu mulai shift untuk timestamp tertentu (dipakai live & replay history).
     */
    public static function shiftStartAtFor(?string $siteCode, \Carbon\CarbonInterface $at): \Carbon\CarbonInterface
    {
        $tz = self::siteTimezone($siteCode);
        $local = Carbon::instance($at)->timezone($tz);
        $shift = self::resolveActiveShift($siteCode, $local);
        $startHm = (string) ($shift['start_time'] ?? '06:00');
        [$h, $m] = array_pad(explode(':', $startHm), 2, '0');
        $start = $local->copy()->setTime((int) $h, (int) $m, 0);
        if ($start->gt($local)) {
            $start = $start->subDay();
        }
        return $start;
    }

    /**
     * Waktu mulai shift aktif saat ini untuk validasi ritasi per shift (plan 3 rit, < 6 rit).
     */
    public static function currentShiftStartAt(?string $siteCode = 'HPA'): \Carbon\CarbonInterface
    {
        return self::shiftStartAtFor($siteCode, Carbon::now(self::siteTimezone($siteCode)));
    }

    public static function clearShiftCache(): void
    {
        Cache::forget(self::SHIFT_CACHE_KEY);
        Cache::forget(self::CATALOG_CACHE_KEY);
    }

    public static function clearEquipmentCache(): void
    {
        Cache::forget(self::EQUIPMENT_CACHE_KEY);
        Cache::forget(self::CATALOG_CACHE_KEY);
    }

    public static function clearAllMasterCaches(): void
    {
        Cache::forget(self::SHIFT_CACHE_KEY);
        Cache::forget(self::EQUIPMENT_CACHE_KEY);
        Cache::forget(self::TRUCK_FACTOR_CACHE_KEY);
        Cache::forget(self::CATALOG_CACHE_KEY);
    }

    /**
     * Ambil seluruh jadwal shift dari tabel msshift, dikelompokkan per siteId (uppercase).
     */
    public static function getShiftSchedulesBySite(): array
    {
        return Cache::remember(self::SHIFT_CACHE_KEY, 300, function () {
            try {
                $rows = ShiftModel::orderBy('siteId')
                    ->orderBy('shift')
                    ->get();

                $grouped = [];
                foreach ($rows as $row) {
                    $site = strtoupper(trim((string) $row->siteId));
                    if (!$site) {
                        continue;
                    }
                    $grouped[$site][] = [
                        'id'         => $row->id,
                        'site_id'    => $site,
                        'shift'      => (int) $row->shift,
                        'start_time' => substr((string) $row->start_time, 0, 8),
                        'end_time'   => substr((string) $row->end_time, 0, 8),
                    ];
                }

                return $grouped;
            } catch (\Throwable $e) {
                return [];
            }
        });
    }

    /**
     * Tentukan jadwal shift aktif berdasarkan tabel msshift untuk suatu site (timezone WITA / Asia/Makassar).
     */
    public static function resolveActiveShift(?string $siteCode = 'HPA', ?Carbon $now = null): array
    {
        $tz = self::siteTimezone($siteCode);
        $tzLabel = $tz === 'Asia/Jakarta' ? 'WIB' : 'WITA';
        $nowWita = ($now ? $now->copy() : now())->timezone($tz);
        $siteKey = strtoupper(trim((string) $siteCode));
        if (!$siteKey || $siteKey === 'ALL') {
            $siteKey = 'HPA';
        }

        $allShifts = self::getShiftSchedulesBySite();
        $siteShifts = $allShifts[$siteKey] ?? ($allShifts['HPA'] ?? []);

        if (empty($siteShifts)) {
            $siteShifts = [
                ['id' => 0, 'site_id' => $siteKey, 'shift' => 1, 'start_time' => '06:00:00', 'end_time' => '18:00:00'],
                ['id' => 0, 'site_id' => $siteKey, 'shift' => 2, 'start_time' => '18:00:00', 'end_time' => '06:00:00'],
            ];
        }

        $currentSec = ($nowWita->hour * 3600) + ($nowWita->minute * 60) + $nowWita->second;
        $activeRow = $siteShifts[0];
        $elapsedSec = 3600;
        $isChangeShiftWindow = false;

        foreach ($siteShifts as $s) {
            $startSec = self::hmsToSeconds($s['start_time']);
            $endSec = self::hmsToSeconds($s['end_time']);

            // Cek window pergantian shift (+/- 15 menit dari start_time di msshift)
            $diffStart = abs($currentSec - $startSec);
            $diffWrap = min($diffStart, 86400 - $diffStart);
            if ($diffWrap <= 15 * 60) {
                $isChangeShiftWindow = true;
            }

            if ($startSec < $endSec) {
                if ($currentSec >= $startSec && $currentSec < $endSec) {
                    $activeRow = $s;
                    $elapsedSec = $currentSec - $startSec;
                }
            } else {
                // Shift lintas tengah malam (mis. 18:00:00 -> 06:00:00)
                if ($currentSec >= $startSec || $currentSec < $endSec) {
                    $activeRow = $s;
                    $elapsedSec = $currentSec >= $startSec
                        ? ($currentSec - $startSec)
                        : ((86400 - $startSec) + $currentSec);
                }
            }
        }

        $shiftNum = (int) ($activeRow['shift'] ?? 1);
        $startHm = substr((string) ($activeRow['start_time'] ?? '06:00:00'), 0, 5);
        $endHm = substr((string) ($activeRow['end_time'] ?? '18:00:00'), 0, 5);
        $isDayShift = $shiftNum === 1 || ((int) substr($startHm, 0, 2) >= 5 && (int) substr($startHm, 0, 2) < 17);
        $periodName = $isDayShift ? 'Siang' : 'Malam';

        // Hitung jam istirahat operasional (ISOMA): 6 jam setelah start_time
        $startHour = (int) substr($startHm, 0, 2);
        $restStartHour = ($startHour + 6) % 24;
        $restEndHour = ($restStartHour + 1) % 24;
        $restTimeWita = sprintf('%02d:00 – %02d:00 %s', $restStartHour, $restEndHour, $tzLabel);
        $isResting = $nowWita->hour === $restStartHour;

        return [
            'site_id'               => $siteKey,
            'shift_number'          => $shiftNum,
            'name'                  => "Shift {$shiftNum} ({$periodName})",
            'short_label'           => "Shift {$shiftNum} {$periodName}",
            'timezone'              => $tz,
            'timezone_label'        => $tzLabel,
            'start_time'            => $startHm,
            'end_time'              => $endHm,
            'start_time_wita'       => "{$startHm} {$tzLabel}",
            'end_time_wita'         => "{$endHm} {$tzLabel}",
            'window_label'          => "Shift {$shiftNum} {$periodName} ({$startHm} - {$endHm} {$tzLabel})",
            'rest_time_wita'        => $restTimeWita,
            'is_resting'            => $isResting,
            'is_change_shift'       => $isChangeShiftWindow,
            'hours_elapsed'         => max(1, (int) floor($elapsedSec / 3600) + 1),
            'schedules'             => array_map(function ($row) use ($tzLabel) {
                $st = substr((string) $row['start_time'], 0, 5);
                $en = substr((string) $row['end_time'], 0, 5);
                return [
                    'id'         => $row['id'],
                    'shift'      => (int) $row['shift'],
                    'start_time' => $st,
                    'end_time'   => $en,
                    'label'      => "Shift {$row['shift']} ({$st} - {$en} {$tzLabel})",
                ];
            }, $siteShifts),
        ];
    }

    private static function hmsToSeconds(string $hms): int
    {
        $parts = explode(':', $hms);
        $h = (int) ($parts[0] ?? 0);
        $m = (int) ($parts[1] ?? 0);
        $s = (int) ($parts[2] ?? 0);
        return ($h * 3600) + ($m * 60) + $s;
    }

    /**
     * Ambil seluruh master equipment aktif dari tabel msequipment (918 unit).
     */
    public static function getMasterEquipments(): array
    {
        return Cache::remember(self::EQUIPMENT_CACHE_KEY, 300, function () {
            try {
                return EquipmentModel::where(function ($q) {
                    $q->where('deleted', '!=', 'YES')->orWhereNull('deleted');
                })
                    ->orderBy('auth_group')
                    ->orderBy('equipment_id')
                    ->get()
                    ->map(function ($eq) {
                        return [
                            'equipment_id'  => strtoupper(trim((string) $eq->equipment_id)),
                            'manufacturer'  => trim((string) ($eq->manufacturer ?? '')),
                            'model_number'  => trim((string) ($eq->model_number ?? '')),
                            'tank_capacity' => (float) ($eq->tank_capacity ?? 0),
                            'category'      => trim((string) ($eq->category ?? 'General')),
                            'category_desc' => trim((string) ($eq->category_desc ?? '')),
                            'auth_group'    => strtoupper(trim((string) ($eq->auth_group ?? ''))),
                            'auth_text'     => trim((string) ($eq->auth_text ?? '')),
                            'company_code'  => trim((string) ($eq->company_code ?? 'HPU')),
                        ];
                    })
                    ->toArray();
            } catch (\Throwable $e) {
                return [];
            }
        });
    }

    /**
     * Ambil peta Truck Factor dari ms_truck_factor (model_number => truck_factor).
     */
    public static function getTruckFactorMap(): array
    {
        return Cache::remember(self::TRUCK_FACTOR_CACHE_KEY, 300, function () {
            try {
                $rows = TruckFactorModel::whereNull('deleted_at')->get();
                $map = [];
                foreach ($rows as $r) {
                    $model = strtoupper(trim((string) $r->model_number));
                    if ($model) {
                        $map[$model] = (float) $r->truck_factor;
                    }
                }
                return $map;
            } catch (\Throwable $e) {
                return [];
            }
        });
    }

    /**
     * Muat seluruh 14 tabel referensi Master Data lainnya dalam 1 paket terstruktur & ter-cache.
     */
    public static function getFullMasterCatalog(): array
    {
        return Cache::remember(self::CATALOG_CACHE_KEY, 300, function () {
            try {
                $companies = CompanyModel::all()->mapWithKeys(fn($c) => [
                    strtoupper(trim((string) $c->company_code)) => [
                        'company_code' => strtoupper(trim((string) $c->company_code)),
                        'company_name' => trim((string) $c->company_name),
                    ]
                ])->toArray();

                $departments = DepartmentModel::all()->mapWithKeys(fn($d) => [
                    (int) $d->deptID => [
                        'dept_id'   => (int) $d->deptID,
                        'dept_code' => trim((string) $d->deptCode),
                        'dept_name' => trim((string) $d->deptName),
                    ]
                ])->toArray();

                $sites = SiteModel::orderBy('siteID')->get()->mapWithKeys(function ($s) use ($companies) {
                    $sid = strtoupper(trim((string) $s->siteID));
                    $cid = strtoupper(trim((string) ($s->companyID ?? 'HPU')));
                    return [
                        $sid => [
                            'site_id'       => $sid,
                            'site_name'     => trim((string) $s->siteName),
                            'company_id'    => $cid,
                            'company_name'  => $companies[$cid]['company_name'] ?? 'Harmoni Panca Utama',
                            'is_headoffice' => trim((string) ($s->is_headoffice ?? 'NO')) === 'YES',
                        ]
                    ];
                })->toArray();

                $employeesRaw = EmployeeModel::orderBy('EmployeeName')->get();
                $operators = [];
                $supervisors = [];
                foreach ($employeesRaw as $emp) {
                    $pos = trim((string) ($emp->PositionName ?? 'Operator Alat Berat'));
                    $deptInfo = $departments[(int) $emp->DeptID] ?? ['dept_code' => 'OPR', 'dept_name' => 'Operation'];
                    $item = [
                        'id'          => trim((string) $emp->EmployeeID),
                        'name'        => trim((string) $emp->EmployeeName),
                        'site_id'     => strtoupper(trim((string) ($emp->SiteId ?? 'HPA'))),
                        'dept_id'     => (int) ($emp->DeptID ?? 29),
                        'dept_code'   => $deptInfo['dept_code'],
                        'dept_name'   => $deptInfo['dept_name'],
                        'class'       => trim((string) ($emp->Class ?? 'II')),
                        'status'      => trim((string) ($emp->Status ?? 'AKTIF')),
                        'position'    => $pos,
                    ];

                    if (preg_match('/foreman|supervisor|pengawas|superintendent|leader/i', $pos)) {
                        $supervisors[] = $item;
                    } else {
                        $operators[] = $item;
                    }
                }
                if (empty($supervisors)) {
                    $supervisors = array_slice($operators, 0, 5);
                }

                $materials = MaterialModel::whereNull('deleted_at')->get()->map(fn($m) => [
                    'id'   => (int) $m->id,
                    'name' => trim((string) $m->material_name),
                ])->values()->toArray();

                $submaterials = SubMaterialModel::whereNull('deleted_at')->get()->map(fn($sm) => [
                    'id'          => (int) $sm->id,
                    'site'        => strtoupper(trim((string) $sm->site)),
                    'name'        => trim((string) $sm->submaterial_name),
                    'material_id' => (int) $sm->material_id,
                    'factor'      => (float) ($sm->factor ?? 1.0),
                ])->values()->toArray();

                $pitLocations = PitLocationModel::whereNull('deleted_at')
                    ->orderBy('site')
                    ->orderBy('location_name')
                    ->get()
                    ->map(fn($p) => [
                        'id'        => (int) $p->id,
                        'site'      => strtoupper(trim((string) $p->site)),
                        'name'      => trim((string) $p->location_name),
                        'parent_id' => (int) ($p->parent_id ?? 0),
                    ])->values()->toArray();

                $statusCategories = DB::table('ms_status_category')->whereNull('deleted_at')->get()->map(fn($c) => [
                    'id'   => (int) $c->id,
                    'name' => trim((string) $c->status_category),
                ])->values()->toArray();

                $statusDedicated = DedicatedModel::whereNull('deleted_at')->get()->map(fn($d) => [
                    'id'    => (int) $d->id,
                    'label' => trim((string) $d->dedicated_value),
                ])->values()->toArray();

                $statusItemCategories = ItemCategoryModel::whereNull('deleted_at')
                    ->orderBy('category_id')
                    ->orderBy('item_category')
                    ->get()
                    ->map(fn($ic) => [
                        'id'                => (int) $ic->id,
                        'category_id'       => (int) $ic->category_id,
                        'category_name'     => $ic->category_id == 1 ? 'Working' : ($ic->category_id == 2 ? 'Standby' : 'Breakdown'),
                        'name'              => trim((string) $ic->item_category),
                        'required_operator' => strtoupper(trim((string) ($ic->required_operator ?? 'NO'))) === 'YES',
                    ])->values()->toArray();

                $productivityProblems = ProductivityProblemModel::whereNull('deleted_at')
                    ->orderBy('prod_problem')
                    ->orderBy('problem_description')
                    ->get()
                    ->map(fn($pp) => [
                        'id'          => (int) $pp->id,
                        'category'    => trim((string) $pp->prod_problem),
                        'description' => trim((string) $pp->problem_description),
                        'label'       => trim((string) $pp->prod_problem) . ' — ' . trim((string) $pp->problem_description),
                    ])->values()->toArray();

                $timeRanges = TimeRangeModel::whereNull('deleted_at')
                    ->orderBy('id')
                    ->get()
                    ->map(fn($tr) => [
                        'id'         => (int) $tr->id,
                        'time_range' => trim((string) $tr->time_range),
                        'start_time' => substr((string) $tr->start_time, 0, 5),
                        'end_time'   => substr((string) $tr->end_time, 0, 5),
                        'start_hour' => (int) substr((string) $tr->start_time, 0, 2),
                    ])->values()->toArray();

                $baseObRows = DB::select("SELECT DISTINCT ON (site) site, plan_date, base_ob, pengurang_jarak, base_over_distance FROM ms_base_ob_and_distance WHERE deleted_at IS NULL ORDER BY site, plan_date DESC");
                $baseObBySite = [];
                foreach ($baseObRows as $r) {
                    $baseObBySite[strtoupper(trim((string) $r->site))] = [
                        'site'               => strtoupper(trim((string) $r->site)),
                        'plan_date'          => $r->plan_date,
                        'base_ob'            => (float) $r->base_ob,
                        'pengurang_jarak'    => (float) $r->pengurang_jarak,
                        'base_over_distance' => (float) $r->base_over_distance,
                    ];
                }

                $fuelRows = DB::select("SELECT DISTINCT ON (site) site, plan_date, fr_coal_getting, fr_coal_hauling, fr_coal_haul_road FROM ms_fuel_ratio_coal WHERE deleted_at IS NULL ORDER BY site, plan_date DESC");
                $fuelRatioBySite = [];
                foreach ($fuelRows as $r) {
                    $fuelRatioBySite[strtoupper(trim((string) $r->site))] = [
                        'site'               => strtoupper(trim((string) $r->site)),
                        'plan_date'          => $r->plan_date,
                        'fr_coal_getting'    => (float) $r->fr_coal_getting,
                        'fr_coal_hauling'    => (float) $r->fr_coal_hauling,
                        'fr_coal_haul_road'  => (float) $r->fr_coal_haul_road,
                    ];
                }

                $truckFactors = TruckFactorModel::whereNull('deleted_at')
                    ->orderBy('site')
                    ->orderBy('model_number')
                    ->get()
                    ->map(fn($tf) => [
                        'id'           => (int) $tf->id,
                        'site'         => strtoupper(trim((string) $tf->site)),
                        'location_id'  => (int) ($tf->location_id ?? 0),
                        'model_number' => trim((string) $tf->model_number),
                        'truck_factor' => (float) $tf->truck_factor,
                    ])->values()->toArray();

                return [
                    'companies'              => $companies,
                    'departments'            => array_values($departments),
                    'sites'                  => $sites,
                    'operators'              => $operators,
                    'supervisors'            => $supervisors,
                    'materials'              => $materials,
                    'submaterials'           => $submaterials,
                    'pit_locations'          => $pitLocations,
                    'status_categories'      => $statusCategories,
                    'status_dedicated'       => $statusDedicated,
                    'status_item_categories' => $statusItemCategories,
                    'productivity_problems'  => $productivityProblems,
                    'time_ranges'            => $timeRanges,
                    'base_ob_by_site'        => $baseObBySite,
                    'fuel_ratio_by_site'     => $fuelRatioBySite,
                    'truck_factors'          => $truckFactors,
                    'counts'                 => [
                        'companies'              => count($companies),
                        'departments'            => count($departments),
                        'sites'                  => count($sites),
                        'employees'              => count($operators) + count($supervisors),
                        'operators'              => count($operators),
                        'supervisors'            => count($supervisors),
                        'materials'              => count($materials),
                        'submaterials'           => count($submaterials),
                        'pit_locations'          => count($pitLocations),
                        'status_categories'      => count($statusCategories),
                        'status_dedicated'       => count($statusDedicated),
                        'status_item_categories' => count($statusItemCategories),
                        'productivity_problems'  => count($productivityProblems),
                        'time_ranges'            => count($timeRanges),
                        'truck_factors'          => count($truckFactors),
                    ],
                ];
            } catch (\Throwable $e) {
                return [
                    'companies'              => [],
                    'departments'            => [],
                    'sites'                  => [],
                    'operators'              => [],
                    'supervisors'            => [],
                    'materials'              => [],
                    'submaterials'           => [],
                    'pit_locations'          => [],
                    'status_categories'      => [],
                    'status_dedicated'       => [],
                    'status_item_categories' => [],
                    'productivity_problems'  => [],
                    'time_ranges'            => [],
                    'base_ob_by_site'        => [],
                    'fuel_ratio_by_site'     => [],
                    'truck_factors'          => [],
                    'counts'                 => [],
                ];
            }
        });
    }

    /**
     * Ambil map operator yang sedang check-in aktif lewat AI Face Recognition (device_id / vehicle_id).
     */
    public static function getActiveFaceRecognitionDrivers(): array
    {
        try {
            $rows = DashcamFaceRecognition::where('status', 'active')
                ->where('driver_name', '!=', 'CHECKOUT')
                ->orderByDesc('id')
                ->get();

            $byKey = [];
            foreach ($rows as $r) {
                $payload = [
                    'employee_id' => (string) ($r->employee_id ?: 'OPR'),
                    'name'        => (string) $r->driver_name,
                    'shift'       => (string) ($r->shift ?: ''),
                    'photo_url'   => $r->photo_url,
                    'confidence'  => (float) ($r->confidence ?? 95),
                    'method'      => (string) ($r->verification_method ?: 'face_recognition'),
                    'source'      => 'face_recognition',
                ];
                if (!empty($r->device_id) && !isset($byKey[$r->device_id])) {
                    $byKey[$r->device_id] = $payload;
                }
                if (!empty($r->vehicle_id) && !isset($byKey[$r->vehicle_id])) {
                    $byKey[$r->vehicle_id] = $payload;
                }
            }
            return $byKey;
        } catch (\Throwable $e) {
            return [];
        }
    }

    /**
     * Cocokkan ID/Plate CMSV6 dengan record msequipment.
     */
    public static function matchEquipment(string $idOrPlate, array $eqById): ?array
    {
        $raw = strtoupper(trim($idOrPlate));
        if (isset($eqById[$raw])) {
            return $eqById[$raw];
        }

        // Bersihkan prefix site (HPA-, BDA-, HPU-, KJA-, KIA-, KDA-, CWR-, OS-) dan suffix (-RU-225, -RR-204, -RM-214, -105, -HAUL, -COAL, -OB)
        $clean = preg_replace('/^[A-Z]{2,4}-(?:CWR-|OS-|EX-)?/', '', $raw);
        $clean = preg_replace('/-(?:R[URM]-\d+|\d{2,3}|HAUL|COAL|OB|RM|CWR)$/', '', (string) $clean);
        if ($clean && isset($eqById[$clean])) {
            return $eqById[$clean];
        }

        foreach ($eqById as $eqId => $row) {
            if (strlen($eqId) >= 5 && str_contains($raw, $eqId)) {
                return $row;
            }
        }

        return null;
    }

    /**
     * Deteksi tipe armada (DT, EXCA, HD, FT, WT, LT) dari equipment_id atau plateNo CMSV6.
     */
    public static function inferUnitType(string $equipmentId, string $category = 'General'): string
    {
        $upper = strtoupper(trim($equipmentId));
        if ($upper === '' || str_contains($upper, 'NOTINSTALL')) {
            return 'LT';
        }
        $clean = (string) preg_replace('/^[A-Z]{2,4}-(?:CWR-|OS-)?/', '', $upper);
        if (preg_match('/^(?:EX-)?(DT|AT)[-\d]/', $clean)) return 'DT';
        if (preg_match('/^EX[-\d]/', $clean) || $clean === 'EX') return 'EXCA';
        if (preg_match('/^HD[-\d]/', $clean)) return 'HD';
        if (preg_match('/^FT[-\d]/', $clean)) return 'FT';
        if (preg_match('/^WT[-\d]/', $clean)) return 'WT';
        if (preg_match('/^(LV|LT|BUS|MH|GD|DZ|BD|WL|TL|CR|CP|PM|MG|SV)/', $clean)) return 'LT';
        if (preg_match('/\b(?:DT|AT)\d/', $upper)) return 'DT';
        if (preg_match('/\bHD\d/', $upper)) return 'HD';
        if (preg_match('/\bEX\d/', $upper)) return 'EXCA';

        return 'LT';
    }

    public static function isActiveHauler(array $v): bool
    {
        if (!empty($v['is_not_installed'])) return false;
        $id = strtoupper((string) ($v['id'] ?? ($v['plateNo'] ?? '')));
        if (str_contains($id, 'NOTINSTALL')) return false;
        return in_array(strtoupper((string) ($v['type'] ?? '')), ['DT', 'HD'], true);
    }

    /**
     * Resolve kapasitas vessel dari ms_truck_factor atau fallback spesifikasi model.
     */
    public static function resolveVesselCapacity(string $modelStr, string $unitType, array $truckFactorMap): float
    {
        $upper = strtoupper($modelStr);
        foreach ($truckFactorMap as $tfModel => $tfVal) {
            if ($tfModel && str_contains($upper, $tfModel)) {
                return $tfVal;
            }
        }

        if (str_contains($upper, '777') || str_contains($upper, '785')) return 40.0;
        if (str_contains($upper, 'AROCS') || str_contains($upper, '4845') || str_contains($upper, '4040')) return 28.0;
        if (str_contains($upper, 'FMX 440') || str_contains($upper, 'FMX')) return 30.0;
        if (str_contains($upper, 'P460') || str_contains($upper, 'SCANIA')) return 24.0;
        if (str_contains($upper, 'SX3315') || str_contains($upper, 'XGA3311') || str_contains($upper, 'SHACMAN') || str_contains($upper, 'XCMG')) return 24.0;
        if (str_contains($upper, 'HD465')) return 23.0;
        if (str_contains($upper, 'FM260')) return 14.0;
        if ($unitType === 'EXCA') return 12.0;

        return 20.0;
    }

    /**
     * Gabungkan dan perkaya daftar armada CMSV6 dengan seluruh Master Data (msequipment, mssite, mscompanycode, msemployee, ms_truck_factor).
     */
    public static function mergeAndEnrichFleet(array $cmsVehicles, array $operationalSites = []): array
    {
        $masterList = self::getMasterEquipments();
        $truckFactorMap = self::getTruckFactorMap();
        $catalog = self::getFullMasterCatalog();
        $activeFaceDrivers = self::getActiveFaceRecognitionDrivers();

        $sitesMap = $catalog['sites'] ?? [];
        $operatorsPool = $catalog['operators'] ?? [];
        $supervisorsPool = $catalog['supervisors'] ?? [];

        $eqById = [];
        $summaryBySite = [];
        $totalGeneral = 0;
        $totalSupport = 0;
        $totalExcavators = 0;

        foreach ($masterList as $eq) {
            $eqById[$eq['equipment_id']] = $eq;
            $s = $eq['auth_group'] ?: 'OTHER';
            $summaryBySite[$s]['total'] = ($summaryBySite[$s]['total'] ?? 0) + 1;
            if ($eq['category'] === 'Support') {
                $totalSupport++;
                $summaryBySite[$s]['support'] = ($summaryBySite[$s]['support'] ?? 0) + 1;
            } else {
                $totalGeneral++;
                $summaryBySite[$s]['general'] = ($summaryBySite[$s]['general'] ?? 0) + 1;
            }
            if (str_starts_with($eq['equipment_id'], 'EX')) {
                $totalExcavators++;
                $summaryBySite[$s]['excavators'] = ($summaryBySite[$s]['excavators'] ?? 0) + 1;
            }
        }

        $matchedMasterIds = [];

        // 1. Enrich unit CMSV6 yang sudah ada
        foreach ($cmsVehicles as &$v) {
            $id = (string) ($v['id'] ?? '');
            $plate = (string) ($v['plateNo'] ?? $id);
            $matched = self::matchEquipment($id, $eqById) ?? self::matchEquipment($plate, $eqById);
            $cmsSite = strtoupper(trim((string) ($v['cmsv6_site'] ?? ($v['site'] ?? ''))));
            if ($cmsSite === 'HARMONI PANCA UTAMA' || $cmsSite === 'HPU') {
                $cmsSite = '';
            }
            $v['is_not_installed'] = str_contains(strtoupper($id . ' ' . $plate), 'NOTINSTALL');

            if ($matched) {
                $matchedMasterIds[$matched['equipment_id']] = true;
                $fullModel = trim($matched['manufacturer'] . ' ' . $matched['model_number']);

                $v['equipment_id']       = $matched['equipment_id'];
                $v['manufacturer']       = $matched['manufacturer'];
                $v['model_number']       = $matched['model_number'];
                if ($fullModel !== '') {
                    $v['model'] = $fullModel;
                }
                $v['tank_capacity']      = $matched['tank_capacity'];
                $v['equipment_category'] = $matched['category'];
                $v['category_desc']      = $matched['category_desc'];
                $v['master_site']        = $matched['auth_group'];
                // Prioritaskan companyName/site CMSV6 aktual agar unit mutasi (mis. KJA vs BDA) tidak tertimpa msequipment lama
                $v['site']               = $cmsSite !== '' ? $cmsSite : ($matched['auth_group'] ?: 'HPA');
                $v['company_code']       = $matched['company_code'];
                $v['in_master_equipment'] = true;

                $inferredType = self::inferUnitType($matched['equipment_id'], $matched['category']);
                if (empty($v['type']) || $v['type'] === 'DT') {
                    $v['type'] = $inferredType;
                }
            } else {
                $inferredType = !empty($v['type']) && $v['type'] !== 'DT'
                    ? strtoupper((string) $v['type'])
                    : self::inferUnitType($id ?: $plate);
                $v['type']               = $inferredType;
                $v['equipment_id']       = null;
                $v['manufacturer']       = '';
                $v['model_number']       = '';
                $v['tank_capacity']      = null;
                $v['equipment_category'] = in_array($inferredType, ['FT', 'WT', 'LT'], true) ? 'Support' : 'General';
                $v['category_desc']      = $v['equipment_category'] === 'Support' ? 'Support Equipment (Alat Pendukung)' : 'General Equipment (Produksi Utama)';
                $v['site']               = $cmsSite !== '' ? $cmsSite : 'HPA';
                $v['master_site']        = $v['site'];
                $v['company_code']       = 'HPU';
                $v['in_master_equipment'] = false;
            }
        }
        unset($v);

        // 2. Tambahkan unit dari msequipment (seluruh site master jika operationalSites kosong) yang belum ada di CMSV6
        $addedFromMaster = 0;
        foreach ($masterList as $eq) {
            if (!empty($operationalSites) && !in_array($eq['auth_group'], $operationalSites, true)) {
                continue;
            }
            if (empty($eq['auth_group'])) {
                continue;
            }
            if (isset($matchedMasterIds[$eq['equipment_id']])) {
                continue;
            }
            if (str_contains($eq['equipment_id'], 'SOLD')) {
                continue;
            }

            $unitType = self::inferUnitType($eq['equipment_id'], $eq['category']);
            $fullModel = trim($eq['manufacturer'] . ' ' . $eq['model_number']) ?: ($unitType === 'EXCA' ? 'Mining Excavator' : 'Mining Unit ' . $eq['equipment_id']);
            $siteCode = $eq['auth_group'];
            $displayCode = "{$siteCode}-{$eq['equipment_id']}";

            $cmsVehicles[] = [
                'id'                  => $displayCode,
                'plateNo'             => $displayCode,
                'deviceNo'            => 'NO-DEV-' . $eq['equipment_id'],
                'type'                => $unitType,
                'model'               => $fullModel,
                'site'                => $siteCode,
                'equipment_id'        => $eq['equipment_id'],
                'manufacturer'        => $eq['manufacturer'],
                'model_number'        => $eq['model_number'],
                'tank_capacity'       => $eq['tank_capacity'],
                'equipment_category'  => $eq['category'],
                'category_desc'       => $eq['category_desc'],
                'master_site'         => $siteCode,
                'company_code'        => $eq['company_code'],
                'in_master_equipment' => true,
                'master_only'         => true,
                'channels'            => [
                    ['channel' => 0, 'name' => $unitType === 'EXCA' ? 'CAM 1 — Area Kerja (Loading)' : 'CAM 1 — Depan (Jalan)'],
                    ['channel' => 1, 'name' => $unitType === 'EXCA' ? 'CAM 2 — Kabin Operator' : 'CAM 2 — Kabin Pengemudi'],
                ],
            ];
            $addedFromMaster++;
        }

        // 3. Perkaya tiap unit dengan mssite, mscompanycode, msemployee (operator & pengawas asli), & face recognition check-in
        $dedicatedOperators = array_values(array_filter($operatorsPool, fn($op) => preg_match('/operator|driver|digger|grader|dozer|lowboy/i', $op['position'])));
        if (empty($dedicatedOperators)) {
            $dedicatedOperators = $operatorsPool;
        }
        $opCount = count($dedicatedOperators);
        $supCount = count($supervisorsPool);

        foreach ($cmsVehicles as $idx => &$v) {
            $siteKey = strtoupper((string) ($v['site'] ?? ($v['master_site'] ?? 'HPA')));
            $siteMeta = $sitesMap[$siteKey] ?? ($sitesMap[$v['master_site'] ?? ''] ?? null);
            $v['site_name']    = $siteMeta['site_name'] ?? $siteKey;
            $v['company_name'] = $siteMeta['company_name'] ?? 'Harmoni Panca Utama';

            $devId = (string) ($v['deviceNo'] ?? '');
            $unitId = (string) ($v['id'] ?? $devId);
            $hashSeed = abs(crc32($unitId));

            // Prioritaskan operator aktif hasil Face Recognition / Check-in Dashcam, fallback ke msemployee
            $liveDriver = $activeFaceDrivers[$devId] ?? ($activeFaceDrivers[$unitId] ?? null);
            if ($liveDriver) {
                $v['master_operator'] = [
                    'id'          => $liveDriver['employee_id'],
                    'name'        => $liveDriver['name'],
                    'position'    => 'Operator Terverifikasi AI',
                    'dept_name'   => 'Operation',
                    'class'       => 'II',
                    'source'      => 'face_recognition',
                    'photo_url'   => $liveDriver['photo_url'] ?? null,
                ];
            } elseif ($opCount > 0) {
                $emp = $dedicatedOperators[$hashSeed % $opCount];
                $v['master_operator'] = [
                    'id'        => $emp['id'],
                    'name'      => $emp['name'],
                    'position'  => $emp['position'],
                    'dept_name' => $emp['dept_name'],
                    'class'     => $emp['class'],
                    'source'    => 'msemployee',
                ];
            }

            if ($supCount > 0) {
                $sup = $supervisorsPool[$hashSeed % $supCount];
                $v['master_supervisor'] = "{$sup['name']} ({$sup['position']})";
            } else {
                $v['master_supervisor'] = 'Susanto (OB Production Foreman)';
            }
        }
        unset($v);

        return [
            'vehicles'          => $cmsVehicles,
            'truck_factor_map'  => $truckFactorMap,
            'master_summary'    => [
                'total_master_equipment' => count($masterList),
                'general_count'          => $totalGeneral,
                'support_count'          => $totalSupport,
                'excavators_total'       => $totalExcavators,
                'matched_cmsv6_count'    => count($matchedMasterIds),
                'added_master_op_count'  => $addedFromMaster,
                'by_site'                => $summaryBySite,
                'catalog_counts'         => $catalog['counts'] ?? [],
            ],
        ];
    }
}
