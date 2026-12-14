#!/bin/sh
cd /opt/dianliang || exit 1
if [ ! -f .admin-token ]; then
  head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n' > .admin-token
  chmod 600 .admin-token
fi
ADMIN_TOKEN=$(cat .admin-token)
export ADMIN_TOKEN
PORT=${PORT:-30183}
export PORT
export DB_PATH=/opt/dianliang/dianliang.db
exec flock -n /opt/dianliang/.lock python3 app.py >> /opt/dianliang/dianliang.log 2>&1
