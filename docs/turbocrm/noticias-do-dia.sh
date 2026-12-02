#!/usr/bin/env bash
# Robô de notícias do feed (TurboCRM): chama a rota de cron do CRM uma vez por
# dia. O agendador da VPS roda a imagem oficial, que não conhece esta rota; por
# isso a chamada sai do cron do host. O relógio da VPS é UTC: 11h UTC = 8h Belém.
#
# Instalar: copiar para /root/noticias-do-dia.sh e rodar
#   bash /root/noticias-do-dia.sh agendar
# Publicar agora (teste): bash /root/noticias-do-dia.sh
set -euo pipefail
if [ "${1:-}" = agendar ]; then
  linha='0 11 * * * bash /root/noticias-do-dia.sh >> /var/log/turbocrm-noticias.log 2>&1'
  ( crontab -l 2>/dev/null | grep -v 'noticias-do-dia.sh' ; echo "$linha" ) | crontab -
  crontab -l | grep noticias
  echo "✓ robô de notícias todo dia às 08:00 (Belém)"
  exit 0
fi
cd /opt/deskcommcrm
segredo="$(grep -E '^INTERNAL_CRON_SECRET=' .env | tail -1 | cut -d= -f2- | tr -d '"')"
[ -n "$segredo" ] || segredo="$(grep -E '^INTERNAL_SECRET=' .env | tail -1 | cut -d= -f2- | tr -d '"')"
dominio="$(grep -E '^DOMAIN=' .env | tail -1 | cut -d= -f2- | tr -d '"')"
date -u +"%F %T UTC"
curl -fsS -m 120 -X POST -H "Authorization: Bearer ${segredo}" \
  "https://${dominio}/api/v1/cron/noticias-do-dia" | head -c 300
echo
