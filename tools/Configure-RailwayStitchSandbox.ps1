[CmdletBinding()]
param([uri]$WebsiteUrl='https://bakery-web-production-7d9b59b8.up.railway.app')
$ErrorActionPreference='Stop'
if($WebsiteUrl.Scheme -ne 'https' -or $WebsiteUrl.IsLoopback -or $WebsiteUrl.Query -or $WebsiteUrl.Fragment -or $WebsiteUrl.UserInfo) { throw 'Use the hosted sandbox website HTTPS origin.' }
$returnUrl=$WebsiteUrl.GetLeftPart([UriPartial]::Authority)+'/payment-return'
$webhookUrl=$WebsiteUrl.GetLeftPart([UriPartial]::Authority)+'/api/stitch/webhook'
try {
    $settings=Get-Content -LiteralPath (Join-Path $env:APPDATA 'Microsoft/UserSecrets/7201e56e-b075-4b2e-9a8a-82a2dcbd2ff8/secrets.json') -Raw|ConvertFrom-Json
    $clientId=[string]$settings.'Stitch:ClientId'
    $clientSecret=[string]$settings.'Stitch:ClientSecret'
    if(-not $clientId.StartsWith('test-') -or [string]::IsNullOrWhiteSpace($clientSecret)) { throw 'Existing local Stitch TEST credentials are required.' }
    $tokenBody=@{clientId=$clientId;clientSecret=$clientSecret;scope='client_paymentrequest'}|ConvertTo-Json -Compress
    try { $token=Invoke-RestMethod -Method Post -Uri 'https://express.stitch.money/api/v1/token' -ContentType 'application/json' -Body $tokenBody -TimeoutSec 20 }
    catch { throw 'Stitch test authentication failed. No credentials were printed.' }
    if(-not $token.success -or -not $token.data.accessToken) { throw 'Stitch did not authenticate the test client.' }
    $headers=@{Authorization=('Bearer '+$token.data.accessToken)}
    $current=Invoke-RestMethod -Uri 'https://express.stitch.money/api/v1/redirect-urls' -Headers $headers -TimeoutSec 20
    if(-not $current.success) { throw 'Could not read Stitch test return configuration.' }
    if(@($current.data.redirectUrls) -notcontains $returnUrl) {
        if(@($current.data.redirectUrls).Count -ge 5) { throw 'Stitch already has five return URLs. No URLs were removed. Review unused entries in Stitch before retrying.' }
        $registered=Invoke-RestMethod -Method Post -Uri 'https://express.stitch.money/api/v1/redirect-urls' -Headers $headers -ContentType 'application/json' -Body (@{redirectUrl=$returnUrl}|ConvertTo-Json -Compress) -TimeoutSec 20
        if(-not $registered.success) { throw 'Stitch rejected the hosted sandbox return URL.' }
    }
    $cloud=npx --yes @railway/cli variable list --service bakery-web --json|ConvertFrom-Json
    $webhookSecret=[string]$cloud.Stitch__WebhookSecret
    if(-not $webhookSecret -or $cloud.Stitch__ReturnUrl -ne $returnUrl) {
        $webhook=Invoke-RestMethod -Method Post -Uri 'https://express.stitch.money/api/v1/webhook' -Headers $headers -ContentType 'application/json' -Body (@{url=$webhookUrl}|ConvertTo-Json -Compress) -TimeoutSec 20
        if(-not $webhook.success -or -not $webhook.data.secret) { throw 'Stitch did not return a webhook signing secret.' }
        $webhookSecret=[string]$webhook.data.secret
    }
    $vars=@{
        'Stitch__Enabled'='true';'Stitch__AllowHostedSandbox'='true';'Stitch__ClientId'=$clientId;'Stitch__ClientSecret'=$clientSecret
        'Stitch__ReturnUrl'=$returnUrl;'Stitch__WebhookSecret'=$webhookSecret
        'Website__TestMode'='true';'Website__PublicUrl'=$WebsiteUrl.GetLeftPart([UriPartial]::Authority)
    }
    $root=Split-Path $PSScriptRoot -Parent
    @{input=@{projectId='2388e55a-6c5b-4968-9cb4-e6da83b11c69';environmentId='4a731c61-41dd-4b5a-8a5a-e950e56eab40';serviceId='2d850b0f-3c97-42ff-b67f-d837f03dafb7';skipDeploys=$true;variables=$vars}}|ConvertTo-Json -Depth 6 -Compress|npx --yes @railway/cli api --file (Join-Path $PSScriptRoot 'railway/variables.graphql') --variables '@-' --compact|Out-Null
    if($LASTEXITCODE -ne 0) { throw 'Could not save Railway sandbox configuration.' }
    Write-Host 'Stitch TEST credentials configured privately on Railway. Hosted return URL and signed webhook are registered.' -ForegroundColor Green
    Write-Host 'No payment link was created and no money was collected. Deploy the tested hosted-sandbox version next.'
} catch {
    if($_.Exception.Message -match '^Stitch|^Could not|^Existing|^Use the') { throw $_.Exception.Message }
    throw 'Hosted Stitch sandbox setup failed. Credentials and raw provider responses were not printed.'
} finally {
    $settings=$null;$clientSecret=$null;$tokenBody=$null;$token=$null;$headers=$null;$current=$null;$registered=$null;$cloud=$null;$webhookSecret=$null;$webhook=$null;$vars=$null
}
