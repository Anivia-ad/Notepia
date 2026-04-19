$ErrorActionPreference = "Stop"
$OutputEncoding = [System.Text.UTF8Encoding]::new()
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()

$Root = $PSScriptRoot

if (-not (Test-Path -LiteralPath (Join-Path $Root "backend")) -or
    -not (Test-Path -LiteralPath (Join-Path $Root "frontend"))) {
    $Root = Split-Path -Parent $PSScriptRoot
}

function Invoke-CheckedCommand {
    param(
        [Parameter(Mandatory = $true)]
        [scriptblock]$Command,

        [Parameter(Mandatory = $true)]
        [string]$Name
    )

    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Name failed with exit code $LASTEXITCODE."
    }
}

Write-Host "== Backend: mvnw test =="
Push-Location (Join-Path $Root "backend")
try {
    Invoke-CheckedCommand -Name "Backend mvnw test" -Command { .\mvnw.cmd test }
}
finally {
    Pop-Location
}

Write-Host "== Frontend: type-check =="
Push-Location (Join-Path $Root "frontend")
try {
    Invoke-CheckedCommand -Name "Frontend type-check" -Command { pnpm type-check }

    Write-Host "== Frontend: build =="
    Invoke-CheckedCommand -Name "Frontend build" -Command { pnpm build }

    Write-Host "== Frontend: lint =="
    Invoke-CheckedCommand -Name "Frontend lint" -Command { pnpm lint }
}
finally {
    Pop-Location
}

Write-Host "All checks passed."
