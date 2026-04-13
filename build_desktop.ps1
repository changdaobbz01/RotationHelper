param(
  [switch]$Clean
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

if ($Clean) {
  if (Test-Path "$root\\build") { Remove-Item -Recurse -Force "$root\\build" }
  if (Test-Path "$root\\dist") { Remove-Item -Recurse -Force "$root\\dist" }
}

python -m PyInstaller --noconfirm "$root\\rotation_helper_desktop.spec"

Write-Host ""
Write-Host "构建完成：$root\\dist\\RotationHelperDesktop.exe"
