#!/bin/sh
# uso: cal.sh 'sed-expr'  — prueba una variante de LOAD contra las 4 pruebas sensibles y restaura.
cd /home/user/w-m4-can
S=/tmp/claude-0/s/835246667706/scratchpad/m4-can
cp $S/tiers.orig src/engine/tiers.config.ts
sed -i "$1" src/engine/tiers.config.ts
printf '%s => ' "$1"
timeout 150 npx vitest run src/tests/economy.test.ts src/tests/premiosAscenso.test.ts src/tests/canchaLlena.test.ts src/tests/continentalCampeon.test.ts -t "p=1.5 y d=0.25|veredicto del usuario|la lista se vac|derbi del usuario" 2>&1 | grep "^ FAIL\|Tests  " | sed 's/ FAIL  src\/tests\///; s/>.*/;/' | tr '\n' ' '
echo
cp $S/tiers.orig src/engine/tiers.config.ts
