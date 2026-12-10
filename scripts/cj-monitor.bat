@echo off
cd /d "C:\Users\k4156\Downloads\sajujp\sajujp-site\scripts"
set CJ_AUTH_TOKEN=%CJ_AUTH_TOKEN%
npx tsx scripts/cj-monitor.ts >> cj-monitor.log 2>&1
