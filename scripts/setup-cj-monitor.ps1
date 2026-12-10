# CJ Affiliate 모니터링 - Windows Task Scheduler 등록 스크립트
# 실행: powershell -ExecutionPolicy Bypass -File setup-cj-monitor.ps1

$taskName = "CJ-Affiliate-Monitor"
$scriptPath = "$PSScriptRoot\cj-monitor.ts"
$workDir = Split-Path -Parent $scriptPath
$nodePath = (Get-Command node -ErrorAction SilentlyContinue).Source

if (-not $nodePath) {
    Write-Host "Node.js not found. Please install Node.js first."
    exit 1
}

# Create a wrapper batch file
$batPath = "$workDir\cj-monitor.bat"
@"
@echo off
cd /d "$workDir"
set CJ_AUTH_TOKEN=%CJ_AUTH_TOKEN%
npx tsx scripts/cj-monitor.ts >> cj-monitor.log 2>&1
"@ | Out-File -FilePath $batPath -Encoding ASCII

Write-Host "Created wrapper: $batPath"

# Remove existing task if any
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue

# Create task with 5 triggers (08:00, 11:00, 14:00, 17:00, 20:00)
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$batPath`"" -WorkingDirectory $workDir

$triggers = @()
foreach ($hour in @(8, 11, 14, 17, 20)) {
    $trigger = New-ScheduledTaskTrigger -Daily -At "$($hour):00"
    $triggers += $trigger
}

$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $triggers -Settings $settings -Principal $principal -Description "CJ Affiliate 프로그램 승인/거절 상태 모니터링 (5회/일)"

Write-Host ""
Write-Host "Task '$taskName' registered successfully!"
Write-Host "Runs 5 times daily: 08:00, 11:00, 14:00, 17:00, 20:00"
Write-Host ""
Write-Host "IMPORTANT: Set CJ_AUTH_TOKEN environment variable before running."
Write-Host "Get token from browser: localStorage key '@@auth0spajs@@::PNSvFDQzkiyy1A668z5ZsxXGEgRGN88h::cj-platform::openid profile email offline_access'"
Write-Host ""
Write-Host "To run manually: npx tsx scripts/cj-monitor.ts"
Write-Host "To check logs: type cj-monitor.log"
