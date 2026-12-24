[CmdletBinding()]
param([ValidateRange(1024,65535)][int]$ApiPort=5090, [switch]$SendEmails)
$ErrorActionPreference='Stop'
$root=Split-Path $PSScriptRoot -Parent
$api=[IO.Path]::GetFullPath((Join-Path $root '../K-Sweet-Kreations-Co-Web-API/K-Sweet-Kreations-Co-Backend-API'))
$private=Join-Path $root '.deployment-private'
New-Item -ItemType Directory -Path $private -Force|Out-Null
foreach($port in @($ApiPort,5173)) { if(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue){throw "Port $port is already running. Stop the existing local server before restarting this preview."} }
dotnet build $api --no-restore --verbosity quiet
if($LASTEXITCODE -ne 0){throw 'The local API build failed.'}
$credentialFile=Join-Path $private 'local-preview-admin.json'
if(-not(Test-Path -LiteralPath $credentialFile)) {
    $password='Local!'+[Guid]::NewGuid().ToString('N')+'a9'
    @{email='admin@ksweet.local';password=$password;website='http://localhost:5173'}|ConvertTo-Json|Set-Content -Encoding UTF8 -LiteralPath $credentialFile
    $identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
    icacls $credentialFile /inheritance:r /grant:r "${identity}:(F)"|Out-Null
    if($LASTEXITCODE -ne 0){throw 'Could not restrict access to local Admin credentials.'}
}
$admin=Get-Content -LiteralPath $credentialFile -Raw|ConvertFrom-Json
$values=@{
    ASPNETCORE_ENVIRONMENT='Development';LocalPreview__Enabled='true';Website__TestMode='true'
    Database__Provider='SQLite';ConnectionStrings__DefaultConnection=('Data Source='+ (Join-Path $private 'local-preview.sqlite'))
    SeedAdmin__Enabled='true';SeedAdmin__Email=$admin.email;SeedAdmin__Password=$admin.password
    Jwt__Key=([Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N'))
    Hosting__BehindProxy='false';Hosting__PersistKeysToDatabase='true';Payments__LegacyEftEnabled='false'
    Storage__PrivateRoot=(Join-Path $private 'local-uploads');Storage__PublicRoot=(Join-Path $private 'local-products')
    Brevo__Enabled='true';Brevo__WebsiteUrl='http://localhost:5173';Brevo__BusinessEmail='bakery@local.test';Brevo__SenderEmail='bakery@local.test'
    Website__PublicUrl='http://localhost:5173';Stitch__ReturnUrl='http://localhost:5173/payment-return';Stitch__AllowHostedSandbox='false'
    Stitch__PaymentMethods__0='CARD';Stitch__PaymentMethods__1='APPLE_PAY';Stitch__PaymentMethods__2='GOOGLE_PAY'
    Logging__LogLevel__Default='Warning';Logging__LogLevel__Microsoft='Warning'
    API_PROXY_TARGET=("http://127.0.0.1:$ApiPort")
}
if ($SendEmails) {
    $sinceFile=Join-Path $private 'email-sending-from.txt'
    if (-not(Test-Path -LiteralPath $sinceFile)) { [IO.File]::WriteAllText($sinceFile,[DateTime]::UtcNow.ToString('o')) }
    $values['LocalPreview__SendEmails']='true'
    $values['LocalPreview__EmailSendingFrom']=[IO.File]::ReadAllText($sinceFile).Trim()
    $values.Remove('Brevo__SenderEmail'); $values.Remove('Brevo__BusinessEmail')
}
$previous=@{}
try {
    foreach($key in $values.Keys){$previous[$key]=[Environment]::GetEnvironmentVariable($key,'Process');[Environment]::SetEnvironmentVariable($key,$values[$key],'Process')}
    $apiProcess=Start-Process -FilePath (Get-Command dotnet).Source -ArgumentList @(('"'+(Join-Path $api 'bin/Debug/net10.0/K-Sweet-Kreations-Co-Backend-API.dll')+'"'),'--urls',("http://127.0.0.1:$ApiPort")) -WorkingDirectory $api -WindowStyle Hidden -RedirectStandardOutput (Join-Path $private 'local-api.log') -RedirectStandardError (Join-Path $private 'local-api-error.log') -PassThru
    $webProcess=Start-Process -FilePath (Get-Command node).Source -ArgumentList @(('"'+(Join-Path $root 'node_modules/vite/bin/vite.js')+'"'),'--host','127.0.0.1','--port','5173','--strictPort') -WorkingDirectory $root -WindowStyle Hidden -RedirectStandardOutput (Join-Path $private 'local-web.log') -RedirectStandardError (Join-Path $private 'local-web-error.log') -PassThru
    @{api=$apiProcess.Id;web=$webProcess.Id}|ConvertTo-Json|Set-Content -LiteralPath (Join-Path $private 'local-preview-processes.json')
} finally {
    foreach($key in $previous.Keys){[Environment]::SetEnvironmentVariable($key,$previous[$key],'Process')}
    $admin=$null;$values=$null;$password=$null
}
Write-Output ('Local store: http://localhost:5173. Real email sending: '+$SendEmails.IsPresent+'. No Railway deployment.')
Write-Output ('Local Admin credentials: '+$credentialFile)
