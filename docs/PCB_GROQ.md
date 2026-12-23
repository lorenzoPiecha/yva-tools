# Análise de PCB com Groq

Use Node.js 22 ou superior.

Crie uma chave em https://console.groq.com/keys. Copie `.env.example` para `.env.local` na raiz do projeto e preencha `GROQ_API_KEY`. A chave é lida pelo servidor. Reinicie o site após alterar o arquivo.

Para desenvolvimento, execute `npm run dev`. Para servir a compilação localmente, execute `npm run build` e `npm run serve`. O servidor usa a porta 4173 por padrão. `GROQ_VISION_MODEL` permite escolher outro modelo compatível com visão e saída JSON estruturada.

Na ferramenta Reconstrução 3D de PCB, carregue e alinhe a foto, ajuste as dimensões e clique em **Analisar com Groq**. O botão envia a foto e uma cópia com grade para a Groq. A análise detalhada usa quatro recortes sobrepostos e faz quatro chamadas. Desmarque essa opção para analisar a foto inteira em uma chamada. O uso pode consumir créditos.

Confira a identificação e o tipo na lista. Corrija tipos incertos e exclua peças incorretas. Clique em **Gerar 3D dos identificados** para criar os modelos específicos. Itens com tipo Outro permanecem sem volume até serem classificados. A IA estima posições e alturas, que podem ser ajustadas na planta.

Hospedagem apenas de arquivos estáticos não executa a integração. Para publicar, execute um servidor com a rota `/api/pcb/groq` e configure acesso e limites adequados ao seu ambiente. O servidor incluído escuta apenas no computador local por padrão.
