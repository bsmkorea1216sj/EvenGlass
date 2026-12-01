$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Root = Split-Path $PSScriptRoot -Parent
Set-Location $Root
$Port = 5174

function Get-LanIp {
  $c = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
       Sort-Object { if ($_.InterfaceAlias -match 'Wi-?Fi|무선') { 0 } else { 1 } } | Select-Object -First 1
  if (-not $c) { throw '네트워크 연결을 찾지 못했습니다. Wi-Fi 연결을 확인하세요.' }
  $c.IPv4Address.IPAddress
}

function Ensure-Deps {
  if (-not (Test-Path (Join-Path $Root 'node_modules'))) { Write-Host '패키지 설치 중...'; npm install --no-audit --no-fund | Out-Host }
}

function Step($msg) { Write-Host ''; Write-Host "== $msg ==" -ForegroundColor Cyan }
