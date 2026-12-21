param(
    [string]$ClientId = ''
)
$ErrorActionPreference = 'Stop'
$apiProject = Join-Path (Split-Path $PSScriptRoot -Parent) '../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API'
try {
    Write-Host 'Configure Stitch Express TEST payments for the local bakery API.'
    Write-Host 'Paste the test client secret below. It will not be displayed or saved in project files.'
    if ([string]::IsNullOrWhiteSpace($ClientId)) { $ClientId = Read-Host 'Stitch test client ID' }
    if (-not $ClientId.StartsWith('test-')) { throw 'A test client ID is required.' }
    $secureSecret = Read-Host 'Stitch test client secret' -AsSecureString
    $credential = New-Object System.Net.NetworkCredential('', $secureSecret)
    $plainSecret = $credential.Password
    if ([string]::IsNullOrWhiteSpace($plainSecret)) { throw 'No secret entered.' }
    $tokenBody = @{ clientId=$ClientId; clientSecret=$plainSecret; scope='client_paymentrequest' } | ConvertTo-Json -Compress
    try { $tokenResult = Invoke-RestMethod -Method Post -Uri 'https://express.stitch.money/api/v1/token' -ContentType 'application/json' -Body $tokenBody }
    catch { throw 'Stitch rejected the test credentials or could not be reached. Check the current test secret and retry.' }
    if (-not $tokenResult.success -or -not $tokenResult.data.accessToken) { throw 'Stitch did not return an access token.' }
    $settings = @{ 'Stitch:Enabled'='true'; 'Stitch:ClientId'=$ClientId; 'Stitch:ClientSecret'=$plainSecret }
    $settings | ConvertTo-Json -Compress | dotnet user-secrets set --project $apiProject | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the local API secrets.' }
    Write-Host 'Test credentials verified and saved in .NET user secrets. No payment was made.' -ForegroundColor Green
    Write-Host 'Tell Codex that setup is complete so the local API can be restarted.'
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
} finally {
    $plainSecret=$null; $tokenBody=$null; $tokenResult=$null; $settings=$null; $credential=$null
    Read-Host 'Press Enter to close' | Out-Null
}
