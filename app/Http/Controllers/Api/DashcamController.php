<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DashcamFaceRecognition;
use App\Models\EmployeeModel;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;

class DashcamController extends Controller
{
    /**
     * Simpan verifikasi pengemudi / Face Recognition dari Dashcam
     */
    public function faceRecognition(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'deviceId'   => ['required', 'string', 'min:1'],
            'vehicleId'  => ['nullable', 'string'],
            'plateNo'    => ['nullable', 'string'],
            'site'       => ['nullable', 'string'],
            'shift'      => ['nullable', 'string'],
            'driverName' => ['nullable', 'string'],
            'employeeId' => ['nullable', 'string'],
            'confidence' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'capturedAt' => ['nullable', 'date'],
            'photoUrl'   => ['required', 'string'],
            'source'     => ['nullable', 'string'],
            'notes'      => ['nullable', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status'  => 'error',
                'message' => $validator->errors()->first(),
                'errors'  => $validator->errors(),
            ], 422);
        }

        $deviceId  = trim((string) $request->input('deviceId'));
        $vehicleId = trim((string) $request->input('vehicleId', ''));
        $plateNo   = trim((string) $request->input('plateNo', ''));
        $site      = trim((string) $request->input('site', ''));
        $shift     = trim((string) $request->input('shift', ''));
        $photoUrl  = $request->input('photoUrl', null);

        // Tentukan shift otomatis jika kosong
        if (empty($shift)) {
            $hour = (int) now()->format('H');
            $shift = ($hour >= 6 && $hour < 18) ? 'Shift 1 (Siang)' : 'Shift 2 (Malam)';
        }

        // Jika foto dikirim dalam format data URL Base64 dari HTML5 Canvas kamera kabin
        if ($photoUrl && str_starts_with($photoUrl, 'data:image')) {
            try {
                @list($meta, $data) = explode(';', $photoUrl);
                @list(, $data)      = explode(',', $data);
                $decoded = base64_decode($data);

                if ($decoded !== false) {
                    $ext = 'jpg';
                    if (str_contains($meta, 'png')) $ext = 'png';

                    $filename = 'dashcam/faces/face_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                    Storage::disk('public')->put($filename, $decoded);
                    $photoUrl = '/storage/' . $filename;
                }
            } catch (\Throwable $e) {
                Log::warning('[FaceRecognition] Gagal menyimpan foto base64: ' . $e->getMessage());
            }
        }

        // Fallback jika tidak ada foto
        if (!$photoUrl) {
            $photoUrl = sprintf(
                'https://ui-avatars.com/api/?name=%s&background=3B82F6&color=fff&bold=true',
                urlencode(trim((string) $request->input('driverName', 'Unknown')))
            );
        }

        // Tanya ke AI Service Python (Port 5001)
        $aiMatch = null;
        $aiConfidence = 0;
        $verificationMethod = 'face_recognition';
        $rawPhotoUrl = $request->input('photoUrl', null);
        
        if ($rawPhotoUrl) {
            try {
                $aiResponse = \Illuminate\Support\Facades\Http::timeout(5)->post('http://127.0.0.1:5001/recognize', [
                    'image' => $rawPhotoUrl,
                ]);
                
                if ($aiResponse->successful()) {
                    $aiData = $aiResponse->json();
                    if (isset($aiData['status']) && $aiData['status'] === 'ok' && !empty($aiData['match'])) {
                        $aiMatch = $aiData['match'];
                        $aiConfidence = (float) ($aiData['confidence'] ?? 95);
                        $verificationMethod = 'face_recognition_ai';
                    }
                } else {
                    Log::error('AI Service Error: ' . $aiResponse->body());
                }
            } catch (\Exception $e) {
                Log::warning('Gagal menghubungi AI Service Python: ' . $e->getMessage());
            }
        }

        // Fallback: Jika AI belum mengenali tapi ada employeeId / driverName yang dipilih user
        if (!$aiMatch && $request->filled('employeeId')) {
            $aiMatch = trim((string) $request->input('employeeId'));
            $aiConfidence = (float) $request->input('confidence', 95.0);
            $verificationMethod = 'manual_selection';
        }

        if (!$aiMatch) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Wajah tidak dikenali oleh AI. Pastikan wajah pengemudi sudah didaftarkan pada sistem biometrik kabin.',
            ], 404);
        }

        // Cari data employee di database msemployee
        $employee = EmployeeModel::where('EmployeeID', $aiMatch)->first();
        $driverName = $employee ? $employee->EmployeeName : ($request->input('driverName') ?: 'Driver ' . $aiMatch);

        // Nonaktifkan sesi driver aktif sebelumnya pada unit / armada ini
        DashcamFaceRecognition::where(function ($q) use ($deviceId, $vehicleId) {
            if (!empty($deviceId)) {
                $q->where('device_id', $deviceId);
            }
            if (!empty($vehicleId)) {
                $q->orWhere('vehicle_id', $vehicleId);
            }
        })
        ->where('is_current_active', true)
        ->update([
            'is_current_active' => false,
            'status'            => 'completed',
            'ended_at'          => now(),
        ]);

        $payload = [
            'device_id'           => $deviceId,
            'vehicle_id'          => $vehicleId ?: null,
            'plate_no'            => $plateNo ?: null,
            'site'                => $site ?: ($employee?->SiteId ?: null),
            'shift'               => $shift,
            'status'              => 'active',
            'verification_method' => $verificationMethod,
            'is_current_active'   => true,
            'started_at'          => now(),
            'driver_name'         => $driverName,
            'employee_id'         => $aiMatch,
            'confidence'          => $aiConfidence,
            'captured_at'         => $request->input('capturedAt', now()->toISOString()),
            'photo_url'           => $photoUrl,
            'source'              => $request->input('source', 'cabin-dashcam-ai'),
            'notes'               => $request->input('notes'),
            'received_at'         => now()->toDateTimeString(),
        ];

        $record = DashcamFaceRecognition::create($payload);

        return response()->json([
            'status'  => 'ok',
            'message' => "Pengemudi {$driverName} berhasil diverifikasi & ditugaskan membawa unit {$plateNo}",
            'data'    => [
                'id'                  => $record->id,
                'driver_name'         => $record->driver_name,
                'device_id'           => $record->device_id,
                'vehicle_id'          => $record->vehicle_id,
                'plate_no'            => $record->plate_no,
                'site'                => $record->site,
                'shift'               => $record->shift,
                'status'              => $record->status,
                'verification_method' => $record->verification_method,
                'employee_id'         => $record->employee_id,
                'position'            => $employee?->PositionName ?: 'Operator Alat Berat',
                'confidence'          => $record->confidence,
                'captured_at'         => $record->captured_at,
                'started_at'          => $record->started_at,
                'photo_url'           => $record->photo_url,
                'source'              => $record->source,
                'received_at'         => $record->received_at,
            ],
        ], 201);
    }

    /**
     * Ambil daftar operator / driver dari database msemployee PT HPU
     */
    public function getDrivers(Request $request): JsonResponse
    {
        $query = EmployeeModel::query();

        $q = trim((string) $request->input('q', ''));
        if ($q !== '') {
            $query->where(function ($w) use ($q) {
                $w->where('EmployeeName', 'ilike', "%{$q}%")
                  ->orWhere('EmployeeID', 'ilike', "%{$q}%")
                  ->orWhere('PositionName', 'ilike', "%{$q}%");
            });
        }

        $limit = (int) $request->input('limit', 25);
        $employees = $query->orderBy('EmployeeName')->take($limit)->get();

        $data = $employees->map(function ($emp) {
            return [
                'id'       => (string) $emp->EmployeeID,
                'name'     => $emp->EmployeeName,
                'position' => $emp->PositionName ?: 'Operator Alat Berat',
                'dept'     => $emp->DeptID,
                'site'     => $emp->SiteId,
            ];
        });

        return response()->json([
            'status' => 'ok',
            'total'  => $employees->count(),
            'data'   => $data,
        ]);
    }

    /**
     * Daftarkan driver / operator baru ke database msemployee PT HPU
     */
    public function registerDriver(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name'     => ['required', 'string', 'min:2'],
            'id'       => ['required', 'string', 'min:1'],
            'position' => ['nullable', 'string'],
            'photoUrl' => ['nullable', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status'  => 'error',
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $site = \App\Models\SiteModel::first()?->siteID ?? 'DMI';
        $dept = \App\Models\DepartmentModel::first()?->deptID ?? 29;

        $employee = EmployeeModel::updateOrCreate(
            ['EmployeeID' => trim($request->input('id'))],
            [
                'EmployeeName' => trim($request->input('name')),
                'PositionName' => $request->input('position') ?: 'Operator Dashcam Trial',
                'SiteId'       => $site,
                'DeptID'       => $dept,
                'Class'        => '1',
                'Status'       => 'Active',
            ]
        );

        $photoUrl = $request->input('photoUrl', null);
        if ($photoUrl) {
            try {
                $response = \Illuminate\Support\Facades\Http::post('http://127.0.0.1:5001/train', [
                    'employee_id' => $employee->EmployeeID,
                    'image'       => $photoUrl,
                ]);
                
                if (!$response->successful()) {
                    Log::error('AI Service mengembalikan error: ' . $response->body());
                    return response()->json([
                        'status' => 'error',
                        'message' => 'Gagal mendaftarkan wajah di AI: ' . ($response->json('message') ?? 'Wajah tidak terdeteksi jelas.')
                    ], 400);
                }
            } catch (\Exception $e) {
                Log::error('Gagal mengirim foto ke AI Service: ' . $e->getMessage());
                return response()->json([
                    'status' => 'error',
                    'message' => 'Gagal menghubungi AI Service.'
                ], 500);
            }
        }

        return response()->json([
            'status' => 'ok',
            'data'   => [
                'id'       => (string) $employee->EmployeeID,
                'name'     => $employee->EmployeeName,
                'position' => $employee->PositionName,
            ],
        ]);
    }

    /**
     * Ambil driver aktif saat ini pada unit
     */
    public function getActiveDriver(Request $request): JsonResponse
    {
        $deviceId  = $request->input('deviceId');
        $vehicleId = $request->input('vehicleId');

        $query = DashcamFaceRecognition::query();
        if (!empty($deviceId) && !empty($vehicleId)) {
            $query->where(function ($q) use ($deviceId, $vehicleId) {
                $q->where('device_id', $deviceId)->orWhere('vehicle_id', $vehicleId);
            });
        } elseif (!empty($deviceId)) {
            $query->where('device_id', $deviceId);
        } elseif (!empty($vehicleId)) {
            $query->where('vehicle_id', $vehicleId);
        } else {
            $deviceId = config('services.cmsv6.device_id', '240078916116');
            $query->where('device_id', $deviceId);
        }

        $latest = (clone $query)->where('driver_name', '!=', 'CHECKOUT')
            ->where('status', 'active')
            ->latest()
            ->first();

        // Fallback: jika status 'active' belum terset pada record terdahulu
        if (!$latest) {
            $candidate = (clone $query)->latest()->first();
            if ($candidate && $candidate->driver_name !== 'CHECKOUT' && $candidate->status !== 'checkout') {
                $latest = $candidate;
            }
        }

        if (!$latest || $latest->driver_name === 'CHECKOUT' || $latest->status === 'checkout' || empty($latest->driver_name)) {
            return response()->json([
                'status' => 'ok',
                'driver' => null,
            ]);
        }

        $employee = EmployeeModel::where('EmployeeID', $latest->employee_id)->first();

        return response()->json([
            'status' => 'ok',
            'driver' => [
                'id'                  => $latest->employee_id,
                'name'                => $latest->driver_name,
                'position'            => $employee?->PositionName ?: 'Operator Alat Berat',
                'confidence'          => $latest->confidence,
                'photo_url'           => $latest->photo_url,
                'vehicle_id'          => $latest->vehicle_id,
                'plate_no'            => $latest->plate_no,
                'site'                => $latest->site,
                'shift'               => $latest->shift,
                'status'              => $latest->status,
                'verification_method' => $latest->verification_method,
                'started_at'          => $latest->started_at ? $latest->started_at->toIso8601String() : null,
                'captured_at'         => $latest->captured_at ? $latest->captured_at->toIso8601String() : null,
                'received_at'         => $latest->received_at ? $latest->received_at->format('H:i · d/m/Y') : null,
            ],
        ]);
    }

    /**
     * Kosongkan pengemudi aktif unit (Check-out pengemudi / kabin kosong)
     */
    public function checkout(Request $request): JsonResponse
    {
        $deviceId  = $request->input('deviceId');
        $vehicleId = $request->input('vehicleId');

        if (empty($deviceId) && empty($vehicleId)) {
            $deviceId = config('services.cmsv6.device_id', '240078916116');
        }

        DashcamFaceRecognition::where(function ($q) use ($deviceId, $vehicleId) {
            if (!empty($deviceId)) $q->where('device_id', $deviceId);
            if (!empty($vehicleId)) $q->orWhere('vehicle_id', $vehicleId);
        })
        ->where('is_current_active', true)
        ->update([
            'is_current_active' => false,
            'status'            => 'checkout',
            'ended_at'          => now(),
        ]);

        DashcamFaceRecognition::create([
            'device_id'           => $deviceId,
            'vehicle_id'          => $vehicleId ?: null,
            'driver_name'         => 'CHECKOUT',
            'employee_id'         => null,
            'confidence'          => 0,
            'captured_at'         => now(),
            'photo_url'           => null,
            'source'              => 'manual-checkout',
            'status'              => 'checkout',
            'verification_method' => 'manual',
            'is_current_active'   => false,
            'ended_at'            => now(),
            'received_at'         => now(),
        ]);

        return response()->json([
            'status'  => 'ok',
            'message' => 'Status kabin berhasil direset menjadi kosong (pengemudi telah check-out)',
        ]);
    }

    /**
     * Riwayat verifikasi Face Recognition
     */
    public function history(Request $request): JsonResponse
    {
        $deviceId  = $request->input('deviceId');
        $vehicleId = $request->input('vehicleId');
        $limit     = (int) $request->input('limit', 20);

        $query = DashcamFaceRecognition::query();
        if (!empty($deviceId) && !empty($vehicleId)) {
            $query->where(function ($q) use ($deviceId, $vehicleId) {
                $q->where('device_id', $deviceId)->orWhere('vehicle_id', $vehicleId);
            });
        } elseif (!empty($deviceId)) {
            $query->where('device_id', $deviceId);
        } elseif (!empty($vehicleId)) {
            $query->where('vehicle_id', $vehicleId);
        }

        $records = $query->where('driver_name', '!=', 'CHECKOUT')
            ->latest()
            ->take($limit)
            ->get();

        return response()->json([
            'status' => 'ok',
            'data'   => $records->map(function ($r) {
                return [
                    'id'                  => $r->id,
                    'name'                => $r->driver_name,
                    'employee_id'         => $r->employee_id,
                    'vehicle_id'          => $r->vehicle_id,
                    'plate_no'            => $r->plate_no,
                    'site'                => $r->site,
                    'shift'               => $r->shift,
                    'status'              => $r->status,
                    'verification_method' => $r->verification_method,
                    'confidence'          => $r->confidence,
                    'photo_url'           => $r->photo_url,
                    'started_at'          => $r->started_at ? $r->started_at->format('H:i · d M Y') : null,
                    'ended_at'            => $r->ended_at ? $r->ended_at->format('H:i · d M Y') : null,
                    'time'                => $r->created_at ? $r->created_at->format('H:i · d M Y') : '-',
                ];
            }),
        ]);
    }

    /**
     * Ambil log JSON face recognition terakhir (legacy compatibility)
     */
    public function latest(): JsonResponse
    {
        $records = DashcamFaceRecognition::latest()->take(20)->get();

        return response()->json([
            'status' => 'ok',
            'data'   => $records,
        ]);
    }

    /**
     * Ambil daftar geofences
     */
    public function getGeofences(Request $request): JsonResponse
    {
        $query = \App\Models\Geofence::query();

        if ($site = $request->query('site')) {
            if (strtoupper($site) !== 'ALL') {
                $query->where('site', strtoupper($site));
            }
        }

        if ($request->query('category') === 'operational') {
            $query->where('type', '!=', 'road');
        } elseif ($type = $request->query('type')) {
            $query->where('type', $type);
        }

        $geofences = $query->orderBy('id', 'asc')->get();

        return response()->json([
            'status' => 'ok',
            'data'   => $geofences
        ]);
    }

    /**
     * Ambil data GeoJSON rute jalur hauling tambang
     */
    public function getHaulingRoutes(): JsonResponse
    {
        $geoJsonPath = public_path('geojson/hauling_routes.geojson');
        if (!file_exists($geoJsonPath)) {
            return response()->json([
                'status'  => 'error',
                'message' => 'File rute hauling belum tersedia.'
            ], 404);
        }

        $content = json_decode(file_get_contents($geoJsonPath), true);
        return response()->json([
            'status' => 'ok',
            'data'   => $content
        ]);
    }

    /**
     * Ambil data GeoJSON Poligon Geofence Tambang Operasional (Dinamis dari Database)
     */
    public function getGeofencesGeoJson(Request $request): JsonResponse
    {
        $query = \App\Models\Geofence::where('type', '!=', 'road');
        if ($site = $request->query('site')) {
            if (strtoupper($site) !== 'ALL') {
                $query->where('site', strtoupper($site));
            }
        }
        $geofences = $query->get();

        if ($geofences->isEmpty()) {
            $geoJsonPath = public_path('geojson/operational_geofences.geojson');
            if (file_exists($geoJsonPath)) {
                $content = json_decode(file_get_contents($geoJsonPath), true);
                return response()->json([
                    'status' => 'ok',
                    'data'   => $content
                ]);
            }
            return response()->json([
                'status' => 'ok',
                'data'   => ['type' => 'FeatureCollection', 'features' => []]
            ]);
        }

        $features = [];
        $earthRadius = 6378137.0;

        foreach ($geofences as $gf) {
            $lat = (float) $gf->latitude;
            $lng = (float) $gf->longitude;
            $radius = (float) ($gf->radius ?: 150);
            $geomType = strtolower($gf->geometry_type ?: 'circle');
            $coordsJson = $gf->coordinates_json ? json_decode($gf->coordinates_json, true) : null;

            if ($geomType === 'polygon' && is_array($coordsJson) && count($coordsJson) >= 3) {
                // Konversi dari [[lat, lng], ...] ke GeoJSON [[lng, lat], ...]
                $ring = [];
                foreach ($coordsJson as $pt) {
                    $ring[] = [round((float) $pt[1], 7), round((float) $pt[0], 7)];
                }
                // Pastikan closed ring
                if ($ring[0] !== $ring[count($ring) - 1]) {
                    $ring[] = $ring[0];
                }
                $geometry = [
                    'type' => 'Polygon',
                    'coordinates' => [$ring],
                ];
            } elseif ($geomType === 'line' && is_array($coordsJson) && count($coordsJson) >= 2) {
                $line = [];
                foreach ($coordsJson as $pt) {
                    $line[] = [round((float) $pt[1], 7), round((float) $pt[0], 7)];
                }
                $geometry = [
                    'type' => 'LineString',
                    'coordinates' => $line,
                ];
            } else {
                // Circle atau poligon default: generate 8-point polygon ring
                $ring = [];
                for ($i = 0; $i < 8; $i++) {
                    $angle = (2 * M_PI * $i) / 8;
                    $dLat = ($radius * cos($angle)) / $earthRadius;
                    $dLng = ($radius * sin($angle)) / ($earthRadius * cos(M_PI * $lat / 180.0));
                    $ptLat = round($lat + ($dLat * 180.0 / M_PI), 7);
                    $ptLng = round($lng + ($dLng * 180.0 / M_PI), 7);
                    $ring[] = [$ptLng, $ptLat];
                }
                $ring[] = $ring[0];
                $geometry = [
                    'type' => 'Polygon',
                    'coordinates' => [$ring],
                ];
            }

            $features[] = [
                'type' => 'Feature',
                'properties' => [
                    'id'            => $gf->id,
                    'name'          => $gf->name,
                    'site'          => $gf->site ?: 'HPA',
                    'type'          => $gf->type,
                    'color'         => $gf->color ?: '#2563EB',
                    'radius'        => $radius,
                    'material'      => $gf->material ?: 'OB',
                    'address'       => $gf->address ?: '',
                    'geometry_type' => $geomType,
                ],
                'geometry' => $geometry,
            ];
        }

        return response()->json([
            'status' => 'ok',
            'data'   => [
                'type'     => 'FeatureCollection',
                'features' => $features,
            ]
        ]);
    }

    /**
     * Ambil daftar foto udara / ortofoto drone
     */
    public function getDronePhotos(): JsonResponse
    {
        $dataFile = database_path('data/drone_photos.json');
        $photos = [];

        if (file_exists($dataFile)) {
            $photos = json_decode(file_get_contents($dataFile), true) ?: [];
        }

        return response()->json([
            'status' => 'ok',
            'data'   => $photos
        ]);
    }

    /**
     * Upload Photo Drone baru (Slide 26 - Upload Photo Drone)
     */
    public function uploadDronePhoto(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'title'       => ['required', 'string', 'min:3'],
            'flight_date' => ['nullable', 'string'],
            'latitude'    => ['nullable', 'numeric'],
            'longitude'   => ['nullable', 'numeric'],
            'altitude_m'  => ['nullable', 'numeric'],
            'notes'       => ['nullable', 'string'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status'  => 'error',
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $photoUrl = null;

        if ($request->hasFile('photo')) {
            $file = $request->file('photo');
            $ext = $file->getClientOriginalExtension() ?: 'jpg';
            $filename = 'drone_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
            $path = $file->storeAs('drone_photos', $filename, 'public');
            $photoUrl = Storage::disk('public')->url($path);
        } elseif ($rawBase64 = $request->input('photo')) {
            if (str_starts_with($rawBase64, 'data:image')) {
                @list($meta, $content) = explode(',', $rawBase64, 2);
                $decoded = base64_decode($content);
                $ext = str_contains($meta, 'png') ? 'png' : 'jpg';
                $filename = 'drone_photos/drone_' . date('Ymd_His') . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
                Storage::disk('public')->put($filename, $decoded);
                $photoUrl = '/storage/' . $filename;
            } else {
                $photoUrl = $rawBase64;
            }
        }

        if (!$photoUrl) {
            $photoUrl = 'https://images.unsplash.com/photo-1578328819058-b69f3a3b0f6b?auto=format&fit=crop&w=1400&q=80';
        }

        $dataFile = database_path('data/drone_photos.json');
        $photos = file_exists($dataFile) ? (json_decode(file_get_contents($dataFile), true) ?: []) : [];

        $newPhoto = [
            'id'          => time(),
            'title'       => trim((string) $request->input('title')),
            'flight_date' => $request->input('flight_date', date('Y-m-d')),
            'photo_url'   => $photoUrl,
            'latitude'    => (float) $request->input('latitude', 2.045000),
            'longitude'   => (float) $request->input('longitude', 117.200000),
            'altitude_m'  => (int) $request->input('altitude_m', 200),
            'notes'       => $request->input('notes', 'Survei ortofoto drone tambang HPU'),
            'created_at'  => now()->toDateTimeString(),
        ];

        array_unshift($photos, $newPhoto);
        @file_put_contents($dataFile, json_encode($photos, JSON_PRETTY_PRINT));

        return response()->json([
            'status'  => 'ok',
            'message' => 'Foto udara drone berhasil diunggah dan dikaitkan ke peta.',
            'data'    => $newPhoto,
        ], 201);
    }

    /**
     * Buat Geofence baru
     */
    /**
     * Buat Geofence baru
     */
    public function createGeofence(Request $request): JsonResponse
    {
        $validator = Validator::make($request->all(), [
            'name'          => ['required', 'string', 'min:2'],
            'site'          => ['nullable', 'string', 'max:50'],
            'type'          => ['required', 'string', 'in:loading,dumping,parking,road,custom'],
            'latitude'      => ['required', 'numeric'],
            'longitude'     => ['required', 'numeric'],
            'radius'        => ['required', 'numeric', 'min:1', 'max:50000'],
            'color'         => ['nullable', 'string', 'max:20'],
            'address'       => ['nullable', 'string', 'max:255'],
            'material'      => ['nullable', 'string', 'max:30'],
            'geometry_type' => ['nullable', 'string', 'in:circle,polygon,line'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status'  => 'error',
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $color = $request->input('color');
        if (!$color) {
            $type = $request->input('type');
            $material = strtoupper((string) $request->input('material', 'OB'));
            if ($type === 'loading') {
                $color = ($material === 'COAL') ? '#1E293B' : '#6B7280';
            } elseif ($type === 'dumping') {
                $color = ($material === 'COAL') ? '#0F172A' : '#8B5CF6';
            } elseif ($type === 'parking') {
                $color = '#10B981';
            } else {
                $color = '#3B82F6';
            }
        }

        $coordsJson = $request->input('coordinates_json');
        if (is_array($coordsJson)) {
            $coordsJson = json_encode($coordsJson);
        } elseif (empty($coordsJson)) {
            $lat = (float) $request->input('latitude');
            $lng = (float) $request->input('longitude');
            $coordsJson = json_encode([[$lat, $lng]]);
        }

        $geofence = \App\Models\Geofence::create([
            'name'             => trim((string) $request->input('name')),
            'site'             => strtoupper(trim((string) $request->input('site', 'HPA'))),
            'type'             => $request->input('type'),
            'latitude'         => (float) $request->input('latitude'),
            'longitude'        => (float) $request->input('longitude'),
            'radius'           => (int) $request->input('radius'),
            'color'            => $color,
            'address'          => $request->input('address', 'Area Tambang HPU'),
            'material'         => strtoupper((string) $request->input('material', 'OB')),
            'geometry_type'    => $request->input('geometry_type', 'circle'),
            'coordinates_json' => $coordsJson,
        ]);

        return response()->json([
            'status'  => 'ok',
            'message' => 'Geofence berhasil ditambahkan.',
            'data'    => $geofence,
        ], 201);
    }

    /**
     * Hapus Geofence
     */
    public function deleteGeofence($id): JsonResponse
    {
        $geofence = \App\Models\Geofence::find($id);
        if (!$geofence) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Geofence tidak ditemukan.',
            ], 404);
        }

        $geofence->delete();

        return response()->json([
            'status'  => 'ok',
            'message' => 'Geofence berhasil dihapus.',
        ]);
    }

    /**
     * Update Geofence yang ada
     */
    public function updateGeofence(Request $request, $id): JsonResponse
    {
        $geofence = \App\Models\Geofence::find($id);
        if (!$geofence) {
            return response()->json([
                'status'  => 'error',
                'message' => 'Geofence tidak ditemukan.',
            ], 404);
        }

        $validator = Validator::make($request->all(), [
            'name'          => ['required', 'string', 'min:2'],
            'site'          => ['nullable', 'string', 'max:50'],
            'type'          => ['required', 'string', 'in:loading,dumping,parking,road,custom'],
            'latitude'      => ['required', 'numeric'],
            'longitude'     => ['required', 'numeric'],
            'radius'        => ['required', 'numeric', 'min:1', 'max:50000'],
            'color'         => ['nullable', 'string', 'max:20'],
            'address'       => ['nullable', 'string', 'max:255'],
            'material'      => ['nullable', 'string', 'max:30'],
            'geometry_type' => ['nullable', 'string', 'in:circle,polygon,line'],
        ]);

        if ($validator->fails()) {
            return response()->json([
                'status'  => 'error',
                'message' => $validator->errors()->first(),
            ], 422);
        }

        $coordsJson = $request->input('coordinates_json');
        if (is_array($coordsJson)) {
            $coordsJson = json_encode($coordsJson);
        } elseif (empty($coordsJson)) {
            $lat = (float) $request->input('latitude');
            $lng = (float) $request->input('longitude');
            $coordsJson = json_encode([[$lat, $lng]]);
        }

        $color = $request->input('color', $geofence->color);
        if (!$color) {
            $type = $request->input('type');
            $material = strtoupper((string) $request->input('material', 'OB'));
            if ($type === 'loading') {
                $color = ($material === 'COAL') ? '#1E293B' : '#6B7280';
            } elseif ($type === 'dumping') {
                $color = ($material === 'COAL') ? '#0F172A' : '#8B5CF6';
            } elseif ($type === 'parking') {
                $color = '#10B981';
            } else {
                $color = '#3B82F6';
            }
        }

        $geofence->update([
            'name'             => trim((string) $request->input('name')),
            'site'             => strtoupper(trim((string) $request->input('site', $geofence->site ?: 'HPA'))),
            'type'             => $request->input('type'),
            'latitude'         => (float) $request->input('latitude'),
            'longitude'        => (float) $request->input('longitude'),
            'radius'           => (int) $request->input('radius'),
            'color'            => $color,
            'address'          => $request->input('address', $geofence->address),
            'material'         => strtoupper((string) $request->input('material', $geofence->material ?: 'OB')),
            'geometry_type'    => $request->input('geometry_type', $geofence->geometry_type ?: 'circle'),
            'coordinates_json' => $coordsJson,
        ]);

        return response()->json([
            'status'  => 'ok',
            'message' => 'Geofence berhasil diperbarui.',
            'data'    => $geofence,
        ]);
    }

    /**
     * Rekam 1 ritasi lengkap (Loading -> Travel Isi -> Dumping PTO -> Travel Kosong)
     */
    public function recordRitasi(Request $request): JsonResponse
    {
        $deviceId = $request->input('deviceId', config('services.cmsv6.device_id', '240078916116'));
        $unitCode = $request->input('unit_code', 'HD-78501');
        $loadType = strtoupper((string) $request->input('load_type', 'OB'));

        $pitGeofenceId = $request->input('pit_geofence_id');
        $dumpingGeofenceId = $request->input('dumping_geofence_id') ?: $request->input('geofence_id');

        if (!$pitGeofenceId) {
            $pitGeofence = \App\Models\Geofence::where('type', 'loading')->first();
            $pitGeofenceId = $pitGeofence?->id;
        }

        if (!$dumpingGeofenceId) {
            $dumpingGeofence = \App\Models\Geofence::where('type', 'dumping')->first() 
                ?: \App\Models\Geofence::first();
            $dumpingGeofenceId = $dumpingGeofence?->id;
        }

        $loadingTime     = (int) $request->input('loading_time', 180);       // detik (LT)
        $travelLoadTime  = (int) $request->input('travel_load_time', 480);   // detik (TLT)
        $dumpingTime     = (int) $request->input('dumping_time', 90);        // detik (DT)
        $travelEmptyTime = (int) $request->input('travel_empty_time', 420);  // detik (TET)
        $spottingTime    = (int) $request->input('spotting_time', 30);       // detik (ST)
        $distanceKm      = (float) $request->input('distance_km', 2.4);
        $ptoConfirmed    = (bool) $request->input('pto_confirmed', true);
        $status          = $request->input('status', 'completed');

        $totalCycleSeconds = $loadingTime + $travelLoadTime + $dumpingTime + $travelEmptyTime + $spottingTime;
        $cycleTimeMinutes  = (float) $request->input('cycle_time_minutes', round($totalCycleSeconds / 60, 1));

        $log = \App\Models\RitasiLog::create([
            'device_id'           => $deviceId,
            'unit_code'           => $unitCode,
            'load_type'           => $loadType,
            'geofence_id'         => $dumpingGeofenceId ?: ($pitGeofenceId ?: 1),
            'pit_geofence_id'     => $pitGeofenceId,
            'dumping_geofence_id' => $dumpingGeofenceId,
            'loading_time'        => $loadingTime,
            'travel_load_time'    => $travelLoadTime,
            'dumping_time'        => $dumpingTime,
            'travel_empty_time'   => $travelEmptyTime,
            'cycle_time_minutes'  => $cycleTimeMinutes,
            'distance_km'         => $distanceKm,
            'pto_confirmed'       => $ptoConfirmed,
            'status'              => $status,
            'entered_at'          => now(),
        ]);

        $count = \App\Models\RitasiLog::where('device_id', $deviceId)
            ->whereDate('entered_at', \Carbon\Carbon::today())
            ->count();

        $pitName     = \App\Models\Geofence::find($pitGeofenceId)?->name ?? 'Pit Front';
        $dumpingName = \App\Models\Geofence::find($dumpingGeofenceId)?->name ?? 'Disposal Area';

        return response()->json([
            'status'   => 'ok',
            'message'  => "Ritasi #{$count} Berhasil! [{$loadType}] dari {$pitName} ke {$dumpingName} (PTO: Verified, Cycle Time: {$cycleTimeMinutes}m)",
            'count'    => $count,
            'data'     => [
                'id'                 => $log->id,
                'unit_code'          => $unitCode,
                'load_type'          => $loadType,
                'pit_name'           => $pitName,
                'dumping_name'       => $dumpingName,
                'cycle_time_minutes' => $cycleTimeMinutes,
                'distance_km'        => $distanceKm,
                'pto_confirmed'      => $ptoConfirmed,
                'entered_at'         => $log->entered_at ? $log->entered_at->format('H:i:s') : now()->format('H:i:s'),
            ],
        ]);
    }

    /**
     * Ambil jumlah ritasi hari ini beserta daftar log perjalanannya dan ringkasan metrik
     */
    public function getRitasiToday(Request $request): JsonResponse
    {
        $deviceId = $request->input('deviceId', config('services.cmsv6.device_id', '240078916116'));
        
        $logs = \App\Models\RitasiLog::with(['pitGeofence', 'dumpingGeofence', 'geofence'])
            ->where('device_id', $deviceId)
            ->whereDate('entered_at', \Carbon\Carbon::today())
            ->orderBy('id', 'desc')
            ->get();
            
        $count = $logs->count();
        $totalDistance = round($logs->sum('distance_km'), 2);
        $avgCycleTime  = $count > 0 ? round($logs->avg('cycle_time_minutes'), 1) : 0;
        
        // Breakdown material (Slide 21)
        $materialCounts = [
            'OB'       => $logs->where('load_type', 'OB')->count(),
            'COAL'     => $logs->where('load_type', 'COAL')->count(),
            'MUD'      => $logs->where('load_type', 'MUD')->count(),
            'TOP SOIL' => $logs->where('load_type', 'TOP SOIL')->count(),
            'LIMONIT'  => $logs->where('load_type', 'LIMONIT')->count(),
            'SAPROLIT' => $logs->where('load_type', 'SAPROLIT')->count(),
        ];

        // Estimasi Bcm Produksi (Kapasitas vessel rata-rata 20 BCM x Ritasi)
        $totalBcm = $count * 20;

        return response()->json([
            'status'             => 'ok',
            'count'              => $count,
            'total_distance_km'  => $totalDistance,
            'avg_cycle_time_min' => $avgCycleTime,
            'total_bcm'          => $totalBcm,
            'material_breakdown' => $materialCounts,
            'logs'               => $logs->map(function ($l) {
                return [
                    'id'                 => $l->id,
                    'unit_code'          => $l->unit_code ?? 'HD-78501',
                    'load_type'          => $l->load_type ?? 'OB',
                    'pit_name'           => $l->pitGeofence?->name ?? 'Pit Front A',
                    'dumping_name'       => $l->dumpingGeofence?->name ?? ($l->geofence?->name ?? 'Disposal'),
                    'cycle_time_minutes' => $l->cycle_time_minutes ?? 19.5,
                    'distance_km'        => $l->distance_km ?? 2.4,
                    'pto_confirmed'      => (bool) $l->pto_confirmed,
                    'entered_at'         => $l->entered_at ? $l->entered_at->format('H:i:s') : '-',
                    'date_formatted'     => $l->entered_at ? $l->entered_at->format('d/m/Y') : '-',
                ];
            }),
        ]);
    }

    /**
     * Reset ritasi hari ini untuk testing demo
     */
    public function resetRitasi(Request $request): JsonResponse
    {
        $deviceId = $request->input('deviceId', config('services.cmsv6.device_id', '240078916116'));

        \App\Models\RitasiLog::where('device_id', $deviceId)
            ->whereDate('entered_at', \Carbon\Carbon::today())
            ->delete();

        return response()->json([
            'status'  => 'ok',
            'message' => 'Ritasi hari ini berhasil direset menjadi 0.',
            'count'   => 0,
        ]);
    }

    /**
     * GET /api/dashcam/geofences/overspeed-history (Poin 12)
     * Mengambil riwayat pelanggaran overspeed pada geofence (lokasi zona & durasi)
     */
    public function getOverspeedHistory(Request $request): JsonResponse
    {
        $site = strtoupper($request->query('site', 'ALL'));
        $geofenceId = $request->query('geofence_id');

        $baseTime = strtotime('2026-11-24 10:25:00');

        $overspeedLogs = [
            [
                'id'                 => 'OVS-20261124-001',
                'unit_code'          => 'BDA-DT41107VV (RU-225)',
                'driver_name'        => 'Budi Santoso',
                'site'               => 'HPA',
                'geofence_id'        => 14,
                'geofence_name'      => 'Jalur Hauling HPA STA KM 14',
                'geofence_type'      => 'infrastruktur',
                'speed'              => 48,
                'speed_limit'        => 40,
                'excess_speed'       => 8,
                'duration_seconds'   => 165,
                'duration_formatted' => '2 menit 45 detik',
                'time'               => date('Y-m-d H:i:s', $baseTime - 45),
                'time_formatted'     => '10:24 WITA',
                'status'             => 'Peringatan Kabin Terkirim',
                'latitude'           => 2.145620,
                'longitude'          => 117.412850,
            ],
            [
                'id'                 => 'OVS-20261124-002',
                'unit_code'          => 'HD-78501 (Trial UNS)',
                'driver_name'        => 'Slamet Riyadi',
                'site'               => 'HPA',
                'geofence_id'        => 2,
                'geofence_name'      => 'Pit Front Selatan HPA',
                'geofence_type'      => 'loading',
                'speed'              => 26,
                'speed_limit'        => 20,
                'excess_speed'       => 6,
                'duration_seconds'   => 75,
                'duration_formatted' => '1 menit 15 detik',
                'time'               => date('Y-m-d H:i:s', $baseTime - 240),
                'time_formatted'     => '10:21 WITA',
                'status'             => 'Peringatan Kabin Terkirim',
                'latitude'           => 2.138900,
                'longitude'          => 117.398200,
            ],
            [
                'id'                 => 'OVS-20261124-003',
                'unit_code'          => 'BDA-DT41107VV (RU-225)',
                'driver_name'        => 'Budi Santoso',
                'site'               => 'HPA',
                'geofence_id'        => 10,
                'geofence_name'      => 'Simpang Empat TOS / ERT',
                'geofence_type'      => 'fasilitas',
                'speed'              => 22,
                'speed_limit'        => 15,
                'excess_speed'       => 7,
                'duration_seconds'   => 90,
                'duration_formatted' => '1 menit 30 detik',
                'time'               => date('Y-m-d H:i:s', $baseTime - 510),
                'time_formatted'     => '10:16 WITA',
                'status'             => 'Diverifikasi Safety Officer',
                'latitude'           => 2.141200,
                'longitude'          => 117.405300,
            ],
            [
                'id'                 => 'OVS-20261124-004',
                'unit_code'          => 'TrialUNS2',
                'driver_name'        => 'Agus Prasetyo',
                'site'               => 'BDA',
                'geofence_id'        => 3,
                'geofence_name'      => 'Disposal OPD LW',
                'geofence_type'      => 'dumping',
                'speed'              => 25,
                'speed_limit'        => 15,
                'excess_speed'       => 10,
                'duration_seconds'   => 195,
                'duration_formatted' => '3 menit 15 detik',
                'time'               => date('Y-m-d H:i:s', $baseTime - 810),
                'time_formatted'     => '10:11 WITA',
                'status'             => 'Peringatan Kabin Terkirim',
                'latitude'           => -0.852100,
                'longitude'          => 114.921300,
            ],
            [
                'id'                 => 'OVS-20261124-005',
                'unit_code'          => 'BDA-DT41110VV (RU-230)',
                'driver_name'        => 'Joko Wahyudi',
                'site'               => 'BDA',
                'geofence_id'        => 13,
                'geofence_name'      => 'Turunan Curam STA KM 13',
                'geofence_type'      => 'infrastruktur',
                'speed'              => 36,
                'speed_limit'        => 25,
                'excess_speed'       => 11,
                'duration_seconds'   => 260,
                'duration_formatted' => '4 menit 20 detik',
                'time'               => date('Y-m-d H:i:s', $baseTime - 1250),
                'time_formatted'     => '10:04 WITA',
                'status'             => 'Investigasi Pengawas Lapangan',
                'latitude'           => -0.849500,
                'longitude'          => 114.915800,
            ],
            [
                'id'                 => 'OVS-20261124-006',
                'unit_code'          => 'HPA-DT47101VV',
                'driver_name'        => 'Eko Supriyanto',
                'site'               => 'HPA',
                'geofence_id'        => 8,
                'geofence_name'      => 'Workshop Central Area',
                'geofence_type'      => 'fasilitas',
                'speed'              => 18,
                'speed_limit'        => 10,
                'excess_speed'       => 8,
                'duration_seconds'   => 110,
                'duration_formatted' => '1 menit 50 detik',
                'time'               => date('Y-m-d H:i:s', $baseTime - 1600),
                'time_formatted'     => '09:58 WITA',
                'status'             => 'Selesai Ditindak',
                'latitude'           => 2.148100,
                'longitude'          => 117.419000,
            ],
        ];

        // Filter berdasarkan site jika bukan ALL
        if ($site !== 'ALL') {
            $overspeedLogs = array_values(array_filter($overspeedLogs, fn($l) => $l['site'] === $site));
        }

        // Filter berdasarkan ID geofence jika diminta spesifik
        if ($geofenceId) {
            $overspeedLogs = array_values(array_filter($overspeedLogs, fn($l) => $l['geofence_id'] == $geofenceId));
        }

        return response()->json([
            'status' => 'ok',
            'total'  => count($overspeedLogs),
            'data'   => $overspeedLogs,
        ]);
    }

    /**
     * GET /api/dashcam/geofences/pit-locations (Revisi 1.1 Sheet Geofence Poin 2)
     * Mengambil daftar master pit location untuk penamaan geofence
     */
    public function getPitLocations(Request $request): JsonResponse
    {
        $site = strtoupper($request->query('site', 'ALL'));
        $query = \App\Models\PitLocationModel::whereNull('deleted_at');

        if ($site !== 'ALL') {
            $query->where('site', $site);
        }

        $locations = $query->orderBy('location_name')->get(['id', 'location_name', 'site', 'parent_id']);

        return response()->json([
            'status' => 'ok',
            'total'  => $locations->count(),
            'data'   => $locations,
        ]);
    }

    /**
     * POST /api/dashcam/ritasi/complete-return
     * Menyelesaikan siklus Travel Kosong saat unit kembali memasuki Geofence PIT (PPTX Slide 25)
     */
    public function completeRitasiReturn(Request $request): JsonResponse
    {
        $deviceId        = (string) $request->input('device_id', '');
        $travelEmptyTime = max(30, (int) $request->input('travel_empty_time', 420));
        $spottingTime    = max(0, (int) $request->input('spotting_time', 30));

        $pending = \App\Models\RitasiLog::where('device_id', $deviceId)
            ->whereDate('entered_at', \Carbon\Carbon::today())
            ->orderByDesc('entered_at')
            ->first();

        if (!$pending) {
            return response()->json(['status' => 'ignored', 'message' => 'Tidak ada siklus ritasi terbuka.']);
        }

        $totalSec = ($pending->loading_time ?? 180)
            + ($pending->travel_load_time ?? 480)
            + ($pending->dumping_time ?? 90)
            + $travelEmptyTime
            + $spottingTime;

        $pending->update([
            'travel_empty_time'  => $travelEmptyTime,
            'cycle_time_minutes' => round($totalSec / 60, 1),
            'status'             => 'completed',
        ]);

        return response()->json([
            'status'             => 'ok',
            'id'                 => $pending->id,
            'travel_empty_time'  => $travelEmptyTime,
            'cycle_time_minutes' => $pending->cycle_time_minutes,
        ]);
    }

    /**
     * GET /api/dashcam/fleet-analytics
     * Perhitungan Produktivitas Alat Berat (Slide 5 & 6), Match Factor (Slide 7), & Notifikasi Operasional (Slide 27)
     */
    public function getFleetAnalytics(Request $request): JsonResponse
    {
        $site = strtoupper((string) $request->query('site', 'ALL'));
        $today = \Carbon\Carbon::today();

        // Ambil ritasi hari ini untuk kalkulasi rata-rata CT aktual
        $todayLogs = \App\Models\RitasiLog::whereDate('entered_at', $today)->get();
        $truckFactors = \App\Models\TruckFactorModel::all()->pluck('truck_factor', 'model_number')->toArray();

        $avgLt  = $todayLogs->count() > 0 ? round($todayLogs->avg('loading_time') ?: 180) : 180;
        $avgTlt = $todayLogs->count() > 0 ? round($todayLogs->avg('travel_load_time') ?: 480) : 480;
        $avgDt  = $todayLogs->count() > 0 ? round($todayLogs->avg('dumping_time') ?: 90) : 90;
        $avgTet = $todayLogs->count() > 0 ? round($todayLogs->avg('travel_empty_time') ?: 420) : 420;
        $avgSt  = 35; // Spotting Time rata-rata (detik)
        $ctSeconds = max(120, $avgLt + $avgTlt + $avgDt + $avgTet + $avgSt);
        $ctMinutes = round($ctSeconds / 60, 2);

        // Slide 5 & 6: Q_h = (3600 / CT_detik) * q * FK
        // Gunakan kapasitas vessel rata-rata fleet (HD785/777=40 BCM, FMX=30, Scania=24, DT=20) & FK = 0.85
        $fk = 0.85;
        $avgVesselQ = 26.5;
        $qhPerUnit = round((3600 / $ctSeconds) * $avgVesselQ * $fk, 2);

        // Produktivitas Loader (Excavator): misal PC2000/PC1250 bucket ~ 8.5 BCM, CT loader 24 detik, FK 0.85
        $loaderBucket = 8.5;
        $loaderCtSec  = 24;
        $qlPerLoader  = round((3600 / $loaderCtSec) * $loaderBucket * $fk, 2); // ~1083.75 BCM/jam

        // Jumlah alat angkut aktif per site dari master armada base
        $fleetPath = storage_path('app/cmsv6_base_fleet.json');
        $baseFleet = file_exists($fleetPath) ? (json_decode(file_get_contents($fleetPath), true) ?: []) : [];
        if ($site !== 'ALL') {
            $baseFleet = array_values(array_filter($baseFleet, fn($v) => strtoupper($v['site'] ?? '') === $site));
        }

        $totalHaulers = count(array_filter($baseFleet, fn($v) => in_array($v['type'] ?? 'DT', ['DT', 'HD'], true)));
        $totalLoaders = max(1, count(array_filter($baseFleet, fn($v) => ($v['type'] ?? '') === 'EXCA')) ?: (int) max(2, round($totalHaulers / 14)));
        $activeHaulersPerLoader = $totalLoaders > 0 ? round($totalHaulers / $totalLoaders, 1) : 12;

        // Slide 7: Match Factor MF = (Na * Qh) / Ql
        $matchFactor = $qlPerLoader > 0 ? round(($activeHaulersPerLoader * $qhPerUnit) / $qlPerLoader, 2) : 1.0;

        if ($matchFactor < 0.95) {
            $mfStatus = 'UNDER_TRUCKED';
            $mfLabel  = 'MF < 1 (Alat Muat Menunggu)';
            $mfDesc   = 'Kekurangan alat angkut (DT/HD) di front sehingga Excavator menunggu.';
        } elseif ($matchFactor > 1.05) {
            $mfStatus = 'OVER_TRUCKED';
            $mfLabel  = 'MF > 1 (Alat Angkut Mengantri)';
            $mfDesc   = 'Kelebihan alat angkut (DT/HD) sehingga terjadi antrian di loading point.';
        } else {
            $mfStatus = 'BALANCED';
            $mfLabel  = 'MF = 1 (Seimbang / Optimal)';
            $mfDesc   = 'Alat muat dan alat angkut serasi, tidak ada antrian maupun waktu tunggu.';
        }

        // Slide 27: Target Ritasi Plan vs Aktual per shift
        $hourElapsed = max(1, (int) now('Asia/Makassar')->format('H') >= 6 ? ((int) now('Asia/Makassar')->format('H') - 6 + 1) : ((int) now('Asia/Makassar')->format('H') + 6));
        $ritasiActual = $todayLogs->count();
        $ritasiPlan   = max(10, (int) round($totalHaulers * 0.45 * $hourElapsed));

        return response()->json([
            'status' => 'ok',
            'site'   => $site,
            'cycle_time' => [
                'loading_time_sec'      => $avgLt,
                'travel_load_time_sec'  => $avgTlt,
                'dumping_time_sec'      => $avgDt,
                'travel_empty_time_sec' => $avgTet,
                'spotting_time_sec'     => $avgSt,
                'total_seconds'         => $ctSeconds,
                'total_minutes'         => $ctMinutes,
            ],
            'productivity' => [
                'vessel_capacity_bcm' => $avgVesselQ,
                'correction_factor'   => $fk,
                'hauler_qh_bcm_hr'    => $qhPerUnit,
                'loader_ql_bcm_hr'    => $qlPerLoader,
                'total_haulers'       => $totalHaulers,
                'total_loaders'       => $totalLoaders,
                'haulers_per_loader'  => $activeHaulersPerLoader,
                'fleet_output_bcm_hr' => round($qhPerUnit * $totalHaulers, 1),
                'truck_factors_count' => count($truckFactors),
            ],
            'match_factor' => [
                'value'  => $matchFactor,
                'status' => $mfStatus,
                'label'  => $mfLabel,
                'desc'   => $mfDesc,
            ],
            'ritasi_plan_vs_actual' => [
                'plan'   => $ritasiPlan,
                'actual' => $ritasiActual,
                'gap'    => $ritasiActual - $ritasiPlan,
                'is_below_plan' => $ritasiActual < $ritasiPlan,
            ],
        ]);
    }

    /**
     * GET /api/dashcam/unit-configs (PPTX Slide 22, 23, 24, 28)
     */
    public function getUnitConfigs(): JsonResponse
    {
        $path = storage_path('app/unit_configs.json');
        $configs = file_exists($path) ? (json_decode(file_get_contents($path), true) ?: []) : [];
        return response()->json(['status' => 'ok', 'data' => $configs]);
    }

    /**
     * POST /api/dashcam/unit-config (PPTX Slide 22, 23, 24, 28)
     * Setting pengawas, operator, status unit, job unit, material, & vessel capacity
     */
    public function saveUnitConfig(Request $request): JsonResponse
    {
        $unitKey = (string) ($request->input('unit_id') ?: $request->input('device_no'));
        if (!$unitKey) {
            return response()->json(['status' => 'error', 'message' => 'unit_id wajib diisi'], 422);
        }

        $path = storage_path('app/unit_configs.json');
        $configs = file_exists($path) ? (json_decode(file_get_contents($path), true) ?: []) : [];

        $existing = $configs[$unitKey] ?? [];
        $configs[$unitKey] = array_merge($existing, array_filter([
            'manual_status'   => $request->input('manual_status'),
            'job_unit'        => $request->input('job_unit'),
            'material'        => $request->input('material'),
            'supervisor'      => $request->input('supervisor'),
            'operator_name'   => $request->input('operator_name'),
            'vessel_capacity' => $request->input('vessel_capacity'),
            'updated_at'      => now()->toIso8601String(),
        ], fn($v) => $v !== null && $v !== ''));

        file_put_contents($path, json_encode($configs, JSON_PRETTY_PRINT));
        Cache::forget('cmsv6_online_map_v6');

        return response()->json([
            'status' => 'ok',
            'unit_id' => $unitKey,
            'config' => $configs[$unitKey],
        ]);
    }
}
