#!/bin/sh
# Creates the HTTPS certificate when the container starts. Needs no internet.
#
# The certificate is signed by a private authority (CA) made on first start and
# kept in a Docker volume, so a device that trusts ca.crt once keeps working when
# the address changes. Set HTTPS_HOSTS to the addresses people will open.
set -eu
umask 077

DIR="${CERT_DIR:-/etc/nginx/certs}"
mkdir -p "$DIR"
cd "$DIR"

san="DNS:localhost,IP:127.0.0.1"
for host in $(echo "${HTTPS_HOSTS:-}" | tr ',' ' '); do
    bad=
    case "$host" in
        *.local) san="$san,DNS:$host" ;;
        *[!0-9.]*) bad=1 ;;
        10.*|192.168.*|172.1[6-9].*|172.2[0-9].*|172.3[01].*) san="$san,IP:$host" ;;
        *) bad=1 ;;
    esac
    # One address outside nameConstraints (below) would invalidate the whole certificate
    [ -z "$bad" ] || echo "HTTPS_HOSTS: skipping '$host', use a private IP address or a .local name" >&2
done

if [ ! -f ca.key ] || [ ! -f ca.crt ]; then
    # nameConstraints: even if this key leaked, it could not impersonate public websites
    cat > ca.cnf <<'EOF'
[req]
distinguished_name = dn
x509_extensions = ext
prompt = no
[dn]
CN = BUK Pay Local CA
[ext]
basicConstraints = critical, CA:TRUE, pathlen:0
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
nameConstraints = critical, permitted;DNS:localhost, permitted;DNS:local, permitted;IP:127.0.0.0/255.0.0.0, permitted;IP:10.0.0.0/255.0.0.0, permitted;IP:172.16.0.0/255.240.0.0, permitted;IP:192.168.0.0/255.255.0.0
EOF
    openssl req -x509 -newkey rsa:2048 -nodes -sha256 -days 3650 -config ca.cnf -keyout ca.key -out ca.crt 2>/dev/null
    rm -f ca.cnf server.crt
    echo "Created the BUK Pay certificate authority"
fi

# Renew when the addresses change or fewer than 30 days are left
if [ ! -f server.crt ] || [ "$(cat san.txt 2>/dev/null)" != "$san" ] ||
    ! openssl x509 -in server.crt -noout -checkend 2592000 >/dev/null; then
    cat > server.ext <<EOF
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
authorityKeyIdentifier = keyid
subjectAltName = $san
EOF
    openssl req -newkey rsa:2048 -nodes -subj "/CN=BUK Pay" -keyout server.key -out server.csr 2>/dev/null
    openssl x509 -req -sha256 -in server.csr -CA ca.crt -CAkey ca.key -CAcreateserial \
        -days 397 -extfile server.ext -out server.crt 2>/dev/null
    rm -f server.csr server.ext
    printf '%s' "$san" > san.txt
    echo "Created an HTTPS certificate for $san"
fi
