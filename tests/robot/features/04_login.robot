Language: pt-BR

*** Settings ***
Documentation     Funcionalidade: o painel entra no Home Assistant pelo login dele, sem token guardado em arquivo (issue 41).
Resource          ../resources/painel.resource
Suite Setup       Iniciar Ambiente
Suite Teardown    Encerrar Ambiente
Test Teardown     Fechar Contexto
Force Tags        home-assistant    login

*** Test Cases ***
Cenário: Entrar com o Home Assistant conecta sem token de longa duração
    [Tags]    smoke
    Dado que entrei com o Home Assistant
    Então o Home Assistant recebeu o pedido de login do painel
    E a sessão ficou guardada sem token de longa duração
    E o endereço da página não tem mais o código do login
    Quando ligo a luz 1 pelo painel
    Então o Home Assistant recebeu turn_on para light.cozinha
    E a página não tem erros de script

Cenário: Acesso vencido é renovado sozinho ao abrir o painel
    [Tags]    smoke
    Dado que entrei com o Home Assistant
    Quando o acesso do painel vence
    E recarrego a página
    Então vejo a conexão com o Home Assistant em verde
    E o Home Assistant recebeu 1 pedido de renovação
    E a página não tem erros de script

Cenário: Acesso recusado pelo Home Assistant é renovado uma vez e conecta
    Dado que entrei com o Home Assistant
    Quando o Home Assistant deixa de aceitar o acesso atual
    E recarrego a página
    Então vejo a conexão com o Home Assistant em verde
    E o Home Assistant recebeu 1 pedido de renovação
    E a página não tem erros de script

Cenário: Sessão encerrada no Home Assistant volta para o botão de login
    [Tags]    sanity
    Dado que entrei com o Home Assistant
    Quando o usuário encerra a sessão do painel no Home Assistant
    E recarrego a página
    Então vejo a conexão com erro
    E não há sessão guardada
    Quando abro a tela Conexão
    Então vejo o botão Entrar com o Home Assistant
    E a página não tem erros de script

Cenário: Sair encerra a sessão também no Home Assistant
    [Tags]    sanity
    Dado que entrei com o Home Assistant
    Quando abro a tela Conexão
    E toco em Sair
    Então o Home Assistant encerrou a sessão do painel
    E não há sessão guardada
    E vejo o botão Entrar com o Home Assistant

Cenário: Volta de login que o painel não pediu é recusada
    Dado que abri o painel com o endereço do Home Assistant e sem login
    Quando volto do login com um state que o painel não pediu
    Então vejo a conexão com erro
    E o endereço da página não tem mais o código do login
    E não há sessão guardada
    E a página não tem erros de script
