Language: pt-BR

*** Settings ***
Documentation     Funcionalidade: o painel abre e mostra a casa, em modo demonstração.
Resource          ../resources/painel.resource
Suite Setup       Iniciar Ambiente
Suite Teardown    Encerrar Ambiente
Test Setup        Abrir Painel Em Modo Demonstração
Test Teardown     Fechar Contexto
Force Tags        painel    demo

*** Test Cases ***
Cenário: O painel abre com todos os blocos, câmeras e cenas
    [Tags]    smoke
    Dado que abri o painel
    Então vejo 15 blocos de dispositivos
    E vejo 8 câmeras
    E vejo as cenas no rodapé
    E vejo a chamada de demonstração
    E a página não tem erros de script

Cenário: Ligar uma luz atualiza o cartão
    [Tags]    smoke
    Dado que abri o painel
    Quando ligo a luz 2 em Luzes internas
    Então o bloco lights mostra 3/8
    E o cartão de luzes está aceso

Cenário: Desligar tudo apaga as luzes
    Dado que abri o painel
    Quando toco em desligar tudo das luzes
    Então o bloco lights mostra 0/8

Cenário: A cena Boa noite apaga luzes e fecha persianas
    [Tags]    sanity
    Dado que abri o painel
    Quando toco na cena Boa noite
    Então o bloco lights mostra 0/8
    E o bloco blinds mostra 0/3

Cenário: O nome da câmera editado continua depois de recarregar
    [Tags]    sanity
    Dado que abri o painel
    Quando renomeio a câmera 0 para "Portão principal"
    E recarrego a página
    Então a câmera 0 se chama "Portão principal"

Cenário: O interfone mostra a chamada, atende, conta o tempo e encerra
    [Tags]    sanity
    Dado que abri o painel
    Quando atendo a chamada do interfone
    Então vejo o cronômetro da chamada
    E não vejo a chamada de demonstração
    Quando encerro a chamada do interfone
    Então vejo "Sem chamadas" na camada

Cenário: O portão abre e o cartão acompanha
    [Tags]    sanity
    Dado que abri o painel
    Então o bloco gate mostra Fechado
    Quando abro o portão
    Então o bloco gate mostra Aberto

Cenário: Programar o horário da irrigação mostra o resumo
    Dado que abri o painel
    Quando programo a irrigação para dom, seg, qua e sex por 20 minutos
    Então o resumo do horário mostra "Dom, Seg, Qua, Sex" e "20 min"

Cenário: Criar uma cena nova com uma ação e executar
    Dado que abri o painel
    Quando crio a cena Cinema que liga as TVs
    Então o bloco tv mostra 2/2
    E vejo a cena Cinema no rodapé

Cenário: A lista para imprimir mostra as frases e as regras
    Dado que abri o painel
    Quando abro a lista para imprimir
    Então vejo "Alexa, boa noite" na camada
    E vejo "O que a casa faz sozinha" na camada

Cenário: Criar uma regra nova aumenta a lista de regras
    Dado que abri o painel
    Quando abro as regras
    E crio uma regra nova
    Então existem 1 regras a mais
