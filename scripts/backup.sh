#!/bin/sh
set -eu
: "${DATABASE_URL:?Set DATABASE_URL}"
folder=${1:?Provide a new backup directory}
umask 077
mkdir "$folder"
pg_dump --format=custom --file="$folder/database.dump" "$DATABASE_URL"
if [ "${STORAGE_DRIVER:-local}" = local ]; then
  if [ -d "${ASSET_DIR:-.local/assets}" ]; then tar -czf "$folder/assets.tar.gz" -C "${ASSET_DIR:-.local/assets}" .; fi
else
  : "${S3_BUCKET:?Set S3_BUCKET}"
  aws --endpoint-url "$S3_ENDPOINT" s3 sync "s3://$S3_BUCKET" "$folder/objects/" --only-show-errors
fi
pg_restore --list "$folder/database.dump" > "$folder/contents.txt"

