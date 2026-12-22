# Relatório de CI e histórico de tempos

A cada execução do workflow `Testes` o job **Relatório e histórico de tempos** gera um relatório com:

- ✅ PASSOU / ❌ FALHOU, itens, falhas e tempo somado;
- lista de falhas com a mensagem de erro;
- itens **mais lentos** e **mais rápidos** que a mediana das últimas 5 execuções (30% e pelo menos 0,5 s de diferença, para ignorar ruído). Serve como teste de performance;
- as últimas 5 execuções e a tabela de todos os itens.

Onde ver: resumo da execução na aba Actions e artefato `relatorio-ci`.

## Histórico (branch `ci-historico`)
Em push na `main` a execução é gravada em `historico.json` na branch `ci-historico` (últimas 20, só tempos, sem dados da casa). Em PR o histórico só é lido, nunca gravado. A branch é criada sozinha na primeira execução na `main`. Só passes entram como referência de tempo.

Rodar local: `node tools/ci_relatorio.js --robot results/robot/output.xml --junit results/unit.xml --historico historico.json`.

Não envia e-mail (evita enxurrada); o resumo fica no GitHub.
