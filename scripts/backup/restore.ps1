<#
.SYNOPSIS
    Khôi phục hoặc kiểm chứng bản sao lưu PostgreSQL cho LHU Mini Mart (Windows PowerShell 5.1).
.EXAMPLE
    .\scripts\backup\restore.ps1 -DumpFile backups\lhu_mini_mart_20261209.dump -VerifyOnly
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$DumpFile,
    [switch]$VerifyOnly,
    [switch]$ConfirmOverwrite,
    [string]$DockerService = ""
)

$ErrorActionPreference = "Stop"

if (-not $VerifyOnly -and -not $ConfirmOverwrite) {
    throw "Can chon -VerifyOnly (an toan) hoac -ConfirmOverwrite (ghi de DB dich)."
}

if (-not (Test-Path -Path $DumpFile)) {
    throw "Khong tim thay file sao luu: $DumpFile"
}

# Kiem tra toan ven SHA-256 neu co file checksum
$checksumFile = "$DumpFile.sha256"
if (Test-Path -Path $checksumFile) {
    Write-Host "[INFO] Dang kiem tra checksum SHA-256..."
    $expectedHash = ((Get-Content -Path $checksumFile -TotalCount 1).Trim() -split "\s+")[0].ToLowerInvariant()
    $actualHash = (Get-FileHash -Path $DumpFile -Algorithm SHA256).Hash.ToLowerInvariant()
    if ($expectedHash -ne $actualHash) {
        throw "Checksum SHA-256 KHONG KHOP! File sao luu co the bi hong."
    }
    Write-Host "[OK] Checksum SHA-256 hop le."
}

$pgUri = ""
if ($env:DATABASE_URL) {
    $pgUri = $env:DATABASE_URL -replace "^postgresql\+asyncpg://", "postgresql://"
    $pgUri = $pgUri -replace "^postgresql\+psycopg://", "postgresql://"
}

if ($VerifyOnly) {
    $tempDb = "lhu_restore_verify_$((Get-Date).ToUniversalTime().ToString('yyyyMMddHHmmss'))"
    Write-Host "[INFO] Kiem chung pg_restore vao DB tam '$tempDb'..."
    if ($DockerService) {
        $pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }
        try {
            & docker compose exec -T $DockerService psql -U $pgUser -d postgres -c "CREATE DATABASE `"$tempDb`";"
            if ($LASTEXITCODE -ne 0) { throw "Khong the tao DB tam." }
            Get-Content -Path $DumpFile -Encoding Byte -ReadCount 0 | & docker compose exec -T $DockerService pg_restore -U $pgUser -d $tempDb --no-owner --no-acl --exit-on-error
            if ($LASTEXITCODE -ne 0) { throw "pg_restore that bai." }
            $tableCount = (& docker compose exec -T $DockerService psql -U $pgUser -d $tempDb -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';").Trim()
            Write-Host "[OK] Kiem chung pg_restore THANH CONG! So bang public: $tableCount"
        } finally {
            & docker compose exec -T $DockerService psql -U $pgUser -d postgres -c "DROP DATABASE IF EXISTS `"$tempDb`";" | Out-Null
        }
    } else {
        if (-not $pgUri) { throw "Can dat bien DATABASE_URL hoac truyen -DockerService postgres." }
        $baseUri = $pgUri.Substring(0, $pgUri.LastIndexOf("/"))
        try {
            & psql "$baseUri/postgres" -v ON_ERROR_STOP=1 -c "CREATE DATABASE `"$tempDb`";"
            if ($LASTEXITCODE -ne 0) { throw "Khong the tao DB tam." }
            & pg_restore --dbname="$baseUri/$tempDb" --no-owner --no-acl --exit-on-error $DumpFile
            if ($LASTEXITCODE -ne 0) { throw "pg_restore that bai." }
            $tableCount = (& psql "$baseUri/$tempDb" -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';").Trim()
            Write-Host "[OK] Kiem chung pg_restore THANH CONG! So bang public: $tableCount"
        } finally {
            & psql "$baseUri/postgres" -c "DROP DATABASE IF EXISTS `"$tempDb`";" | Out-Null
        }
    }
    exit 0
}

Write-Host "[WARN] Dang khoi phuc de du lieu tu $DumpFile..."
if ($DockerService) {
    $pgUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "postgres" }
    $pgDb = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "lhu_mini_mart" }
    Get-Content -Path $DumpFile -Encoding Byte -ReadCount 0 | & docker compose exec -T $DockerService pg_restore -U $pgUser -d $pgDb --clean --if-exists --no-owner --no-acl --exit-on-error
    if ($LASTEXITCODE -ne 0) { throw "pg_restore that bai." }
} else {
    if (-not $pgUri) { throw "Can dat bien DATABASE_URL hoac truyen -DockerService postgres." }
    & pg_restore --dbname=$pgUri --clean --if-exists --no-owner --no-acl --exit-on-error $DumpFile
    if ($LASTEXITCODE -ne 0) { throw "pg_restore that bai." }
}
Write-Host "[OK] Khoi phuc du lieu hoan tat!"
