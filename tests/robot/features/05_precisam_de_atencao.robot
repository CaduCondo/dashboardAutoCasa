Language: pt-BR

*** Settings ***
Documentation     Funcionalidade: achar e recuperar interruptores que se perderam (issue 47).
Resource          ../resources/painel.resource
Suite Setup       Iniciar Ambiente
Suite Teardown    Encerrar Ambiente
Test Teardown     Fechar Contexto
Force Tags        home-assistant    atencao

*** Test Cases ***
Cenário: O bloco mostra quantos precisam de atenção e conta o que cai
    Dado que abri o painel conectado ao Home Assistant
    Então o bloco de atenção mostra 24
    Quando o Home Assistant informa que light.cozinha está unavailable
    Então o bloco de atenção mostra 25
    E a página não tem erros de script

Cenário: Interruptor indisponível é trocado pela entidade nova sugerida
    Dado que abri o painel conectado ao Home Assistant
    E que o Home Assistant tem light.cozinha em unavailable
    Quando abro a tela Precisam de atenção
    Então vejo lights:cozinha como "Indisponível"
    Quando uso a sugestão light.cozinha_2 para lights:cozinha
    Então a entidade guardada de lights:cozinha é light.cozinha_2
    E não vejo lights:cozinha na lista de atenção
    E o bloco de atenção mostra 24

Cenário: Testar pisca o interruptor e volta como estava
    Dado que abri o painel conectado ao Home Assistant
    Quando abro a tela Precisam de atenção
    E peço para ver todos os dispositivos
    E toco em Testar lights:sala_de_estar
    Então vejo o aviso "respondeu"
    E o Home Assistant recebeu 2 chamadas toggle

Cenário: Interruptor que não responde ao teste avisa o usuário
    Dado que abri o painel conectado ao Home Assistant
    E que o Home Assistant tem light.cozinha em unavailable
    Quando abro a tela Precisam de atenção
    E toco em Testar lights:cozinha
    Então vejo o aviso "não respondeu"
    E o Home Assistant recebeu 1 chamadas toggle

Cenário: Recarregar a integração pede ao Home Assistant
    Dado que abri o painel conectado ao Home Assistant
    E que o Home Assistant tem light.cozinha em unavailable
    Quando abro a tela Precisam de atenção
    E toco em Recarregar integração lights:cozinha
    Então o Home Assistant recebeu reload_config_entry para light.cozinha

Cenário: Sem conexão mostra só os sem vínculo e não quebra
    Dado que abri o painel em modo demonstração
    Quando abro a tela Precisam de atenção
    Então vejo lights:area_gourmet como "Sem vínculo"
    E a página não tem erros de script
