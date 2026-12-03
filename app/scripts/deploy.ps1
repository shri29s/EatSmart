#Requires -Version 7.3
<#
.SYNOPSIS
Validate EatSmart, migrate Neon if behind, deploy Vercel, then build Android.
.EXAMPLE
pwsh -File scripts/deploy.ps1
.EXAMPLE
pwsh -File scripts/deploy.ps1 -Plan
.EXAMPLE
pwsh -File scripts/deploy.ps1 -SkipBackend
#>
[CmdletBinding()]
param(
    [string]$BackendPath = (Join-Path $PSScriptRoot '../../AdditionalProject/EatSmartBackend'),
    [string]$VercelProject = 'eat-smart-backend',
    [string]$VercelScope = 'charans-projects-f26f1c58',
    [string]$ApiUrl = 'https://eat-smart-backend-three.vercel.app',
    [string]$BuildProfile = 'preview',
    [switch]$SkipBackend,
    [switch]$SkipAndroid,
    [switch]$SkipChecks,
    [switch]$NoWait,
    [switch]$Plan
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# Native programs signal failure through their exit code; stderr can be progress.
if (Test-Path variable:PSNativeCommandUseErrorActionPreference) {
    $PSNativeCommandUseErrorActionPreference = $false
}
$AppPath = Split-Path $PSScriptRoot -Parent
$VercelCli = 'vercel@66.2.0'
$EasCli = 'eas-cli@27.5.0'

function Invoke-Step {
    param([string]$Title, [string]$Directory, [string]$Program, [string[]]$Arguments)
    Write-Host "`n== $Title ==" -ForegroundColor Cyan
    Push-Location -LiteralPath $Directory
    try {
        & $Program @Arguments
        if ($LASTEXITCODE -ne 0) {
            throw "$Title failed (exit $LASTEXITCODE). Remaining deployment steps were not run."
        }
    } finally { Pop-Location }
}

if ($SkipBackend -and $SkipAndroid) { throw 'Select at least one deployment target.' }
if (-not $SkipBackend) { $BackendPath = (Resolve-Path -LiteralPath $BackendPath).Path }
$api = [uri]$ApiUrl
if ($api.Scheme -ne 'https' -or -not $api.Host -or $api.UserInfo -or $api.Query -or $api.Fragment) {
    throw 'ApiUrl must be a public HTTPS URL without credentials, query or fragment.'
}
$ApiUrl = $ApiUrl.TrimEnd('/')
$easConfig = Get-Content -LiteralPath (Join-Path $AppPath 'eas.json') -Raw | ConvertFrom-Json
if (-not $SkipAndroid -and $BuildProfile -notin $easConfig.build.PSObject.Properties.Name) {
    throw "Build profile '$BuildProfile' is not present in eas.json."
}

if ($Plan) {
    Write-Host 'Plan only: no commands, logins, migrations, deployments or builds will run.'
    if (-not $SkipChecks) { Write-Host '1. Run backend pytest and/or frontend TypeScript checks for selected targets.' }
    if (-not $SkipBackend) {
        Write-Host "2. Verify Vercel login; link existing $VercelScope/$VercelProject."
        Write-Host "3. Compare Neon Alembic revision with local head in $BackendPath; upgrade only if needed."
        Write-Host "4. Deploy backend to production; require HTTP 200 and status=ok from $ApiUrl/health."
    }
    if (-not $SkipAndroid) {
        Write-Host "5. Verify Expo login and production health; build Android using '$BuildProfile'."
        Write-Host "   Wait for APK completion: $(-not $NoWait)"
    }
    exit 0
}

foreach ($tool in @('node', 'npm', 'npx')) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "$tool is required on PATH." }
}
if (-not $SkipBackend) {
    $python = Join-Path $BackendPath '.venv/Scripts/python.exe'
    if (-not (Test-Path -LiteralPath $python)) { throw "Backend Python is missing. Run 'uv sync --frozen' in $BackendPath first." }
}
if (-not $SkipChecks) {
    if (-not $SkipBackend) { Invoke-Step 'Backend tests' $BackendPath $python @('-m', 'pytest', '-q') }
    if (-not $SkipAndroid) { Invoke-Step 'Frontend typecheck' $AppPath 'npm' @('run', 'typecheck') }
}

# Check both logins before changing production. On failure the CLI prints how
# to log in; rerun this script afterward. Never request tokens in chat or logs.
if (-not $SkipBackend) {
    Invoke-Step 'Verify Vercel login (if expired, run: npx vercel@66.2.0 login)' $BackendPath 'npx' @('--yes', $VercelCli, 'whoami')
}
if (-not $SkipAndroid) {
    Invoke-Step 'Verify Expo login (if expired, run: npx eas-cli@27.5.0 login)' $AppPath 'npx' @('--yes', $EasCli, 'whoami')
    $profileConfig = $easConfig.build.$BuildProfile
    if ('environment' -notin $profileConfig.PSObject.Properties.Name) {
        throw 'Set an explicit environment in the selected eas.json build profile.'
    }
    Push-Location -LiteralPath $AppPath
    try {
        $environmentOutput = & npx --yes $EasCli env:list --environment $profileConfig.environment
        if ($LASTEXITCODE -ne 0) { throw 'Could not read the selected EAS environment.' }
        $apiSetting = [regex]::Match(($environmentOutput -join "`n"), '(?m)^EXPO_PUBLIC_API_URL=(.+)\s*$')
        if (-not $apiSetting.Success -or $apiSetting.Groups[1].Value.Trim().TrimEnd('/') -ne $ApiUrl) {
            throw "EAS EXPO_PUBLIC_API_URL must match $ApiUrl. Update the selected EAS environment before building."
        }
        Write-Host "EAS backend URL verified: $ApiUrl"
    } finally { Pop-Location }
}

if (-not $SkipBackend) {
    Invoke-Step 'Link existing Vercel backend' $BackendPath 'npx' @('--yes', $VercelCli, 'link', '--yes', '--project', $VercelProject, '--scope', $VercelScope)

    # Do not fall back to local SQLite or print database URLs/passwords.
    $migrationCode = @'
import os
import sys
from alembic import command
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.script import ScriptDirectory
from sqlalchemy.engine import make_url
from database import database_engine

try:
    direct = os.getenv('DATABASE_URL')
    if not direct:
        raise ValueError('DATABASE_URL must specify the direct Neon connection')
    url = make_url(direct)
    if not url.host or not url.host.endswith('.neon.tech') or '-pooler' in url.host:
        raise ValueError('DATABASE_URL must point to a direct Neon host, not a pooler or local database')
    config = Config('alembic.ini')
    scripts = ScriptDirectory.from_config(config)
    heads = set(scripts.get_heads())
    if len(heads) != 1:
        raise ValueError('Expected exactly one migration head; resolve migration branches first')
    engine = database_engine(migrations=True)
    with engine.connect() as connection:
        current = set(MigrationContext.configure(connection).get_current_heads())
    engine.dispose()
    print('Neon migration revision:', ', '.join(sorted(current)) or '(empty)')
    print('Repository migration head:', ', '.join(sorted(heads)))
    if current == heads:
        print('Database is current. No migration needed.')
    else:
        # Resolve every current revision before attempting any migration.
        for revision in current:
            scripts.get_revision(revision)
        command.upgrade(config, 'head')
        with engine.connect() as connection:
            updated = set(MigrationContext.configure(connection).get_current_heads())
        engine.dispose()
        if updated != heads:
            raise RuntimeError('Migration did not reach the expected head')
        print('Database migration complete.')
except Exception as exc:
    # Provider exception text can contain credentials/SQL; report only its type.
    print('Neon migration check failed:', type(exc).__name__, file=sys.stderr)
    print('Check the direct DATABASE_URL, connectivity, and migration history. Deployment stopped.', file=sys.stderr)
    sys.exit(1)
'@
    Invoke-Step 'Check and migrate Neon if needed' $BackendPath $python @('-c', $migrationCode)
    Invoke-Step 'Deploy production backend' $BackendPath 'npx' @('--yes', $VercelCli, 'deploy', '--prod', '--yes')
}

Write-Host "`n== Verify public backend health ==" -ForegroundColor Cyan
$healthy = $false
for ($attempt = 1; $attempt -le 5; $attempt++) {
    try {
        $response = Invoke-WebRequest -Uri "$ApiUrl/health" -UseBasicParsing -TimeoutSec 30
        $body = $response.Content | ConvertFrom-Json
        if ($response.StatusCode -eq 200 -and $body.status -eq 'ok') { $healthy = $true; break }
    } catch { Write-Host "Health check attempt $attempt failed." }
    if ($attempt -lt 5) { Start-Sleep -Seconds 5 }
}
if (-not $healthy) { throw 'Public backend health check failed. Android build was not started.' }
Write-Host "Healthy: $ApiUrl/health" -ForegroundColor Green

if (-not $SkipAndroid) {
    $buildArgs = @('--yes', $EasCli, 'build', '--platform', 'android', '--profile', $BuildProfile, '--non-interactive')
    if ($NoWait) { $buildArgs += '--no-wait' } else { $buildArgs += '--wait' }
    Invoke-Step 'Build Android on EAS' $AppPath 'npx' $buildArgs
}
Write-Host "`nCompleted. Backend: $ApiUrl" -ForegroundColor Green
if (-not $SkipAndroid) {
    if ($NoWait) { Write-Host 'Android build queued. Use the EAS build link above to follow progress.' }
    else { Write-Host 'Android build completed. Use the APK/install link printed by EAS above.' }
}
