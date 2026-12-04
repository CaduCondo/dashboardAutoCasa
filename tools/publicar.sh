#!/usr/bin/env bash
# Publica o painel numa pasta (normalmente config/www/painel do Home Assistant).
# Uso:  tools/publicar.sh DESTINO            copia esta versão e guarda a anterior em DESTINO.anterior
#       tools/publicar.sh DESTINO --voltar   volta à versão que estava antes
# Mantém o config.local.js do destino (token e endereço) entre as versões.
set -euo pipefail

DESTINO="${1:-}"
[ -n "$DESTINO" ] || { echo "Uso: $0 DESTINO [--voltar]"; exit 1; }
DESTINO="${DESTINO%/}"
ANTERIOR="$DESTINO.anterior"
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
ITENS=(index.html config.example.js css js vendor)

if [ "${2:-}" = "--voltar" ]; then
  [ -d "$ANTERIOR" ] || { echo "Não há versão anterior em $ANTERIOR"; exit 1; }
  [ -f "$DESTINO/config.local.js" ] && cp "$DESTINO/config.local.js" "$ANTERIOR/config.local.js"
  rm -rf "$DESTINO.tmp"; mv "$DESTINO" "$DESTINO.tmp"; mv "$ANTERIOR" "$DESTINO"; mv "$DESTINO.tmp" "$ANTERIOR"
  echo "Voltou à versão anterior. A versão que estava no ar ficou em $ANTERIOR."
  exit 0
fi

NOVO="$DESTINO.novo"
rm -rf "$NOVO"; mkdir -p "$NOVO"
for i in "${ITENS[@]}"; do cp -r "$AQUI/$i" "$NOVO/"; done
[ -f "$DESTINO/config.local.js" ] && cp "$DESTINO/config.local.js" "$NOVO/"
if [ -d "$DESTINO" ]; then rm -rf "$ANTERIOR"; mv "$DESTINO" "$ANTERIOR"; fi
mv "$NOVO" "$DESTINO"
echo "Publicado em $DESTINO. Para desfazer: $0 $DESTINO --voltar"
