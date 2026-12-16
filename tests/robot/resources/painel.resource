*** Settings ***
Documentation     Palavras-chave em português para os cenários BDD do painel.
...               Cada cenário usa Dado / Quando / Então / E (idioma pt-BR do Robot Framework).
Library           Browser
Library           String
Library           Collections
Library           ../libs/PainelLib.py    WITH NAME    Painel

*** Variables ***
${CHROMIUM}       %{CHROMIUM_PATH=}
${BASE}           ${EMPTY}
${HA_URL}         ${EMPTY}
${HA_CONTROLE}    ${EMPTY}
${TOKEN_CERTO}    TESTTOKEN
&{VINCULOS}       lights:sala_de_estar=light.sala_de_estar    lights:cozinha=light.cozinha    blinds:suite_1=cover.persiana_suite_1    ac:sala_de_estar=climate.daikin_sala
...               tv:sala=media_player.tv_sala    gate:portao=cover.portao    call:interfone=binary_sensor.interfone    irrig:jardim_frente=switch.irrigacao_frente
...               pet:alimentador=button.racao    pet:aspirador=vacuum.aspirador    cam:0=camera.portao
# Formato usado até a versão 1.0 (posição na lista). O painel tem que continuar entendendo.
&{VINCULOS_ANTIGOS}    lights:0=light.sala_de_estar    lights:1=light.cozinha    ac:0=climate.daikin_sala    gate:0=cover.portao

&{SEM_VINCULOS}

*** Keywords ***
# ---------- ambiente ----------
Iniciar Ambiente
    ${BASE}=    Painel.Iniciar Servidor Do Painel
    ${mock}=    Painel.Iniciar Home Assistant Falso
    Set Suite Variable    ${BASE}
    Set Suite Variable    ${HA_URL}    ${mock}[ha]
    Set Suite Variable    ${HA_CONTROLE}    ${mock}[control]
    ${exe}=    Set Variable If    '${CHROMIUM}' == ''    ${NONE}    ${CHROMIUM}
    New Browser    chromium    headless=True    executablePath=${exe}
    ...    args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--no-sandbox"]

Encerrar Ambiente
    Close Browser
    Painel.Parar Tudo

Abrir Painel Em Modo Demonstração
    New Context    viewport={"width": 1280, "height": 800}
    New Page    ${BASE}/index.html
    Wait For Elements State    css=.tile >> nth=0    attached

Abrir Painel Conectado Ao Home Assistant
    [Arguments]    ${token}=${TOKEN_CERTO}    ${vinculos}=${VINCULOS}    ${url}=${HA_URL}
    Painel.Limpar Chamadas
    New Context    viewport={"width": 1280, "height": 800}
    New Page    ${BASE}/index.html
    ${cfg}=    Evaluate    json.dumps({'url': $url, 'token': $token, 'map': $vinculos})    json
    LocalStorage Set Item    casa.ha    ${cfg}
    Reload
    Wait For Elements State    css=.tile >> nth=0    attached

Fechar Contexto
    Close Context

# ---------- ações genéricas ----------
Abrir O Bloco
    [Arguments]    ${grupo}
    Click    css=.tile .open[data-g="${grupo}"]

Fechar A Camada
    Click    id=lx

Texto Grande Do Bloco
    [Arguments]    ${grupo}
    ${t}=    Get Text    css=.tile .open[data-g="${grupo}"] .big
    RETURN    ${t}

Esperar O Bloco Mostrar
    [Arguments]    ${grupo}    ${texto}
    Wait For Condition    Text    css=.tile .open[data-g="${grupo}"] .big    ==    ${texto}    timeout=5s

# ---------- Dado ----------
Que abri o painel
    Get Element Count    css=.tile    >    0

Que abri o painel em modo demonstração
    Abrir Painel Em Modo Demonstração

Que abri a planta 3D
    Go To    ${BASE}/index.html\#planta
    Wait For Elements State    css=\#stage canvas    visible    timeout=15s
    Sleep    1s

Que abri o painel conectado ao Home Assistant
    Abrir Painel Conectado Ao Home Assistant
    Wait For Elements State    css=\#cfgDot.on    attached    timeout=10s

Que abri o painel com token inválido
    Abrir Painel Conectado Ao Home Assistant    token=ERRADO
    Wait For Elements State    css=\#cfgDot.error    attached    timeout=10s

# ---------- Quando ----------
Ligo a luz ${n:\d+} em Luzes internas
    Abrir O Bloco    lights
    Click    css=.swb[data-g="lights"][data-i="${n}"]
    Fechar A Camada

Toco em desligar tudo das luzes
    Click    css=.master[data-m="lights"]

Toco na cena ${nome}
    Click    css=.scn[data-a="srun"]:has-text("${nome}")

Renomeio a câmera ${n:\d+} para "${nome}"
    Click    css=.cam[data-c="${n}"]
    Fill Text    css=input[data-a="cname"]    ${nome}
    Fechar A Camada

Recarrego a página
    Reload
    Wait For Elements State    css=.tile >> nth=0    attached

Toco no ícone ${ref}
    Click With Options    css=[data-mk="${ref}"]    force=True

Entro no modo Editar mapa em Portas e janelas
    Click    css=[data-pt="edit"]
    Click    css=[data-pt="em:ops"]

Adiciono uma porta
    Click    css=[data-op="add:p"]

Excluo a abertura selecionada
    Click    css=[data-op="del"]

Ligo a luz ${n:\d+} pelo painel
    Abrir O Bloco    lights
    Click    css=.swb[data-g="lights"][data-i="${n}"]

O Home Assistant desliga ${entidade}
    Painel.Mudar Estado No Home Assistant    ${entidade}    off

# ---------- Então ----------
Vejo ${n:\d+} blocos de dispositivos
    Get Element Count    css=.tile    ==    ${n}

Vejo ${n:\d+} câmeras
    Get Element Count    css=.cam    ==    ${n}

Vejo as cenas no rodapé
    Get Element Count    css=.scn[data-a="srun"]    >=    5

A página não tem erros de script
    ${erros}=    Get Page Errors
    Should Be Empty    ${erros}

O bloco ${grupo} mostra ${texto}
    Esperar O Bloco Mostrar    ${grupo}    ${texto}

A câmera ${n:\d+} se chama "${nome}"
    Get Text    css=.cam[data-c="${n}"] .name    ==    ${nome}

Vejo o desenho 3D com pelo menos ${n:\d+} ícones
    Get Element Count    css=\#stage .mk    >=    ${n}

O ícone ${ref} está aceso
    Wait For Condition    Classes    css=[data-mk="${ref}"]    contains    on    timeout=3s

O ícone ${ref} está apagado
    ${classes}=    Get Classes    css=[data-mk="${ref}"]
    Should Not Contain    ${classes}    on

Vejo ${n:\d+} marcas de portas e janelas
    Get Element Count    css=.op    ==    ${n}

Existem mais de ${n:\d+} marcas de portas e janelas
    Get Element Count    css=.op    >    ${n}

Vejo a conexão com o Home Assistant em verde
    Wait For Elements State    css=\#cfgDot.on    attached    timeout=10s

Vejo a conexão com erro
    Wait For Elements State    css=\#cfgDot.error    attached    timeout=10s

O Home Assistant recebeu ${servico} para ${entidade}
    ${c}=    Painel.Aguardar Chamada    ${servico}    ${entidade}
    Log    ${c}

O Home Assistant não recebeu nenhum comando
    ${chamadas}=    Painel.Chamadas Recebidas
    Should Be Empty    ${chamadas}

# ---------- Dado (complementos) ----------
Que o Home Assistant tem ${entidade} em ${estado}
    Painel.Mudar Estado No Home Assistant    ${entidade}    ${estado}

Que abri o painel conectado a um Home Assistant fora do ar
    Abrir Painel Conectado Ao Home Assistant    url=http://127.0.0.1:1

Que abri o painel conectado sem nenhum vínculo
    Abrir Painel Conectado Ao Home Assistant    vinculos=${SEM_VINCULOS}
    Wait For Elements State    css=\#cfgDot.on    attached    timeout=10s

Que abri o painel com vínculos salvos no formato antigo
    Abrir Painel Conectado Ao Home Assistant    vinculos=${VINCULOS_ANTIGOS}

O campo do vínculo ${ref} mostra ${entidade}
    Get Property    css=input[data-ref="${ref}"]    value    ==    ${entidade}

# ---------- Quando (complementos) ----------
Atendo a chamada do interfone
    Click    css=\#banner [data-a="ans"]

Encerro a chamada do interfone
    Click    css=.btn[data-a="end"]

Abro o portão
    Abrir O Bloco    gate
    Click    css=[data-a="gt"][data-v="Aberto"]
    Fechar A Camada

Programo a irrigação para dom, seg, qua e sex por 20 minutos
    Abrir O Bloco    irrig
    Click    css=[data-a="ed"][data-g="irrig"][data-i="0"]
    Click    css=.chip[data-a="sd"][data-v="0"]
    Fill Text    css=input[data-a="sm"]    20

Crio a cena Cinema que liga as TVs
    Click    css=.scn[data-view="scenes"]
    Click    css=[data-a="snew"]
    Fill Text    css=input[data-a="sname"]    Cinema
    Click    css=[data-a="aadd"]
    Select Options By    css=select[data-a="aref"]    value    g:tv
    Select Options By    css=select[data-a="aact"]    value    on
    Click    css=\#lb [data-a="srun"]
    Fechar A Camada

Abro a lista para imprimir
    Click    css=.scn[data-view="print"]

Abro as regras
    Click    css=.tile .open[data-view="rules"]
    ${n}=    Get Element Count    css=\#lb .item
    Set Test Variable    ${REGRAS}    ${n}

Crio uma regra nova
    Click    css=[data-a="rnew"]
    Click    css=[data-a="vrules"]

Percorro todas as vistas da planta
    FOR    ${v}    IN    top    front    right    back    left    persp
        Click    css=[data-pv="${v}"]
        Sleep    80ms
    END

Alterno as paredes entre baixas e inteiras
    Click    css=[data-pt="walls"]

Ligo a planta original
    Click    css=[data-pt="orig"]

Toco no cômodo ${n:\d+}
    Click With Options    css=.rl[data-room="${n}"]    force=True

Guardo quantas marcas de portas e janelas existem
    ${n}=    Get Element Count    css=.op
    Set Test Variable    ${MARCAS}    ${n}

Troco a abertura selecionada para janela
    Click    css=[data-op="t:j"]

Adiciono uma janela
    Click    css=[data-op="add:j"]

Volto ao padrão das portas e janelas
    Click    css=[data-op="reset"]

Recarrego a planta
    Reload
    Wait For Elements State    css=\#stage canvas    visible    timeout=15s

Entro no modo Editar mapa
    Click    css=[data-pt="edit"]

Arrasto o ícone ${ref} 90 pixels para a direita
    ${b}=    Get BoundingBox    css=[data-mk="${ref}"]
    Set Test Variable    ${X_ANTES}    ${b}[x]
    ${cx}=    Evaluate    $b['x'] + $b['width'] / 2
    ${cy}=    Evaluate    $b['y'] + $b['height'] / 2
    Mouse Move    ${cx}    ${cy}
    Mouse Button    down
    Mouse Move    ${{$cx + 90}}    ${{$cy + 40}}    steps=6
    Mouse Button    up

Ligo a luz ${n:\d+} que não tem vínculo
    Abrir O Bloco    lights
    Click    css=.swb[data-g="lights"][data-i="${n}"]

Aumento a temperatura do ar-condicionado 0
    Abrir O Bloco    ac
    Click    css=[data-a="t+"][data-g="ac"][data-i="0"]
    Fechar A Camada

Fecho a persiana 0
    Abrir O Bloco    blinds
    Click    css=[data-a="cv"][data-v="0"][data-g="blinds"][data-i="0"]
    Fechar A Camada

Ajusto o volume da TV 0 para 25
    Abrir O Bloco    tv
    Evaluate JavaScript    css=input[data-a="vol"][data-i="0"]    (e) => { e.value = '25'; e.dispatchEvent(new Event('input', {bubbles: true})); }
    Fechar A Camada

Peço para abrir o portão
    Abrir O Bloco    gate
    Click    css=[data-a="gt"][data-v="Aberto"]

O Home Assistant informa que ${entidade} está ${estado}
    Painel.Mudar Estado No Home Assistant    ${entidade}    ${estado}

Toco duas vezes em dar ração
    Abrir O Bloco    pet
    Click    css=[data-a="feed"]
    Click    css=[data-a="feed"]

Mando o aspirador limpar
    Click    css=[data-a="vac"][data-v="Limpando"]

Abro a tela Conexão
    Click    css=\#cfgBtn

Vinculo lights:area_gourmet à entidade ${entidade}
    Fill Text    css=input[data-ref="lights:area_gourmet"]    ${entidade}

Exporto para o Home Assistant
    Click    css=[data-a="haexp"]

Peço a sugestão automática de vínculos
    Click    css=[data-a="hasug"]

# ---------- Então (complementos) ----------
Vejo a chamada de demonstração
    Wait For Elements State    css=\#banner    visible

Não vejo a chamada de demonstração
    Wait For Elements State    css=\#banner    hidden

Vejo o cronômetro da chamada
    Wait For Elements State    css=\#ctimer    visible

Vejo "${texto}" na camada
    Get Text    css=\#lb    *=    ${texto}

O cartão de luzes está aceso
    Wait For Condition    Classes    css=.tile:has(.open[data-g="lights"])    contains    active    timeout=3s

O resumo do horário mostra "${a}" e "${b}"
    Get Text    css=.item .schline span >> nth=0    *=    ${a}
    Get Text    css=.item .schline span >> nth=0    *=    ${b}

Vejo a cena ${nome} no rodapé
    Get Element Count    css=.scn[data-a="srun"]:has-text("${nome}")    ==    1

Existem ${n:\d+} regras a mais
    ${esperado}=    Evaluate    ${REGRAS} + ${n}
    Get Element Count    css=\#lb .item    ==    ${esperado}

O botão das paredes oferece "${texto}"
    Get Text    css=[data-pt="walls"]    *=    ${texto}

A planta original está ligada
    Get Attribute    css=[data-pt="orig"]    aria-pressed    ==    true

A abertura selecionada é uma janela
    Get Element Count    css=.op.sel    ==    1
    Get Classes    css=.op.sel    contains    j

Vejo as marcas de portas e janelas como antes
    Get Element Count    css=.op    ==    ${MARCAS}

Vejo uma marca a mais de portas e janelas
    ${esperado}=    Evaluate    ${MARCAS} + 1
    Get Element Count    css=.op    ==    ${esperado}

O ícone ${ref} se moveu para a direita
    ${b}=    Get BoundingBox    css=[data-mk="${ref}"]
    Should Be True    abs(${b}[x] - ${X_ANTES}) > 30

A posição do ícone ${ref} ficou guardada
    ${cfg}=    LocalStorage Get Item    casa.cfg
    ${pos}=    Evaluate    json.loads($cfg)['pos3']['${ref}']    json
    Length Should Be    ${pos}    2

O ícone ${ref} nasceu longe do canto da tela
    ${b}=    Get BoundingBox    css=[data-mk="${ref}"]
    Should Be True    ${b}[x] > 5

A câmera 0 usa a imagem do Home Assistant
    Get Attribute    css=.cam[data-c="0"] img.feed    src    *=    /api/camera_proxy_stream/camera.portao?token=abc

O Home Assistant recebeu ${servico} para ${entidade} com ${campo} ${valor}
    ${c}=    Painel.Aguardar Chamada    ${servico}    ${entidade}
    Should Be Equal As Numbers    ${c}[data][${campo}]    ${valor}

O Home Assistant recebeu ${n:\d+} chamadas ${servico}
    Painel.Aguardar Quantidade De Chamadas    ${servico}    ${n}

O Home Assistant desligou ${a}, ${b} e ${c}
    Painel.Aguardar Entidades Do Servico    turn_off    ${{[$a, $b, $c]}}

A conexão com o Home Assistant não está em verde
    ${classes}=    Get Classes    css=\#cfgDot
    Should Not Contain    ${classes}    on

O vínculo lights:area_gourmet guardado é ${entidade}
    ${cfg}=    LocalStorage Get Item    casa.ha
    ${v}=    Evaluate    json.loads($cfg)['map']['lights:area_gourmet']    json
    Should Be Equal    ${v}    ${entidade}

O YAML dos scripts tem "${texto}"
    Get Property    css=\#yamlScripts    value    *=    ${texto}

O YAML das automações tem "${texto}"
    Get Property    css=\#yamlAuto    value    *=    ${texto}

O vínculo ${ref} foi sugerido como ${entidade}
    ${cfg}=    LocalStorage Get Item    casa.ha
    ${v}=    Evaluate    json.loads($cfg)['map']['${ref}']    json
    Should Be Equal    ${v}    ${entidade}

Espero ${ms:\d+} milissegundos
    Sleep    ${ms}ms

Fecho a camada
    Fechar A Camada

# ---------- login pelo Home Assistant (issue 41) ----------
Que abri o painel com o endereço do Home Assistant e sem login
    Painel.Limpar Chamadas
    New Context    viewport={"width": 1280, "height": 800}
    New Page    ${BASE}/index.html
    ${cfg}=    Evaluate    json.dumps({'url': $HA_URL, 'map': $VINCULOS})    json
    LocalStorage Set Item    casa.ha    ${cfg}
    Reload
    Wait For Elements State    css=.tile >> nth=0    attached

Que entrei com o Home Assistant
    Que abri o painel com o endereço do Home Assistant e sem login
    Abro a tela Conexão
    Toco em Entrar com o Home Assistant
    Vejo a conexão com o Home Assistant em verde

Toco em Entrar com o Home Assistant
    Click    css=button[data-a="halogin"]

Toco em Sair
    Click    css=button[data-a="hadis"]

O acesso do painel vence
    Painel.Vencer Acessos
    Marcar A Sessão Guardada Como Vencida

O Home Assistant deixa de aceitar o acesso atual
    Painel.Vencer Acessos

O usuário encerra a sessão do painel no Home Assistant
    Painel.Encerrar Sessoes
    Marcar A Sessão Guardada Como Vencida

Marcar A Sessão Guardada Como Vencida
    ${cfg}=    LocalStorage Get Item    casa.ha
    ${novo}=    Evaluate    json.dumps({**json.loads($cfg), 'auth': {**json.loads($cfg)['auth'], 'expires': 0}})    json
    LocalStorage Set Item    casa.ha    ${novo}

Volto do login com um state que o painel não pediu
    Go To    ${BASE}/index.html?code=CODE-falso&state=nao-pedi
    Wait For Elements State    css=.tile >> nth=0    attached

A sessão ficou guardada sem token de longa duração
    ${cfg}=    LocalStorage Get Item    casa.ha
    ${c}=    Evaluate    json.loads($cfg)    json
    Should Be Empty    ${c}[token]
    Should Not Be Empty    ${c}[auth][refresh]

Não há sessão guardada
    ${cfg}=    LocalStorage Get Item    casa.ha
    ${auth}=    Evaluate    json.loads($cfg).get('auth')    json
    Should Be Equal    ${auth}    ${NONE}

O endereço da página não tem mais o código do login
    ${url}=    Get Url
    Should Not Contain    ${url}    code=
    Should Not Contain    ${url}    state=

O Home Assistant recebeu o pedido de login do painel
    ${log}=    Painel.Pedidos De Login
    ${auth}=    Evaluate    [x for x in $log if x['op'] == 'authorize']
    Should Not Be Empty    ${auth}
    Should Be Equal    ${auth}[0][client_id]    ${BASE}/
    Should Be Equal    ${auth}[0][redirect_uri]    ${BASE}/index.html

O Home Assistant recebeu ${n:\d+} pedido de renovação
    ${log}=    Painel.Pedidos De Login
    ${r}=    Evaluate    [x for x in $log if x['op'] == 'token' and x['grant_type'] == 'refresh_token']
    Length Should Be    ${r}    ${n}

O Home Assistant encerrou a sessão do painel
    Wait Until Keyword Succeeds    3s    0.2s    Painel Pediu Para Encerrar

Painel Pediu Para Encerrar
    ${log}=    Painel.Pedidos De Login
    ${r}=    Evaluate    [x for x in $log if x['op'] == 'revoke' and x['token'].startswith('REFRESH-')]
    Should Not Be Empty    ${r}

Vejo o botão Entrar com o Home Assistant
    Wait For Elements State    css=button[data-a="halogin"]    visible    timeout=10s

A tela Conexão diz "${texto}"
    Wait For Elements State    css=\#lb >> text=${texto}    visible    timeout=10s

# ---------- precisam de atenção (issue 47) ----------
Abro a tela Precisam de atenção
    Click    css=.tile .open[data-view="health"]

Peço para ver todos os dispositivos
    Click    css=[data-a="haall"]

O bloco de atenção mostra ${n}
    Wait For Condition    Text    css=.tile .open[data-view="health"] .big    ==    ${n}    timeout=5s

Vejo ${ref} como "${texto}"
    Wait For Condition    Text    css=[data-health="${ref}"]    *=    ${texto}    timeout=5s

Não vejo ${ref} na lista de atenção
    Get Element Count    css=[data-health="${ref}"]    ==    0

Uso a sugestão ${entidade} para ${ref}
    Click    css=[data-a="hause"][data-ref="${ref}"][data-ent="${entidade}"]

Toco em Testar ${ref}
    Click    css=[data-a="hatest"][data-ref="${ref}"]

Toco em Recarregar integração ${ref}
    Click    css=[data-a="hareload"][data-ref="${ref}"]

A entidade guardada de ${ref} é ${entidade}
    ${cfg}=    LocalStorage Get Item    casa.ha
    ${map}=    Evaluate    json.loads($cfg)['map']    json
    Should Be Equal    ${map}[${ref}]    ${entidade}

Vejo o aviso "${texto}"
    Wait For Condition    Text    id=toast    *=    ${texto}    timeout=8s

# ---------- nomes e Alexa (issues 19 e 48) ----------
Abro a tela Nomes e Alexa
    Click    css=.tile .open[data-view="names"]

Renomeio ${ref} para "${nome}"
    Fill Text    css=input[data-a="dname"][data-ref="${ref}"]    ${nome}

Renomeio o cômodo ${n:\d+} para "${nome}"
    Fill Text    css=input[data-a="rname"][data-i="${n}"]    ${nome}

A dica do nome ${ref} diz "${texto}"
    Get Text    css=.item:has(input[data-ref="${ref}"]) .tips    *=    ${texto}

O nome do cômodo ${n:\d+} é "${nome}"
    Get Property    css=input[data-a="rname"][data-i="${n}"]    value    ==    ${nome}

Mando o nome de ${ref} para a Alexa
    Click    css=[data-a="haname"][data-ref="${ref}"]

Mando todos os nomes para a Alexa
    Click    css=[data-a="hanameall"]
