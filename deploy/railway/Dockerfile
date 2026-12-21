FROM node:24-bookworm-slim AS frontend
WORKDIR /source
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ENV VITE_BASE_PATH=/ VITE_API_URL=/api
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0-noble AS backend
WORKDIR /source
COPY backend/*.csproj ./
RUN dotnet restore
COPY backend/ ./
RUN dotnet publish --no-restore -c Release -o /publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0.16-noble AS runtime
USER app
WORKDIR /app
COPY --from=backend /publish ./
COPY --from=frontend /source/dist/ ./wwwroot/
COPY release.json ./wwwroot/release.json
COPY --chmod=755 start.sh /app/start.sh

ENV ASPNETCORE_ENVIRONMENT=Production \
    Hosting__BehindProxy=true \
    Hosting__PersistKeysToDatabase=true \
    Database__Provider=PostgreSQL \
    DOTNET_GCHeapHardLimit=0x10000000 \
    Stitch__Enabled=false \
    Brevo__Enabled=false \
    SeedAdmin__Enabled=false
EXPOSE 8080
ENTRYPOINT ["/app/start.sh"]


