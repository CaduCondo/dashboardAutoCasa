# Nomes para a Alexa e interruptores que se perdem

Duas telas novas no painel, abertas pelos blocos **Nomes e Alexa** e **Precisam de atenção** da tela principal.

## Nomes e Alexa (issues #19 e #48)

1. Toque em **Nomes e Alexa** e escreva o nome novo. Ele muda na hora no painel, nas cenas, na planta e na lista para imprimir. Os cômodos da planta ficam no fim da lista.
2. Embaixo de cada nome aparece uma dica. Nome bom para a Alexa é curto (2 ou 3 palavras), sem símbolos e diferente de todos os outros. Ex.: "Luz da sala" e "Ar da sala", e não "Sala de estar" para os dois.
3. Com o painel conectado, toque em **Mandar para o Home Assistant** (um) ou **Mandar todos**. O painel muda o nome da entidade no Home Assistant. Precisa entrar com um usuário **administrador**.
4. Para a Alexa ouvir o nome novo, diga **"Alexa, descubra dispositivos"**.

De onde a Alexa tira o nome:

| A Alexa está ligada à casa por… | Onde mudar o nome |
|---|---|
| Home Assistant ([Home Assistant Link](https://www.home-assistant.io/link/), antigo Home Assistant Cloud) | Aqui no painel, com **Mandar para o Home Assistant** |
| Skill do **Smart Life** / Tuya no app Alexa | No app Smart Life (o painel não alcança). Use o mesmo nome dos dois lados. |

Se aparecer "essa entidade não tem id único", o Home Assistant não deixa renomear por fora: mude o nome na própria integração.

## Precisam de atenção (issue #47)

O bloco mostra quantos dispositivos estão **sem vínculo**, com a **entidade que não existe mais**, **indisponíveis** ou **sem resposta**. Sem conexão com o Home Assistant, aparecem só os sem vínculo.

Para cada um:

- **Testar** (interruptores e luzes): liga/desliga, espera o Home Assistant confirmar e volta como estava.
- **Recarregar integração**: pede ao Home Assistant para recarregar a integração da entidade (Tuya, Sonoff…). Costuma trazer de volta o que ficou indisponível.
- **Trocar a entidade**: escolha outra entidade na lista, ou toque numa das sugestões parecidas que estão funcionando. Serve quando o interruptor foi pareado de novo e voltou com outro nome (ex.: `light.cozinha_2`).

Se continuar sem responder: veja no app Smart Life (ou eWeLink) se ele está offline; desligue o disjuntor dele por 10 segundos e ligue de novo.

**Paralelos virtuais** (dois interruptores para a mesma luz) são uma ligação feita no app Smart Life, não no Home Assistant. No painel, vincule a luz ao interruptor principal. Se o principal se perder, refaça o paralelo no app e teste aqui.
