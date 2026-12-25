#!/usr/bin/env bash
set -euo pipefail

# Daily Encrypted pg_dump to Bucket-Locked Cloudflare R2 backups/ prefix.
# Uses a separate write-only CI R2 token so compromised app keys cannot delete backups.

: "${DATABASE_URL_DIRECT:?DATABASE_URL_DIRECT is required}"
: "${BACKUP_ENCRYPTION_PASSPHRASE:?BACKUP_ENCRYPTION_PASSPHRASE is required}"
: "${R2_ACCOUNT_ID:?R2_ACCOUNT_ID is required}"
: "${R2_BACKUP_BUCKET:?R2_BACKUP_BUCKET is required}"
: "${R2_BACKUP_ACCESS_KEY_ID:?R2_BACKUP_ACCESS_KEY_ID is required}"
: "${R2_BACKUP_SECRET_ACCESS_KEY:?R2_BACKUP_SECRET_ACCESS_KEY is required}"

TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
DUMP_FILE="/tmp/khuji-pg-${TIMESTAMP}.sql.gz"
ENC_FILE="${DUMP_FILE}.gpg"

trap 'rm -f "${DUMP_FILE}" "${ENC_FILE}"' EXIT

echo "[backup] Dumping Neon PostgreSQL via direct connection..."
pg_dump "${DATABASE_URL_DIRECT}" --no-owner --no-privileges --format=plain | gzip -9 > "${DUMP_FILE}"

echo "[backup] Encrypting dump with AES-256 symmetric GPG..."
gpg --batch --yes --symmetric --cipher-algo AES256   --passphrase "${BACKUP_ENCRYPTION_PASSPHRASE}"   --output "${ENC_FILE}" "${DUMP_FILE}"

echo "[backup] Uploading to Bucket-Locked R2 prefix backups/..."
AWS_ACCESS_KEY_ID="${R2_BACKUP_ACCESS_KEY_ID}" AWS_SECRET_ACCESS_KEY="${R2_BACKUP_SECRET_ACCESS_KEY}" aws s3 cp "${ENC_FILE}" "s3://${R2_BACKUP_BUCKET}/backups/khuji-pg-${TIMESTAMP}.sql.gz.gpg"   --endpoint-url "https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"

echo "[backup] Completed encrypted backup: backups/khuji-pg-${TIMESTAMP}.sql.gz.gpg"
