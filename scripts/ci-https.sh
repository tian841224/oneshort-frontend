#!/usr/bin/env bash
# 僅供一次性 Linux runner 使用。私鑰留在工作區外，簽發後立即丟棄 CA 私鑰。
set -euo pipefail
umask 077
dir=$(mktemp -d "${RUNNER_TEMP:?}/oneshort-tls.XXXXXXXX")
cd "$dir"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=OneShort CI CA' \
  -addext 'basicConstraints=critical,CA:TRUE' -addext 'keyUsage=critical,keyCertSign,cRLSign' \
  -keyout ca.key -out ca.crt
openssl req -new -newkey rsa:2048 -nodes -subj '/CN=localhost' \
  -keyout localhost.key -out localhost.csr
openssl x509 -req -in localhost.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 1 \
  -extfile <(printf '%s\n' 'basicConstraints=critical,CA:FALSE' 'extendedKeyUsage=serverAuth' \
    'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1') -out localhost.crt
rm ca.key
openssl verify -CAfile ca.crt -verify_hostname localhost localhost.crt

# Chromium 使用 NSS，WebKit 使用 runner 的系統信任清單，Node 另讀 NODE_EXTRA_CA_CERTS。
nss="$HOME/.pki/nssdb"
mkdir -p "$nss"
if [[ ! -f "$nss/cert9.db" ]]; then
  certutil -N --empty-password -d "sql:$nss"
fi
certutil -A -d "sql:$nss" -n 'OneShort CI CA' -t 'C,,' -i ca.crt
{
  echo "NODE_EXTRA_CA_CERTS=$dir/ca.crt"
  echo "ONESHORT_LOCAL_TLS_CERT_FILE=$dir/localhost.crt"
  echo "ONESHORT_LOCAL_TLS_KEY_FILE=$dir/localhost.key"
} >> "${GITHUB_ENV:?}"
