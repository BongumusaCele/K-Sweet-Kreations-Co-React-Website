[CmdletBinding()]
param([uri]$WebsiteUrl='http://localhost:5173')
$ErrorActionPreference='Stop'
if(-not $WebsiteUrl.IsLoopback){throw 'This script may only seed a local preview.'}
$root=Split-Path $PSScriptRoot -Parent
$admin=Get-Content (Join-Path $root '.deployment-private/local-preview-admin.json') -Raw|ConvertFrom-Json
$session=New-Object Microsoft.PowerShell.Commands.WebRequestSession
try {
    $site=$WebsiteUrl.GetLeftPart([UriPartial]::Authority)
    Invoke-RestMethod "$site/api/Auth/login" -Method Post -ContentType application/json -Body (@{email=$admin.email;password=$admin.password}|ConvertTo-Json -Compress) -WebSession $session|Out-Null
    $data=Invoke-RestMethod "$site/api/website" -WebSession $session
    if(-not $data.testMode -or -not $data.localEmailPreview){throw 'The target is not an isolated local preview.'}
    $products=Get-Content (Join-Path $root 'data/sample-products.json') -Raw|ConvertFrom-Json
    $count=0
    foreach($product in $products){
        if(@($data.products|Where-Object {$_.name -eq $product.name}).Count){continue}
        $bytes=[Text.Encoding]::UTF8.GetBytes(($product|ConvertTo-Json -Compress))
        Invoke-RestMethod "$site/api/website/products" -Method Post -ContentType 'application/json; charset=utf-8' -Body $bytes -WebSession $session|Out-Null
        $count++
    }
    Write-Output "Added $count local sample products. No orders, payments or emails were sent."
} finally {$admin=$null;$session=$null}
