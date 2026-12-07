Language: pt-BR

*** Settings ***
Documentation     Ponta a ponta em produção com massa própria: o teste cria um interruptor virtual no Home Assistant
...               ("CI Teste Painel ...", um ajudante input_boolean sem aparelho por trás), liga ao painel só no navegador de teste,
...               liga/desliga e confere nos dois lados. No fim apaga o interruptor, passando ou falhando.
...               Nenhuma luz, portão ou aparelho real recebe comando. Precisa de HA_TOKEN (veja docs/CI.md).
Resource          producao.resource
Suite Setup       Preparar A Produção
Suite Teardown    Encerrar A Produção
Test Teardown     Encerrar O Cenário
Force Tags        producao    completo

*** Test Cases ***
Cenário: Ligar pelo painel liga no Home Assistant e a mudança no Home Assistant volta ao painel
    Dado que existe um interruptor de teste desligado no Home Assistant
    E que abri o painel de produção com o interruptor de teste no lugar da luz 1
    Então vejo a conexão com o Home Assistant em verde
    E a luz 1 está desligada no painel
    Quando ligo a luz 1 pelo painel de produção
    Então o interruptor de teste fica ligado no Home Assistant
    Quando o Home Assistant desliga o interruptor de teste
    Então a luz 1 está desligada no painel
    E a página não tem erros de script

Cenário: O interruptor de teste é apagado no fim e não sobra massa
    Dado que existe um interruptor de teste desligado no Home Assistant
    Quando apago a massa do cenário
    Então o interruptor de teste não existe mais no Home Assistant

*** Keywords ***
Preparar A Produção
    Abrir O Navegador De Produção
    Exigir Token De Testes
    Limpar Sobras De Execuções Anteriores

Encerrar A Produção
    Limpar Sobras De Execuções Anteriores
    Close Browser

Encerrar O Cenário
    Apagar A Massa Do Cenário
    Fechar O Painel

Que existe um interruptor de teste desligado no Home Assistant
    ${sufixo}=    Evaluate    __import__('time').strftime('%Y%m%d%H%M%S') + '_' + str(__import__('random').randint(100, 999))
    ${entidade}=    Massa    criar    ${sufixo}
    Set Test Variable    ${MASSA}    ${entidade}
    Set Test Variable    ${MASSA_CRIADA}    ${entidade}
    Log    MASSA: interruptor virtual ${entidade} criado pelo teste (input_boolean, desligado), apagado no fim do cenário
    Wait Until Keyword Succeeds    10s    500ms    Estado Da Massa É    off

Que abri o painel de produção com o interruptor de teste no lugar da luz 1
    ${cfg}=    Evaluate    json.dumps({'url': $HA_URL, 'token': $HA_TOKEN, 'map': {'lights:cozinha': $MASSA}})    modules=json
    Log    MASSA: único vínculo do navegador de teste: lights:cozinha (luz 1) -> ${MASSA}; o tablet não é alterado
    Abrir O Painel De Produção    ${cfg}

Estado Da Massa É
    [Arguments]    ${esperado}
    ${estado}=    Massa    estado    ${MASSA}
    Should Be Equal    ${estado}    ${esperado}

A luz ${n:\d+} está desligada no painel
    Abrir O Bloco De Luzes
    Wait For Condition    Attribute    css=.swb[data-g="lights"][data-i="${n}"]    aria-pressed    ==    false    timeout=10s

Ligo a luz ${n:\d+} pelo painel de produção
    Abrir O Bloco De Luzes
    Click    css=.swb[data-g="lights"][data-i="${n}"]

Abrir O Bloco De Luzes
    ${aberto}=    Get Element Count    css=.swb[data-g="lights"]
    IF    ${aberto} == 0    Click    css=.tile .open[data-g="lights"]

O interruptor de teste fica ligado no Home Assistant
    Wait Until Keyword Succeeds    10s    500ms    Estado Da Massa É    on

O Home Assistant desliga o interruptor de teste
    Massa    mudar    ${MASSA}    off

Apago a massa do cenário
    Apagar A Massa Do Cenário

O interruptor de teste não existe mais no Home Assistant
    ${estado}=    Massa    estado    ${MASSA_CRIADA}
    Should Be Equal    ${estado}    inexistente
