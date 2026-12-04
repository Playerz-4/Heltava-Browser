# Heltava Account — dev server
```bash
HELTAVA_ACCOUNTS_FILE=./accounts.json node accounts/server/server.mjs   # http://localhost:8787
curl http://localhost:8787/health
```
Then set Settings → Advanced → "Heltava Account server URL" to `http://localhost:8787`
in the prototype and the account screens use this server instead of the local mock.
Dev skeleton only — production hardening list: docs/ACCOUNT_SYSTEM.md.
