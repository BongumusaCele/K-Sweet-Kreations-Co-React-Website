param(
    [string]$BusinessEmail = 'prospa.bongumusa@gmail.com',
    [string]$WebsiteUrl = 'http://127.0.0.1:5173',
    [switch]$EnableSending
)
$ErrorActionPreference = 'Stop'
# Windows PowerShell 5.1 can otherwise negotiate an obsolete TLS version.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
$apiProject = Join-Path (Split-Path $PSScriptRoot -Parent) '../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API'
try {
    Write-Host 'Configure Brevo transactional email for the local bakery API.'
    Write-Host 'First create your Brevo account and verify a sender in its settings.'
    $senderEmail = Read-Host 'Verified sender email address'
    $senderName = Read-Host 'Sender name (Enter for K Sweet Kreations Co.)'
    if ([string]::IsNullOrWhiteSpace($senderName)) { $senderName = 'K Sweet Kreations Co.' }
    foreach ($address in @($senderEmail, $BusinessEmail)) {
        try { $parsed = [System.Net.Mail.MailAddress]::new($address) }
        catch { throw 'Enter valid sender and business email addresses.' }
        if ($parsed.Address -ne $address) { throw 'Use plain email addresses without display names.' }
    }
    $site = $null
    if (-not [Uri]::TryCreate($WebsiteUrl, [UriKind]::Absolute, [ref]$site) -or $site.Scheme -notin @('http','https') -or $site.Fragment -or $site.Query -or $site.UserInfo) { throw 'Enter an absolute website URL without a fragment, query, or credentials.' }
    $secureKey = Read-Host 'Brevo API key (hidden)' -AsSecureString
    $credential = New-Object System.Net.NetworkCredential('', $secureKey)
    $plainKey = $credential.Password.Trim()
    if ([string]::IsNullOrWhiteSpace($plainKey)) { throw 'No API key entered.' }
    if ($plainKey.StartsWith('xsmtpsib-')) { throw 'This is an SMTP key. Create an API key under Settings > SMTP & API > API Keys & MCP instead.' }
    if ($plainKey -match '\s') { throw 'The API key contains spaces or line breaks. Copy only the key value and try again.' }
    try {
        $senders = Invoke-RestMethod -Method Get -Uri 'https://api.brevo.com/v3/senders' -Headers @{ 'api-key'=$plainKey; Accept='application/json' } -TimeoutSec 30
    } catch {
        $httpStatus = 0
        if ($_.Exception.Response) { $httpStatus = [int]$_.Exception.Response.StatusCode }
        $providerMessage = ''
        try {
            $providerError = $_.ErrorDetails.Message | ConvertFrom-Json
            $providerMessage = [string]$providerError.message
        } catch { }
        # Classify the response without printing raw provider/request data or credentials.
        if ($providerMessage -match '\bIP\b|whitelist|unauthorized address') {
            throw "Brevo rejected this connection (HTTP $httpStatus). Check Security > Authorized IPs and approve your own computer's connection if Brevo has blocked it."
        }
        if ($providerMessage -match 'permission|resource|access denied' -or $httpStatus -eq 403) {
            throw "Brevo denied access (HTTP $httpStatus). Give this API key Read access to Senders for setup and Read/write access to Transactional email for sending. Also check account activation and Authorized IPs."
        }
        if ($httpStatus -eq 401) { throw 'Brevo rejected the key (HTTP 401). Use an active API key, not an SMTP key or your password. Copy the complete value without quotation marks. Check whether the key expired or was deactivated.' }
        if ($httpStatus -eq 429) { throw 'Brevo rate-limited verification (HTTP 429). Wait a few minutes and try again.' }
        if ($httpStatus -ge 500) { throw "Brevo is temporarily unavailable (HTTP $httpStatus). Try again shortly." }
        if ($httpStatus -gt 0) { throw "Brevo verification failed (HTTP $httpStatus). Check account activation and API key permissions." }
        throw 'Could not reach Brevo over HTTPS. Check your internet connection, proxy/firewall settings and system clock, then retry. TLS 1.2 is enabled by this script.'
    }
    $verified = @($senders.senders | Where-Object { $_.email -eq $senderEmail -and $_.active -eq $true })
    if ($verified.Count -eq 0) { throw 'This sender is not active in Brevo. Add and verify it in your Brevo account first.' }
    $settings = @{
        'Brevo:Enabled'=$EnableSending.IsPresent.ToString().ToLowerInvariant()
        'Brevo:ApiKey'=$plainKey
        'Brevo:SenderEmail'=$senderEmail
        'Brevo:SenderName'=$senderName
        'Brevo:BusinessEmail'=$BusinessEmail
        'Brevo:WebsiteUrl'=$WebsiteUrl.TrimEnd('/')
    }
    $settings | ConvertTo-Json -Compress | dotnet user-secrets set --project $apiProject | Out-Null
    if ($LASTEXITCODE -ne 0) { throw 'Could not save the local API configuration.' }
    Write-Host 'Brevo sender verified. Configuration saved outside the repository in .NET user secrets.' -ForegroundColor Green
    if ($EnableSending) { Write-Host 'Sending is enabled after the API is restarted. New customer events will send real emails.' }
    else { Write-Host 'Sending remains disabled. When ready, rerun with -EnableSending and restart the API.' }
    Write-Host 'No email was sent by this setup script.'
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    exit 1
} finally {
    $plainKey=$null; $credential=$null; $settings=$null; $senders=$null; $secureKey=$null
}
