#!/bin/bash
# Guardado automático de un worktree de agente: cada minuto hace commit si hay cambios y sube la rama.
# Uso: scripts/autosave.sh <worktree> <rama>   (correrlo en segundo plano; se corta con TaskStop / kill)
# Las líneas de atribución del commit se pasan en AUTOSAVE_TRAILER (las da el sistema de cada sesión).
cd "$1" || exit 1
while true; do
  if [ -n "$(git status --porcelain)" ]; then
    git add -A && git commit -qm "WIP: guardado automático" ${AUTOSAVE_TRAILER:+-m "$AUTOSAVE_TRAILER"}
  fi
  if [ "$(git rev-parse HEAD)" != "$(git rev-parse "origin/$2" 2>/dev/null)" ]; then
    for i in 1 2 3; do git push -q -u origin "$2" 2>/dev/null && break; sleep $((i*5)); done
  fi
  sleep 60
done
