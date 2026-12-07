Language: pt-BR

*** Settings ***
Documentation     Funcionalidade: planta 3D da casa com ícones e editor de portas e janelas.
Resource          ../resources/painel.resource
Suite Setup       Iniciar Ambiente
Suite Teardown    Encerrar Ambiente
Test Setup        Abrir Painel Em Modo Demonstração
Test Teardown     Fechar Contexto
Force Tags        planta    demo

*** Test Cases ***
Cenário: A planta 3D desenha a casa e alterna uma luz
    [Tags]    smoke
    Dado que abri a planta 3D
    Então vejo o desenho 3D com pelo menos 40 ícones
    E o ícone lights:area_gourmet está apagado
    Quando toco no ícone lights:area_gourmet
    Então o ícone lights:area_gourmet está aceso
    Quando toco no cômodo 7
    Então vejo "Sala de estar" na camada
    E a página não tem erros de script

Cenário: Adicionar e excluir uma porta no editor do mapa
    [Tags]    sanity
    Dado que abri a planta 3D
    Quando entro no modo Editar mapa em Portas e janelas
    Então existem mais de 20 marcas de portas e janelas
    E guardo quantas marcas de portas e janelas existem
    Quando adiciono uma porta
    E troco a abertura selecionada para janela
    Então a abertura selecionada é uma janela
    Quando excluo a abertura selecionada
    Então vejo as marcas de portas e janelas como antes
    Quando adiciono uma janela
    E recarrego a planta
    E entro no modo Editar mapa em Portas e janelas
    Então vejo uma marca a mais de portas e janelas
    Quando volto ao padrão das portas e janelas
    Então vejo as marcas de portas e janelas como antes
    E a página não tem erros de script

Cenário: Os botões de vista, de paredes e de planta original funcionam
    Dado que abri a planta 3D
    Quando percorro todas as vistas da planta
    Então o botão das paredes oferece "inteiras"
    Quando alterno as paredes entre baixas e inteiras
    Então o botão das paredes oferece "baixas"
    Quando ligo a planta original
    Então a planta original está ligada
    E a página não tem erros de script

Cenário: Arrastar um ícone no modo de edição move e guarda a posição
    [Tags]    sanity
    Dado que abri a planta 3D
    Quando entro no modo Editar mapa
    Então o ícone lights:sala_de_estar nasceu longe do canto da tela
    Quando arrasto o ícone lights:sala_de_estar 90 pixels para a direita
    Então o ícone lights:sala_de_estar se moveu para a direita
    E a posição do ícone lights:sala_de_estar ficou guardada
