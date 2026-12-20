Language: pt-BR

*** Settings ***
Documentation     Funcionalidade: renomear dispositivos e cômodos e mandar o nome para a Alexa (issues 19 e 48).
Resource          ../resources/painel.resource
Suite Setup       Iniciar Ambiente
Suite Teardown    Encerrar Ambiente
Test Teardown     Fechar Contexto
Force Tags        nomes

*** Test Cases ***
Cenário: Renomear uma luz muda o painel e fica guardado
    Dado que abri o painel em modo demonstração
    Quando abro a tela Nomes e Alexa
    E renomeio lights:cozinha para "Luz da cozinha"
    Então a dica do nome lights:cozinha diz "Bom nome"
    Quando fecho a camada
    E recarrego a página
    E abro a tela Nomes e Alexa
    Então o campo do vínculo lights:cozinha mostra Luz da cozinha
    E a página não tem erros de script

Cenário: Nome repetido ou com símbolo ganha uma dica
    Dado que abri o painel em modo demonstração
    Quando abro a tela Nomes e Alexa
    E renomeio lights:cozinha para "Corredor"
    Então a dica do nome lights:cozinha diz "Já existe"
    Quando renomeio lights:cozinha para "Cozinha · bancada"
    Então a dica do nome lights:cozinha diz "símbolos"

Cenário: Renomear um cômodo da planta fica guardado
    Dado que abri o painel em modo demonstração
    Quando abro a tela Nomes e Alexa
    E renomeio o cômodo 6 para "Cozinha da família"
    E fecho a camada
    E recarrego a página
    E abro a tela Nomes e Alexa
    Então o nome do cômodo 6 é "Cozinha da família"

Cenário: Mandar o nome para a Alexa muda o nome no Home Assistant
    Dado que abri o painel conectado ao Home Assistant
    Quando abro a tela Nomes e Alexa
    E renomeio lights:cozinha para "Luz da cozinha"
    E mando o nome de lights:cozinha para a Alexa
    Então o Home Assistant recebeu entity_registry/update para light.cozinha
    E vejo o aviso "descubra dispositivos"

Cenário: Entidade fora do registro explica por que não mudou
    Dado que abri o painel conectado ao Home Assistant
    Quando abro a tela Conexão
    E vinculo lights:area_gourmet à entidade switch.sem_registro
    E fecho a camada
    E abro a tela Nomes e Alexa
    E mando o nome de lights:area_gourmet para a Alexa
    Então vejo o aviso "id único"
