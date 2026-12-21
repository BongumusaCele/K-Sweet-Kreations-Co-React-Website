param([uri]$FrontendUrl = 'http://127.0.0.1:5173')
$ErrorActionPreference='Stop'
if(-not $FrontendUrl.IsLoopback -or $FrontendUrl.Scheme -ne 'http'){throw 'This setup script is for local test checkout only.'}
$apiProject=Join-Path (Split-Path $PSScriptRoot -Parent) '../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API'
$settings=@{}
try {
    dotnet user-secrets list --project $apiProject | ForEach-Object {$pair=$_ -split ' = ',2;if($pair.Length -eq 2){$settings[$pair[0]]=$pair[1]}}
    if(-not $settings['Stitch:ClientId'].StartsWith('test-')){throw 'Configure a Stitch test client first.'}
    $body=@{clientId=$settings['Stitch:ClientId'];clientSecret=$settings['Stitch:ClientSecret'];scope='client_paymentrequest'}|ConvertTo-Json -Compress
    $token=Invoke-RestMethod -Method Post -Uri https://express.stitch.money/api/v1/token -ContentType application/json -Body $body
    if(-not $token.success){throw 'Stitch test authentication failed.'}
    $headers=@{Authorization=('Bearer '+$token.data.accessToken)}
    $current=Invoke-RestMethod -Uri https://express.stitch.money/api/v1/redirect-urls -Headers $headers
    if(-not $current.success){throw 'Could not read registered redirect URLs.'}
    foreach($hostName in @('127.0.0.1','localhost')){
        $returnUrl='http://'+$hostName+':'+$FrontendUrl.Port+'/payment-return'
        if($current.data.redirectUrls -notcontains $returnUrl){
            $result=Invoke-RestMethod -Method Post -Uri https://express.stitch.money/api/v1/redirect-urls -Headers $headers -ContentType application/json -Body (@{redirectUrl=$returnUrl}|ConvertTo-Json -Compress)
            if(-not $result.success){throw 'Stitch rejected the local return URL.'}
        }
    }
    @{'Stitch:ReturnUrl'=($FrontendUrl.GetLeftPart([System.UriPartial]::Authority)+'/payment-return')}|ConvertTo-Json -Compress|dotnet user-secrets set --project $apiProject|Out-Null
    if($LASTEXITCODE -ne 0){throw 'Could not save return configuration.'}
    Write-Host 'Registered local test return URLs and saved the API callback configuration.'
} catch { throw 'Stitch test return setup failed. Check the developer dashboard and existing redirect URLs; no existing URLs were removed.' }
finally{$settings=$null;$body=$null;$token=$null;$headers=$null;$result=$null;$current=$null}
