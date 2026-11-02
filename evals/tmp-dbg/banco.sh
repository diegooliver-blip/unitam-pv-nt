#!/bin/sh
# Banco del laboratorio sobre regresion-detector: 3 shards, resumir, copiar y juzgar.
W="/c/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT/.claude/worktrees/agent-aba20de4c18621be8"
B="/c/Users/SISTEMAS 11/Documents/UNITAM PRUEBA 2 PV-NT"
cd "$W" || exit 1
for i in 0 1 2; do
  npx tsx evals/laboratorio/correr-banco.ts --etiqueta regdet --shard $i/3 > "evals/tmp-dbg/shard-$i.log" 2>&1 &
done
wait
npx tsx evals/laboratorio/correr-banco.ts --etiqueta regdet --resumir > evals/tmp-dbg/resumir.log 2>&1
cp evals/laboratorio/resultados/regdet.json "$B/evals/laboratorio/resultados/regdet.json"
cd "$B" && npx tsx evals/laboratorio/juez.ts --base base-v6 --candidato regdet > "$W/evals/tmp-dbg/juez.log" 2>&1
echo fin
