# 檔案上傳 API 規格

供 Laravel 後端實作 `POST /upload` 端點。前端透過 Nuxt proxy 將檔案轉發到此。

---

## 端點

```
POST {API_BASE_URL}/upload
```

**Headers**
```
Authorization: Bearer {token}
Content-Type: multipart/form-data
X-Request-Id: {uuid}
X-User-Id: {user_id}
```

**Body**：`multipart/form-data`
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `file` | File | ✓ | 上傳的檔案 |

---

## 限制

| 項目 | 規格 |
|------|------|
| 最大檔案大小 | 20 MB |
| 允許 MIME 類型 | 見下表 |

### 允許的 MIME 類型

| 類別 | MIME |
|------|------|
| 圖片 | `image/jpeg`, `image/png`, `image/gif`, `image/webp` |
| PDF | `application/pdf` |
| Word | `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document` |
| Excel | `application/vnd.ms-excel`, `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| PowerPoint | `application/vnd.ms-powerpoint`, `application/vnd.openxmlformats-officedocument.presentationml.presentation` |
| 文字 | `text/plain`, `text/csv` |

> Nuxt proxy 已先做一次驗證，但後端仍應自行驗證以確保安全。

---

## Response

### 成功 (200 OK)

```json
{
  "fileId": "f_01HXY2ZAB3CD",
  "filename": "場地平面圖.pdf",
  "size": 245678,
  "mimeType": "application/pdf",
  "url": "https://cdn.example.com/files/f_01HXY2ZAB3CD.pdf",
  "uploadedAt": "2026-04-07T10:30:00+08:00"
}
```

| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `fileId` | string | ✓ | 唯一檔案 ID（前端會儲存於表單） |
| `filename` | string | ✓ | 原始檔名 |
| `size` | int | ✓ | 檔案大小（bytes） |
| `mimeType` | string | ✓ | 檔案 MIME 類型 |
| `url` | string | ✓ | 可存取的 URL（CDN 或 signed URL） |
| `uploadedAt` | ISO8601 | ✓ | 上傳時間 |

> 也可使用 `id` 取代 `fileId`，前端兩種都接受。

### 錯誤 (400)
```json
{
  "message": "不支援的檔案類型",
  "errors": { "file": ["僅允許 PDF、JPG、PNG、Word、Excel、PowerPoint"] }
}
```

### 錯誤 (413)
```json
{
  "message": "檔案過大，上限 20MB"
}
```

### 錯誤 (401)
```json
{
  "message": "未授權"
}
```

---

## Laravel 實作範例

### 1. Route

`routes/api.php`
```php
use App\Http\Controllers\UploadController;

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/upload', [UploadController::class, 'store']);
});
```

### 2. Model + Migration

```bash
php artisan make:model File -m
```

`database/migrations/xxxx_create_files_table.php`
```php
public function up(): void
{
    Schema::create('files', function (Blueprint $table) {
        $table->ulid('id')->primary();
        $table->foreignId('user_id')->constrained();
        $table->string('filename');
        $table->string('mime_type');
        $table->unsignedBigInteger('size');
        $table->string('disk')->default('public');
        $table->string('path');
        $table->string('context')->nullable(); // e.g. 'application_layout'
        $table->ulid('application_id')->nullable();
        $table->timestamps();
    });
}
```

`app/Models/File.php`
```php
<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class File extends Model
{
    use HasUlids;

    protected $fillable = [
        'user_id', 'filename', 'mime_type', 'size',
        'disk', 'path', 'context', 'application_id',
    ];

    public function getUrlAttribute(): string
    {
        return Storage::disk($this->disk)->url($this->path);
    }
}
```

### 3. Controller

`app/Http/Controllers/UploadController.php`
```php
<?php

namespace App\Http\Controllers;

use App\Models\File;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class UploadController extends Controller
{
    private const MAX_SIZE = 20 * 1024; // KB → 20 MB

    private const ALLOWED_MIMES = [
        'image/jpeg', 'image/png', 'image/gif', 'image/webp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain', 'text/csv',
    ];

    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'max:' . self::MAX_SIZE],
        ], [
            'file.max' => '檔案過大，上限 20MB',
        ]);

        $uploaded = $request->file('file');

        if (!in_array($uploaded->getMimeType(), self::ALLOWED_MIMES, true)) {
            return response()->json([
                'message' => '不支援的檔案類型',
                'errors' => ['file' => ['檔案格式不允許']],
            ], 400);
        }

        // Store under year/month folder for organization
        $path = $uploaded->store(
            'uploads/' . now()->format('Y/m'),
            'public'
        );

        $file = File::create([
            'user_id' => $request->user()->id,
            'filename' => $uploaded->getClientOriginalName(),
            'mime_type' => $uploaded->getMimeType(),
            'size' => $uploaded->getSize(),
            'disk' => 'public',
            'path' => $path,
            'context' => $request->input('context'),
            'application_id' => $request->input('application_id'),
        ]);

        return response()->json([
            'fileId' => $file->id,
            'filename' => $file->filename,
            'size' => $file->size,
            'mimeType' => $file->mime_type,
            'url' => $file->url,
            'uploadedAt' => $file->created_at->toIso8601String(),
        ]);
    }
}
```

### 4. Storage 設定

確保 `public` disk 已 link：
```bash
php artisan storage:link
```

或使用 S3：
```bash
composer require league/flysystem-aws-s3-v3
```

`config/filesystems.php` 加入 s3 設定後將 `disk` 欄位改成 `s3`，並設定 `.env`：
```
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_DEFAULT_REGION=ap-northeast-1
AWS_BUCKET=
```

### 5. CORS

`config/cors.php`
```php
'paths' => ['api/*', 'upload'],
'allowed_methods' => ['*'],
'allowed_origins' => [
    'http://localhost:3000',
    'http://localhost:3001',
],
'allowed_headers' => ['*'],
'supports_credentials' => true,
```

---

## 取用檔案

前端會把 `fileId` 儲存在表單欄位（如 `floorPlanFileId`）。後續：

### 取得檔案資訊
```
GET /files/{fileId}
```
回傳同 upload response。

### 刪除檔案（選用）
```
DELETE /files/{fileId}
```

---

## 進階考量

| 項目 | 建議 |
|------|------|
| **病毒掃描** | 接 ClamAV，上傳後背景掃描，可疑檔案標記為 quarantined |
| **私有檔案** | 使用 signed URL（`Storage::temporaryUrl(...)`）避免直接公開 |
| **去重** | 計算 SHA-256 hash，相同檔案重複上傳僅儲存一份 |
| **大檔分塊** | 若需 > 20MB，可改用 tus.io / chunked upload |
| **稽核** | 上傳行為記錄到 audit log（誰、何時、什麼檔） |
| **生命週期** | 未關聯到任何申請案的檔案 30 天後清除 |

---

**對應前端**
- 元件：`app/components/form/FileUpload.vue`
- Nuxt proxy：`server/api/upload/index.post.ts`
- v-model 為 `fileId` 字串（單檔模式）或 `FileInfo[]`（多檔模式）
