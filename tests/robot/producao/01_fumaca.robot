Language: pt-BR

*** Settings ***
Documentation     Fumaça de produção: confere o painel que a casa usa de verdade. SOMENTE LEITURA: não aperta nenhum botão
...               e não cria nada. Uso: BASE_URL=http://homeassistant.local/local/painel npm run test:fumaca
...               Com HA_TOKEN (token do usuário de testes) também confere a conexão com o Home Assistant real, sem vínculos.
Resource          producao.resource
Suite Setup       Abrir O Navegador De Produção
Suite Teardown    Close Browser
Test Teardown     Fechar O Painel
Force Tags        producao    smoke

*** Test Cases ***
Cenário: O painel de produção abre com os blocos, as câmeras e sem erros
    Dado que abri o painel de produção
    Então vejo 15 blocos de dispositivos
    E vejo 8 câmeras
    E a página não tem erros de script

Cenário: A planta 3D de produção desenha a casa
    Dado que abri o painel de produção
    Quando abro a planta de produção
    Então vejo o desenho 3D de produção

Cenário: O painel de produção conecta ao Home Assistant real sem mandar comandos
    [Tags]    conexao
    Exigir Token De Testes
    Dado que abri o painel de produção conectado sem nenhum vínculo
    Então vejo a conexão com o Home Assistant em verde
    E a página não tem erros de script

*** Keywords ***
Que abri o painel de produção
    Abrir O Painel De Produção

Que abri o painel de produção conectado sem nenhum vínculo
    [Documentation]    Sem vínculos o painel não tem como mandar comando a nenhum aparelho: só lê os estados.
    ${cfg}=    Evaluate    json.dumps({'url': $HA_URL, 'token': $HA_TOKEN, 'map': {}})    modules=json
    Log    MASSA: usuário de testes do Home Assistant (token em HA_TOKEN), zero vínculos (nenhum aparelho pode receber comando)
    Abrir O Painel De Produção    ${cfg}
