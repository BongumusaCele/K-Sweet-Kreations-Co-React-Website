#!/bin/sh
set -eu
cd /app
if [ "${Deployment__InitializeOnStart:-false}" = "true" ]; then
    dotnet K-Sweet-Kreations-Co-Backend-API.dll --initialize-database
fi
if [ "${Deployment__VerifyOnStart:-false}" = "true" ]; then
    # Diagnostic checks never send email or create business records.
    # A failed optional check must not prevent the website from starting.
    dotnet K-Sweet-Kreations-Co-Backend-API.dll --verify-railway || true
fi
exec dotnet K-Sweet-Kreations-Co-Backend-API.dll --urls "http://0.0.0.0:${PORT:-8080}" "$@"
