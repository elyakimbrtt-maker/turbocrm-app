---
impacto: exige_acao
secao: adicionado
titulo: Sala de vendas no Início e painel de relatórios por consultor
---

O Início ganha o card grande "Sala de vendas" (funil, conversas, clientes e catálogo num lugar só)
e os cards Workshop, Agenda e Relatórios, que saem do menu lateral. O Catálogo ganha o botão
"Carregar planilha". O card Relatórios mostra uma prévia (leads de hoje, esperando resposta,
aprovados, negados e vendas no mês; o gestor vê uma linha por consultor), e a tela Relatórios vira
um painel com gráficos que comparam o mês com o anterior até o mesmo dia. O consultor só vê os
próprios números.

## Requer atenção

Aplicar a migration 9913 (`fn_turbocrm_relatorio`) no banco junto com a atualização; sem ela o
card e a tela de Relatórios mostram erro de carregamento.
