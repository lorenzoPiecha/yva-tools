# Reconstrução 3D de PCB

## Diagnóstico da versão anterior

As linhas abaixo se referem à versão anterior à correção.

- `pcb3dGroq.ts:12–14` converte os retângulos normalizados em mm usando largura e profundidade separadas. `pcb3dGeometry.ts:16–17` mapeia Y da foto para Z da cena e usa Y para a altura. A transformação pressupõe foto alinhada, sem perspectiva.
- `pcb3dComponents.ts:15–24` estima a altura pela menor dimensão do retângulo com um fator genérico e teto de 35 mm. `pcb3dGeometry.ts:75–100` usa caixas em vários encapsulamentos.
- `pcb3dGroq.ts:16` usa a cor fornecida pela IA ou a cor fixa em `pcb3dComponents.ts:8–9`. A foto não era amostrada. `pcb3dRenderer.ts:27–29` aplica iluminação simples. A causa exata da cor de cada peça depende da resposta original da Groq, que não estava disponível.
- `server/groq.mjs:1–10` não oferecia tipos específicos para filme, cerâmico e relé. `pcb3dGroq.ts:8–13` descartava tipos inválidos, sem converter para axial. O colapso observado pode ter ocorrido na classificação.
- `server/groq.mjs:41` e `pcb3dGroq.ts:22–28` limitavam listas a 200 e 150. O cliente também descartava itens por confiança, tamanho e borda de recorte. Sem a resposta original não é possível atribuir os 13 itens a uma causa específica.

## Fluxo atualizado

1. Envie uma foto frontal e ajuste largura e profundidade reais. Para fotos inclinadas, use o alinhamento pelos cantos.
2. Analise com Groq. Por padrão são quatro recortes com sobreposição. Uma resposta inválida pode provocar uma chamada adicional. A análise envia a foto ao serviço e pode consumir créditos.
3. Confira tipo, valor legível, confiança e dimensões. O modo de depuração desenha contornos e medidas na foto. A lista de análise mostra descartes e duplicatas por IoU.
4. Gere os componentes em 3D. A altura estimada vem da tabela `dimensionRules`, em mm, e pode ser alterada manualmente. Ao mudar a escala ou o contorno, a altura estimada é recalculada quando não houve ajuste manual.

A cor base é amostrada no interior do componente. O renderizador WebGL usa iluminação hemisférica, direcional e preenchimento, com brilho especular aproximado. O GLB usa material PBR com rugosidade 0,72. O projeto mantém o renderizador WebGL próprio, sem a classe `MeshStandardMaterial` do Three.js.

Eletrolíticos, axiais, discos, filmes, CIs, conectores, transformadores, indutores e relés têm detalhes específicos. A vista superior é ortográfica. Desfazer, refazer, salvar e abrir JSON, exportar GLB e localizar continuam disponíveis.

## Limitações e verificação

Uma foto superior não mede a altura nem garante o tipo funcional ou o valor. A cor pode incluir cola ou reflexos. Os contornos e as alturas são estimativas e devem ser conferidos.

Foram executados testes locais com respostas simuladas da Groq e a compilação de produção. A análise real da foto de exemplo pela Groq não foi executada porque a revisão automática bloqueou o envio da imagem privada ao serviço externo. As prévias entregues foram feitas com anotações manuais provisórias da foto e não representam uma resposta da IA.
