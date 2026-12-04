/* Copie para config.local.js (não vai para o git) e preencha.
   Também dá para preencher tudo pela tela "Conexão" do painel; o que você digitar lá vale mais que este arquivo. */
window.PAINEL_CONFIG = {
  haUrl: 'http://homeassistant.local:8123',
  // Não coloque token aqui: dentro do Home Assistant este arquivo fica público em /local/.
  // O painel ignora 'token' e usa o login do Home Assistant (tela Conexão > Entrar com o Home Assistant).
  entities: {
    // 'grupo:id do dispositivo' (veja os ids em js/core.js): 'entity_id do Home Assistant'
    // Vínculos no formato antigo ('lights:0') ainda funcionam: são convertidos ao abrir o painel.
    // 'lights:sala_de_estar': 'light.sala_de_estar',
    // 'ac:sala_de_estar': 'climate.daikin_sala',
    // 'cam:0': 'camera.portao',
    // 'call:interfone': 'binary_sensor.interfone_tocando',
    // 'gate:portao': 'cover.portao'
  }
};
