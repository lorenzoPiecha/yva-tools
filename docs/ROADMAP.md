# Roteiro priorizado do YVA Tools

## Prioridade 1 — confiabilidade e preservação de dados

- [x] Configurar CI para executar typecheck, testes e build em push e pull request.
- [x] Exportar e importar um backup local completo, incluindo tarefas, cartões de estudo e caderno de bancada.
- [ ] Fazer ensaio manual de restauração: backup antigo, backup completo, arquivo inválido e armazenamento indisponível.
- [ ] Fazer revisão de acessibilidade por teclado e leitor de tela nas rotas principais e formulários.
- [ ] Revisar o tema claro e os tamanhos 320 px, 375 px e desktop nas telas restantes.

## Prioridade 2 — concluir áreas já iniciadas

- [ ] Comparar endpoint, privacidade e consentimento antes de oferecer medição real de velocidade de rede.
- [ ] Definir escopo pequeno para edição de mídia e documentar formatos compatíveis no navegador.
- [ ] Ampliar a biblioteca Web com estados de componentes e geradores CSS pendentes, evitando duplicar ferramentas existentes.
- [ ] Avaliar PWA/offline depois da revisão funcional e responsiva; a implementação segue adiada.
- [ ] Dividir `src/app/App.tsx` em rotas e componentes menores para facilitar manutenção sem alterar a navegação.
- [ ] Unificar estilos CSS que hoje ficam espalhados por vários arquivos grandes e parcialmente minificados.

## Novas ferramentas entregues — 2026-12-10

- [x] Gerador CSS `clamp()` com prévia e controles de tamanhos de fonte e viewport.
- [x] Conversor SRT/WebVTT com ajuste de timestamp, importação local, cópia e download.
- [x] Comparador estrutural JSON que ignora a ordem das chaves e aponta diferenças por caminho.
- [x] Gerador de currículo local, com prévia em uma coluna e impressão para salvar como PDF.

## Próximas ferramentas propostas

| Ferramenta | Benefício | Esforço | Observações |
| --- | --- | --- | --- |
| Validador e gerador de JSON Schema | Confere dados de API e cria schemas iniciais a partir de exemplos. | Médio | Validação offline, informar limites do padrão suportado e evitar executar código externo. |
| Limpador de SVG | Remove metadados desnecessários e reduz arquivos de ícones. | Médio | Preservar `viewBox`; remover scripts, eventos e referências externas perigosas antes de exportar. |
| Analisador de logs | Filtra erros, agrupa níveis e resume datas e frequências. | Médio | Processar arquivos somente localmente e aceitar formatos configuráveis. |
| Diff para CSV | Compara tabelas por uma coluna-chave e destaca linhas alteradas. | Médio | Complementa o comparador por linhas; tratar delimitador, cabeçalho e duplicatas explicitamente. |
| Planejador de breakpoints | Simula pontos de quebra e testa uma página em larguras comuns. | Alto | Só considerar se houver valor além do playground HTML existente; evitar executar conteúdo sem isolamento. |
| Inspetor de codificação de texto | Detecta BOM, quebra de linha e possíveis problemas de UTF-8/Windows-1252; permite converter e baixar. | Baixo | Processamento local; oferecer prévia antes de substituir caracteres ilegíveis. |
| Calculadora de autonomia de bateria | Estima horas de uso a partir de capacidade, tensão, consumo e eficiência. | Baixo | Exibir as unidades e indicar que o resultado é uma estimativa. |
| Organizador de candidaturas | Acompanha vagas, contatos, etapas e datas importantes em um quadro local. | Médio | Exportação/importação em JSON e opção de apagar os dados facilmente. |
| Planejador de revisão espaçada | Agenda revisões de cartões por intervalos e mostra o que vence hoje. | Médio | Reaproveitar os cartões de estudo atuais, sem criar uma segunda biblioteca isolada. |
| Gerador de README | Monta um README de projeto a partir de nome, objetivo, instalação, uso e licença. | Baixo | Prévia Markdown e cópia/download; não enviar conteúdo para serviços externos. |
| Limpador de texto e conversor de caixa | Remove espaços duplicados, normaliza linhas e converte maiúsculas/minúsculas com prévia. | Baixo | Preservar acentos e permitir escolher quais transformações aplicar. |

## Melhorias nas ferramentas recém-entregues — 2026-12-12

- [x] Ligar o gerador de currículo à rota de ferramenta para que a página abra pelo catálogo.
- [x] Aplicar o limite do comparador JSON pelo tamanho real em bytes.
- [x] Limpar resultado e avisos antigos ao carregar outro arquivo de legenda.
- [ ] Adicionar salvamento local opcional do currículo e modelos visuais, com ação clara para apagar os dados.
- [ ] Avaliar exportação do currículo em DOCX mantendo a opção atual de imprimir/salvar como PDF.
- [ ] Ampliar os formatos de metadados que podem ser escritos; hoje a edição de campos está restrita a JPEG.

## Melhorias de produto propostas

- Sincronização opcional entre dispositivos com consentimento explícito e explicação de onde os dados ficam armazenados.
- Importação e exportação por ferramenta, além do backup completo, para mover apenas tarefas, cartões ou registros de bancada.
- Mais revisão visual no tema claro, zoom de 200%, navegação por teclado e textos ampliados.
- Busca com filtros por categoria e por execução local/externa, para tornar o catálogo grande mais fácil de explorar.
- Separar a configuração de rotas e a composição do layout do `App.tsx`, preservando carregamento sob demanda.

## Critério para iniciar um bloco

Escolher uma entrega pequena, indicar limites e riscos na própria ferramenta, adicionar cobertura para a lógica e atualizar `docs/PROGRESS.md` ao concluir. Não iniciar PWA antes de resolver as pendências de revisão acima.
