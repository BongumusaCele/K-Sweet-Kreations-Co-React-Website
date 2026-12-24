[CmdletBinding()]
param()
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$path=Join-Path $root '.deployment-private/local-preview-processes.json'
if(-not(Test-Path -LiteralPath $path)){Write-Output 'No local preview process file found.';return}
$processes=Get-Content -LiteralPath $path -Raw|ConvertFrom-Json
$api=[IO.Path]::GetFullPath((Join-Path $root '../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API/bin/Debug/net10.0/K-Sweet-Kreations-Co-Backend-API.dll'))
$web=Join-Path $root 'node_modules/vite/bin/vite.js'
foreach($entry in @(@('api',$api),@('web',$web))){
    $localPid=[int]$processes.($entry[0])
    $process=Get-CimInstance Win32_Process -Filter "ProcessId=$localPid" -ErrorAction SilentlyContinue
    if(-not $process){continue}
    $command=([string]$process.CommandLine).Replace('/','\')
    $expected=([string]$entry[1]).Replace('/','\')
    if($command.IndexOf($expected,[StringComparison]::OrdinalIgnoreCase) -lt 0){throw 'The saved PID belongs to a different process; it was not stopped.'}
    Stop-Process -Id $localPid
}
Remove-Item -LiteralPath $path
Write-Output 'Local preview stopped. Its database, uploaded files and email previews are preserved.'
