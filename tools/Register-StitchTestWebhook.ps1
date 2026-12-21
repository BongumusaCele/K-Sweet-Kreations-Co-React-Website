param([Parameter(Mandatory=$true)][uri]$Url)
$ErrorActionPreference='Stop'
if ($Url.Scheme -ne 'https' -or $Url.IsLoopback) { throw 'Use the publicly reachable HTTPS URL of the LOCAL TEST API, ending /api/stitch/webhook.' }
if ($Url.AbsolutePath -ne '/api/stitch/webhook') { throw 'The webhook path must be /api/stitch/webhook.' }
$apiProject = Join-Path (Split-Path $PSScriptRoot -Parent) '../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API'
try {
    $settings=@{}
    dotnet user-secrets list --project $apiProject | ForEach-Object {
        $entry=$_ -split ' = ',2
        if($entry.Length -eq 2){$settings[$entry[0]]=$entry[1]}
    }
    if (-not $settings['Stitch:ClientId'].StartsWith('test-')) { throw 'A test client must be configured first.' }
    $body=@{clientId=$settings['Stitch:ClientId'];clientSecret=$settings['Stitch:ClientSecret'];scope='client_paymentrequest'}|ConvertTo-Json -Compress
    $token=Invoke-RestMethod -Method Post -Uri 'https://express.stitch.money/api/v1/token' -ContentType 'application/json' -Body $body
    if(-not $token.success){throw 'Test authentication failed.'}
    $result=Invoke-RestMethod -Method Post -Uri 'https://express.stitch.money/api/v1/webhook' -Headers @{Authorization=('Bearer '+$token.data.accessToken)} -ContentType 'application/json' -Body (@{url=$Url.AbsoluteUri}|ConvertTo-Json -Compress)
    if(-not $result.success -or -not $result.data.secret){throw 'Stitch did not return a webhook signing secret.'}
    @{'Stitch:WebhookSecret'=$result.data.secret}|ConvertTo-Json -Compress|dotnet user-secrets set --project $apiProject|Out-Null
    if($LASTEXITCODE -ne 0){throw 'Could not save the webhook signing secret.'}
    Write-Host 'Registered the test webhook and saved its signing secret. Restart the local API.'
} catch {
    throw 'Test webhook setup failed. Check the URL and the Stitch developer dashboard. Existing endpoints were not removed. Do not paste credentials or response headers into chat.'
} finally {$settings=$null;$body=$null;$token=$null;$result=$null}
