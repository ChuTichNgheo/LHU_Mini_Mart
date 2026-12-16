<#
.SYNOPSIS
    Sao lưu PostgreSQL cho LHU Mini Mart trên Windows PowerShell 5.1.
.DESCRIPTION
    Đọc DATABASE_URL từ biến môi trường (hoặc dùng -DockerService postgres),
    xuất file .dump nén kèm .sha256 vào thư mục backups/ (được chặn bởi .gitignore).
#>
[CmdletBinding()]
param(
    [string]$BackupDir = "backups",
    [int]$RetentionDays = 14,
    [string]$DockerService = ""
)

$ErrorActionPreference = "Stop"

if (-not $env:DATABASE_URL -and -not $DockerService) {
    throw "Can dat bien moi truong DATABASE_URL hoac truyen -DockerService postgres."
}

if (-not (Test-Path -Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$timestamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmss")
$dumpFile = Join-Path $BackupDir "lhu_mini_mart_$timestamp.dump"
$checksumFile = "$dumpFile.sha256"

$pgUri = ""
if ($env:DATABASE_URL) {
    $pgUri = $env:DATABASE_URL -replace "^postgresql\+asyncpg://", "postgresql://"
    $pgUri = $pgUri -replace "^postgresql\+psycopg://", "postgresql://"
}

Write-Host "[INFO] Bat dau sao luu PostgreSQL -> $dumpFile"
if ($DockerService) {
    $pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }
    $pgDb = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "lhu_mini_mart" }
    & docker compose exec -T $DockerService pg_dump -U $pgUser -d $pgDb --format=custom --compress=9 --no-owner --no-acl | Set-Content -Path $dumpFile -Encoding Byte
    if ($LASTEXITCODE -ne 0) { throw "pg_dump trong Docker that bai (exit $LASTEXITCODE)." }
} else {
    & pg_dump $pgUri --format=custom --compress=9 --no-owner --no-acl --file=$dumpFile
    if ($LASTEXITCODE -ne 0) { throw "pg_dump that bai (exit $LASTEXITCODE)." }
}

$item = Get-Item -Path $dumpFile
if ($item.Length -le 0) {
    Remove-Item -Path $dumpFile -Force
    throw "File sao luu rong!"
}

$hash = (Get-FileHash -Path $dumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $($item.Name)" | Set-Content -Path $checksumFile -Encoding UTF8

# Don ban sao luu cu vuot qua RetentionDays
$cutoff = (Get-Date).AddDays(-$RetentionDays)
Get-ChildItem -Path $BackupDir -Filter "lhu_mini_mart_*.dump*" |
    Where-Object { $_.LastWriteTime -lt $cutoff } |
    Remove-Item -Force

Write-Host "[OK] Sao luu thanh cong: $dumpFile ($($item.Length) bytes)"
Write-Host "[OK] SHA-256: $hash"
