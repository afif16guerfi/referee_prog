#!/bin/sh
# يشغّل server.js الحقيقي مع express/mongodb وهميين في الذاكرة (للاختبار بلا شبكة)
cd "$(dirname "$0")/../.." && NODE_PATH=tests/tc/fakes/node_modules MONGODB_URI=x JWT_SECRET=test SETUP_CODE=setup PORT=${PORT:-3111} exec node server.js
