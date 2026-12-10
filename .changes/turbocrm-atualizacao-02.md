---
impacto: exige_acao
secao: adicionado
titulo: Catálogo com ficha técnica, filtros de crédito, moto e mês no Pipeline e nova identidade visual
---

**Catálogo.** O cadastro de produtos ganhou lugar no menu, com grade de fotos e ficha técnica
(ano, quilometragem, cilindrada e o que mais a loja quiser). Na conversa, o botão "+" abre o
Catálogo e um toque envia as fotos, o preço e a ficha completa ao cliente.

**Filtros no Pipeline.** O quadro filtra por crédito aprovado ou negativado, por moto de
interesse (uma ou várias) e por mês. Com o crédito escolhido, o mês é o da aprovação ou da
recusa; sem ele, é o mês em que o cliente entrou. Cada pessoa filtra os cards que já vê. A
Lista, inclusive no celular, passa a respeitar todos os filtros da barra. A situação de crédito
é anotada sozinha, com a data, quando o card entra em Aprovado ou Recusados.

**Dados do cliente.** CPF, nascimento e moto de interesse são lidos das mensagens que o
cliente escreve e preenchem a ficha e o card, sem IA e sem sobrescrever o que alguém já
digitou. "Ler conversas antigas", no menu do filtro Moto, faz o mesmo com o histórico (só
gerentes e administradores).

**Aparência.** Identidade visual mais limpa em todo o sistema, e o menu "Funis" passa a se
chamar Pipeline. O menu lateral responde no clique, sem esperar o servidor. Quem nunca
escolheu papel de parede passa a ver o fundo liso; quem escolheu continua com o seu.

**Correção.** Alterar só o preço de um produto zerava o estoque e reativava o cadastro. Não
zera mais.

## Requer atenção

Aplicar as migrations 9910 e 9911 antes de subir a imagem nova.
