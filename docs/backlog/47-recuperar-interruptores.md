---
title: Recuperar fácil interruptores que se perdem
labels: tipo:feature, area:painel, area:home-assistant, prioridade:alta
column: Em andamento
---
## Contexto
Alguns interruptores da casa "se perdem": ficam indisponíveis no Home Assistant, mudam de entidade depois de parear de novo ou ficam sem vínculo no painel. Alguns são paralelos virtuais (dois interruptores para a mesma luz, ligados no app Smart Life).

## Critérios de aceite
- [ ] Tela "Precisam de atenção" lista os sem vínculo, com entidade que não existe mais, indisponíveis ou sem resposta
- [ ] Bloco na tela principal mostra quantos precisam de atenção
- [ ] Trocar a entidade (com sugestões parecidas que funcionam), recarregar a integração e testar
- [ ] Testar pisca o interruptor e diz se o Home Assistant respondeu
- [ ] Tocar numa luz sem vínculo ou com a conexão caída mostra um aviso
- [ ] Cenários Robot
