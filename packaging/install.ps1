$ErrorActionPreference = 'Stop'
$destination = Join-Path $env:LOCALAPPDATA 'summa\app'
New-Item -ItemType Directory -Force $destination | Out-Null
Copy-Item "$PSScriptRoot\*" $destination -Recurse -Force
$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) 'Summa.lnk'))
$shortcut.TargetPath = Join-Path $destination 'Summa.cmd'
$shortcut.WorkingDirectory = $destination
$shortcut.WindowStyle = 7
$shortcut.Save()
Write-Host 'Installed. Search for Summa in Start.'
