[CmdletBinding()]
param(
    [switch]$ResetDb,
    [switch]$SkipDocker,
    [switch]$EmbeddedDb
)

$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ApiDir = Join-Path $RootDir "apps\api"
$WebDir = Join-Path $RootDir "apps\web"

function Load-DotEnv {
    param([string]$FilePath)
    if (-not (Test-Path $FilePath)) {
        return
    }
    foreach ($line in Get-Content $FilePath) {
        $trimmed = $line.Trim()
        if ($trimmed.Length -eq 0 -or $trimmed.StartsWith("#")) {
            continue
        }
        $idx = $trimmed.IndexOf("=")
        if ($idx -gt 0) {
            $key = $trimmed.Substring(0, $idx).Trim()
            $val = $trimmed.Substring($idx + 1).Trim().Trim('"').Trim("'")
            if (-not (Test-Path "Env:$key")) {
                Set-Item -Path "Env:$key" -Value $val
            }
        }
    }
}

function Stop-ProcessTree {
    param([int]$ProcessId)
    if ($ProcessId -le 0) {
        return
    }
    try {
        & taskkill /PID $ProcessId /T /F 2>$null | Out-Null
    } catch {
        # Ignore already exited process
    }
}

Write-Host "== GameTrade Local Dev Launcher ==" -ForegroundColor Cyan

# Load optional .env files without overriding already-set environment variables
Load-DotEnv (Join-Path $RootDir ".env")
Load-DotEnv (Join-Path $ApiDir ".env")

# Default local DB & server env vars (aligned with docker-compose.yml)
if (-not $env:PORT) { $env:PORT = "8080" }
if (-not $env:DATABASE_URL) { $env:DATABASE_URL = "jdbc:postgresql://localhost:5432/gametrade" }
if (-not $env:DATABASE_USER) { $env:DATABASE_USER = "gametrade" }
if (-not $env:DATABASE_PASSWORD) { $env:DATABASE_PASSWORD = "gametrade_dev_password" }
if (-not $env:JWT_SECRET) { $env:JWT_SECRET = "dev-gametrade-secret-change-in-production-32chars" }
if (-not $env:CORS_ORIGINS) { $env:CORS_ORIGINS = "http://localhost:5173" }

$useEmbedded = $EmbeddedDb.IsPresent

# 1. Start PostgreSQL via Docker Compose (or fallback to embedded PostgreSQL if Docker is not running)
if (-not $SkipDocker -and -not $useEmbedded) {
    & docker ps 2>$null | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[1/3] Docker is not running; falling back to embedded PostgreSQL (auto-loading schema + seed)." -ForegroundColor Yellow
        $useEmbedded = $true
    } else {
        Push-Location $RootDir
        try {
            if ($ResetDb) {
                Write-Host "[1/3] Resetting PostgreSQL volume (schema.sql + seed.sql)..." -ForegroundColor Yellow
                & docker compose down -v
                if ($LASTEXITCODE -ne 0) { throw "docker compose down -v failed" }
            }

            Write-Host "[1/3] Starting PostgreSQL container..." -ForegroundColor Green
            & docker compose up -d postgres
            if ($LASTEXITCODE -ne 0) { throw "docker compose up -d postgres failed" }

            Write-Host "      Waiting for PostgreSQL to become ready..." -NoNewline
            $ready = $false
            for ($i = 0; $i -lt 30; $i++) {
                & docker compose exec -T postgres pg_isready -U $env:DATABASE_USER -d gametrade 2>$null | Out-Null
                if ($LASTEXITCODE -eq 0) {
                    $ready = $true
                    break
                }
                Write-Host "." -NoNewline
                Start-Sleep -Seconds 1
            }
            Write-Host ""
            if (-not $ready) {
                throw "PostgreSQL did not become ready within 30 seconds."
            }
            Write-Host "      PostgreSQL is ready on localhost:5432." -ForegroundColor Green
        } finally {
            Pop-Location
        }
    }
} elseif ($useEmbedded) {
    Write-Host "[1/3] Using embedded PostgreSQL (-EmbeddedDb; schema + seed loaded automatically)." -ForegroundColor Yellow
} else {
    Write-Host "[1/3] Skipping Docker PostgreSQL (-SkipDocker). Using DATABASE_URL=$($env:DATABASE_URL)" -ForegroundColor Yellow
}

# 2. Ensure frontend dependencies exist
if (-not (Test-Path (Join-Path $WebDir "node_modules"))) {
    Write-Host "[2/3] Installing frontend dependencies (npm install)..." -ForegroundColor Green
    Push-Location $WebDir
    try {
        & npm install
        if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
    } finally {
        Pop-Location
    }
} else {
    Write-Host "[2/3] Frontend dependencies already installed." -ForegroundColor Green
}

# 3. Launch Ktor API and Vite Web together; Ctrl+C cleanly terminates both
$gradleTask = if ($useEmbedded) { "runLocal" } else { "run" }
Write-Host "[3/3] Starting Ktor API ($gradleTask -> http://localhost:$($env:PORT)) and Vite Web (http://localhost:5173)..." -ForegroundColor Green
Write-Host "      Press Ctrl+C to stop both services." -ForegroundColor DarkGray
Write-Host ""

$apiProc = $null
$webProc = $null

try {
    $apiProc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "gradlew.bat $gradleTask --no-daemon" `
        -WorkingDirectory $ApiDir `
        -NoNewWindow `
        -PassThru

    $webProc = Start-Process -FilePath "cmd.exe" `
        -ArgumentList "/c", "npm run dev" `
        -WorkingDirectory $WebDir `
        -NoNewWindow `
        -PassThru

    while (-not $apiProc.HasExited -and -not $webProc.HasExited) {
        Start-Sleep -Milliseconds 400
    }

    if ($apiProc.HasExited) {
        Write-Host "`n[WARN] Ktor API exited with code $($apiProc.ExitCode)." -ForegroundColor Yellow
    }
    if ($webProc.HasExited) {
        Write-Host "`n[WARN] Vite Web exited with code $($webProc.ExitCode)." -ForegroundColor Yellow
    }
} finally {
    Write-Host "`nStopping local dev services..." -ForegroundColor Cyan
    if ($webProc -and -not $webProc.HasExited) {
        Stop-ProcessTree -ProcessId $webProc.Id
    }
    if ($apiProc -and -not $apiProc.HasExited) {
        Stop-ProcessTree -ProcessId $apiProc.Id
    }
    Write-Host "Stopped." -ForegroundColor Cyan
}
