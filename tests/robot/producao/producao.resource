*** Settings ***
Documentation     Frases dos testes de produção. Regra: nunca mexer em aparelho real nem em dado real.
...               O navegador de teste começa limpo (não usa o login nem os vínculos do tablet).
...               Toda massa é criada pelo próprio teste (tools/ha_massa.js) e apagada no fim, passando ou falhando.
Library           Browser
Library           OperatingSystem
Library           Process

*** Variables ***
${BASE_URL}       %{BASE_URL=}
${HA_URL}         %{HA_URL=}
${HA_TOKEN}       %{HA_TOKEN=}
${CHROMIUM}       %{CHROMIUM_PATH=}
${RAIZ}           ${CURDIR}/../../..
${MASSA}          ${EMPTY}

*** Keywords ***
Abrir O Navegador De Produção
    Should Not Be Empty    ${BASE_URL}    Informe BASE_URL com o endereço do painel (ex.: http://homeassistant.local/local/painel).
    ${ha}=    Evaluate    $HA_URL or re.match(r'^https?://[^/]+', $BASE_URL).group(0)    modules=re
    Set Suite Variable    ${HA_URL}    ${ha}
    ${exe}=    Set Variable If    '${CHROMIUM}' == ''    ${NONE}    ${CHROMIUM}
    New Browser    chromium    headless=True    executablePath=${exe}
    ...    args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--no-sandbox"]

Abrir O Painel De Produção
    [Arguments]    ${config}=${NONE}
    Log    MASSA: painel real em ${BASE_URL}, navegador de teste limpo (sem o login nem os vínculos do tablet)
    New Context    viewport={"width": 1280, "height": 800}
    New Page    ${BASE_URL}/index.html
    Wait For Elements State    css=.tile >> nth=0    attached    timeout=15s
    IF    $config is not None
        LocalStorage Set Item    casa.ha    ${config}
        Reload
        Wait For Elements State    css=.tile >> nth=0    attached    timeout=15s
    END

Fechar O Painel
    ${nome}=    Evaluate    re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', $TEST_NAME.split(':', 1)[-1]).encode('ascii', 'ignore').decode().lower()).strip('-')[:70]    modules=re,unicodedata
    ${arquivo}=    Run Keyword And Ignore Error    Take Screenshot    filename=evidencia-${nome}    fileType=jpeg    quality=70
    IF    '${arquivo}[0]' == 'PASS'    Log    EVIDENCIA: ${arquivo}[1]
    Run Keyword And Ignore Error    Close Context

Exigir Token De Testes
    Skip If    '${HA_TOKEN}' == ''    Sem HA_TOKEN (token do usuário de testes): cenário pulado. Veja docs/CI.md.

Massa
    [Documentation]    Roda tools/ha_massa.js (criar, apagar, limpar, estado, mudar) e devolve o que ele imprimiu.
    [Arguments]    @{args}
    ${r}=    Run Process    node    ${RAIZ}/tools/ha_massa.js    @{args}    env:HA_URL=${HA_URL}    env:HA_TOKEN=${HA_TOKEN}    timeout=30s
    Should Be Equal As Integers    ${r.rc}    0    tools/ha_massa.js ${args}[0] falhou: ${r.stderr}
    RETURN    ${r.stdout.strip()}

Apagar A Massa Do Cenário
    IF    '${MASSA}' != ''
        ${r}=    Run Keyword And Ignore Error    Massa    apagar    ${MASSA}
        Log    Massa apagada: ${r}
        Set Test Variable    ${MASSA}    ${EMPTY}
    END

Limpar Sobras De Execuções Anteriores
    IF    '${HA_TOKEN}' != ''
        ${r}=    Run Keyword And Ignore Error    Massa    limpar
        Log    Limpeza de sobras: ${r}
    END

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

Vejo a conexão com o Home Assistant em verde
    Wait For Elements State    css=\#cfgDot.on    attached    timeout=15s
