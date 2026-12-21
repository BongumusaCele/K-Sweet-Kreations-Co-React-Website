[CmdletBinding()]
param([string]$WebsiteUrl='https://bakery-web-production-7d9b59b8.up.railway.app')
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
try {
    $public=Invoke-RestMethod ($WebsiteUrl+'/api/website')
    if($public.testMode -ne $true){throw 'Sample products may only be added to an explicitly marked test store.'}
    $admin=Get-Content -LiteralPath (Join-Path $root '.deployment-private/railway-admin.local.json') -Raw|ConvertFrom-Json
    $session=New-Object Microsoft.PowerShell.Commands.WebRequestSession
    $identity=Invoke-RestMethod ($WebsiteUrl+'/api/Auth/login') -Method Post -ContentType 'application/json' -Body (@{email=$admin.email;password=$admin.password}|ConvertTo-Json -Compress) -WebSession $session
    if($identity.role -ne 'Admin'){throw 'An Admin account is required.'}
    $snapshot=Invoke-RestMethod ($WebsiteUrl+'/api/website') -WebSession $session
    $examples=Get-Content -LiteralPath (Join-Path $root 'data/sample-products.json') -Raw|ConvertFrom-Json
    $created=0
    foreach($product in $examples) {
        if(@($snapshot.products | Where-Object {$_.name -eq $product.name}).Count -gt 0){continue}
        $json=$product|ConvertTo-Json -Compress
        $bytes=[Text.Encoding]::UTF8.GetBytes($json)
        Invoke-RestMethod ($WebsiteUrl+'/api/website/products') -Method Post -ContentType 'application/json; charset=utf-8' -Body $bytes -WebSession $session|Out-Null
        $created++
    }
    Write-Output ('Added '+$created+' sample products. Existing products were preserved; no customers, orders or payments were created.')
} finally {$admin=$null;$session=$null;$identity=$null}
