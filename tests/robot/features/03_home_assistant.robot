Language: pt-BR

*** Settings ***
Documentation     Funcionalidade: o painel conversa com o Home Assistant (simulado).
Resource          ../resources/painel.resource
Suite Setup       Iniciar Ambiente
Suite Teardown    Encerrar Ambiente
Test Teardown     Fechar Contexto
Force Tags        home-assistant

*** Test Cases ***
Cenário: Conecta e traz os estados reais sem devolver comandos
    [Tags]    smoke
    Dado que abri o painel conectado ao Home Assistant
    Então vejo a conexão com o Home Assistant em verde
    E o bloco lights mostra 1/8
    E não vejo a chamada de demonstração
    E a câmera 0 usa a imagem do Home Assistant
    E o Home Assistant não recebeu nenhum comando

Cenário: Ligar uma luz no painel manda o comando certo
    [Tags]    smoke
    Dado que abri o painel conectado ao Home Assistant
    Quando ligo a luz 1 pelo painel
    Então o Home Assistant recebeu turn_on para light.cozinha

Cenário: Vínculos salvos no formato antigo continuam valendo
    [Tags]    sanity
    Dado que abri o painel com vínculos salvos no formato antigo
    Então vejo a conexão com o Home Assistant em verde
    Quando ligo a luz 1 pelo painel
    Então o Home Assistant recebeu turn_on para light.cozinha
    Quando fecho a camada
    E abro a tela Conexão
    Então o campo do vínculo lights:cozinha mostra light.cozinha
    E o campo do vínculo gate:portao mostra cover.portao
    E a página não tem erros de script

Cenário: Mudança feita no Home Assistant aparece no painel
    [Tags]    sanity
    Dado que abri o painel conectado ao Home Assistant
    Quando o Home Assistant desliga light.sala_de_estar
    Então o bloco lights mostra 0/8
    Quando o Home Assistant desliga climate.daikin_sala
    Então o bloco ac mostra 0/5
    E o Home Assistant não recebeu nenhum comando

Cenário: Token inválido mostra erro e não derruba o painel
    Dado que abri o painel com token inválido
    Então vejo a conexão com erro
    E o bloco lights mostra 2/8
    E a página não tem erros de script

Cenário: Luz sem vínculo não envia nada ao Home Assistant
    Dado que abri o painel conectado ao Home Assistant
    Quando ligo a luz 2 que não tem vínculo
    E espero 400 milissegundos
    Então o Home Assistant não recebeu nenhum comando

Cenário: Ar-condicionado, persiana, TV e portão geram os serviços corretos
    [Tags]    smoke
    Dado que abri o painel conectado ao Home Assistant
    Quando aumento a temperatura do ar-condicionado 0
    Então o Home Assistant recebeu set_temperature para climate.daikin_sala com temperature 24
    Quando fecho a persiana 0
    Então o Home Assistant recebeu close_cover para cover.persiana_suite_1
    Quando ajusto o volume da TV 0 para 25
    Então o Home Assistant recebeu volume_set para media_player.tv_sala com volume_level 0.5
    Quando peço para abrir o portão
    Então o Home Assistant recebeu open_cover para cover.portao
    Quando o Home Assistant informa que cover.portao está open
    E fecho a camada
    Então o bloco gate mostra Aberto

Cenário: A cena Boa noite apaga no Home Assistant as luzes e a TV vinculadas
    [Tags]    sanity
    Dado que abri o painel conectado ao Home Assistant
    E que o Home Assistant tem light.cozinha em on
    E o bloco lights mostra 2/8
    Quando toco na cena Boa noite
    Então o Home Assistant desligou light.cozinha, light.sala_de_estar e media_player.tv_sala
    E o Home Assistant recebeu close_cover para cover.persiana_suite_1

Cenário: O alimentador e o aspirador enviam botão e início de limpeza
    Dado que abri o painel conectado ao Home Assistant
    Quando toco duas vezes em dar ração
    Então o Home Assistant recebeu 2 chamadas press
    Quando mando o aspirador limpar
    Então o Home Assistant recebeu start para vacuum.aspirador

Cenário: O interfone toca quando o sensor liga e some quando desliga
    [Tags]    sanity
    Dado que abri o painel conectado ao Home Assistant
    Então não vejo a chamada de demonstração
    Quando o Home Assistant informa que binary_sensor.interfone está on
    Então vejo a chamada de demonstração
    Quando o Home Assistant informa que binary_sensor.interfone está off
    Então não vejo a chamada de demonstração

Cenário: Home Assistant fora do ar não gera erro de script
    [Tags]    smoke
    Dado que abri o painel conectado a um Home Assistant fora do ar
    Quando espero 800 milissegundos
    Então a conexão com o Home Assistant não está em verde
    E a página não tem erros de script

Cenário: A tela Conexão guarda vínculos e exporta o YAML da cena
    Dado que abri o painel conectado ao Home Assistant
    Quando abro a tela Conexão
    E vinculo lights:area_gourmet à entidade light.corredor
    Então o vínculo lights:area_gourmet guardado é light.corredor
    Quando exporto para o Home Assistant
    Então o YAML dos scripts tem "painel_boa_noite:"
    E o YAML dos scripts tem "light.sala_de_estar"
    E o YAML das automações tem "sun"

Cenário: Sugerir automaticamente vincula as entidades pelo nome
    Dado que abri o painel conectado sem nenhum vínculo
    Quando abro a tela Conexão
    E peço a sugestão automática de vínculos
    Então o vínculo lights:sala_de_estar foi sugerido como light.sala_de_estar
    E o vínculo lights:cozinha foi sugerido como light.cozinha
