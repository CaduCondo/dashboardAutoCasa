Language: pt-BR

*** Settings ***
Documentation     Teste de fumaça: confere o painel que a casa usa de verdade (somente leitura, não aperta nenhum botão).
...               Uso: BASE_URL=http://ENDERECO-DO-HOME-ASSISTANT/local/painel (ex.: http://homeassistant.local/local/painel) npm run test:fumaca
...               Com EXIGIR_CONEXAO=1 também exige a bolinha de conexão verde (painel já configurado).
Library           Browser
Library           OperatingSystem
Suite Setup       Abrir O Painel De Produção
Suite Teardown    Close Browser
Force Tags        fumaca    producao

*** Variables ***
${BASE_URL}           %{BASE_URL=}
${EXIGIR_CONEXAO}     %{EXIGIR_CONEXAO=}
${CHROMIUM}           %{CHROMIUM_PATH=}

*** Test Cases ***
Cenário: O painel de produção abre com os blocos, as câmeras e sem erros
    Então vejo 15 blocos de dispositivos
    E vejo 8 câmeras
    E a página não tem erros de script

Cenário: A planta 3D de produção desenha a casa
    Quando abro a planta de produção
    Então vejo o desenho 3D de produção

Cenário: O painel de produção está conectado ao Home Assistant
    [Tags]    conexao
    Skip If    '${EXIGIR_CONEXAO}' == ''    Defina EXIGIR_CONEXAO=1 para conferir a conexão.
    Wait For Elements State    css=\#cfgDot.on    attached    timeout=15s

*** Keywords ***
Abrir O Painel De Produção
    Should Not Be Empty    ${BASE_URL}    Informe BASE_URL com o endereço do painel (sem /index.html no fim).
    ${exe}=    Set Variable If    '${CHROMIUM}' == ''    ${NONE}    ${CHROMIUM}
    New Browser    chromium    headless=True    executablePath=${exe}
    ...    args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--no-sandbox"]
    New Context    viewport={"width": 1280, "height": 800}
    New Page    ${BASE_URL}/index.html
    Wait For Elements State    css=.tile >> nth=0    attached    timeout=15s

Vejo ${n:\d+} blocos de dispositivos
    Get Element Count    css=.tile    ==    ${n}

Vejo ${n:\d+} câmeras
    Get Element Count    css=.cam    ==    ${n}

A página não tem erros de script
    ${erros}=    Get Page Errors
    Should Be Empty    ${erros}

Abro a planta de produção
    Go To    ${BASE_URL}/index.html\#planta

Vejo o desenho 3D de produção
    Wait For Elements State    css=\#stage canvas    visible    timeout=15s
