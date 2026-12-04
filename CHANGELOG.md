# Changelog

Todas as novidades do Aura Dev, da mais recente para a mais antiga.
O app mostra a entrada da versão instalada num modal na primeira abertura após instalar ou atualizar.

Formato de cada versão (a regra completa está em `AGENTS.md`):

- `## [x.y.z] - AAAA-MM-DD`, com seções `### Novidades`, `### Melhorias` e `### Correções`.
- Cada item: `- **Título**: descrição curta, do ponto de vista de quem usa.`
- Prints de referência, quando ajudarem: salve em `public/changelog/x.y.z/` e coloque `![descrição](changelog/x.y.z/nome.png)` logo abaixo do item.

## [Não lançado]

### Novidades

### Melhorias

### Correções

## [1.7.0] - 2026-12-04

### Novidades

- **Notebooks do Jupyter com execução, como no Colab e no VS Code**: ao abrir um arquivo .ipynb no IDE ou no CLI, ele abre no editor de células: código com cores e editor completo, células de texto em Markdown, botão de executar em cada célula (Ctrl+Enter executa, Shift+Enter executa e avança), Executar tudo, interromper, reiniciar e limpar saídas. O código roda num Python de verdade, com as variáveis mantidas entre as células, e as saídas (texto, erros, tabelas do pandas, gráficos do matplotlib e imagens) aparecem abaixo da célula e ficam salvas no arquivo. Dá para criar, mover, duplicar, excluir e trocar o tipo das células, com os atalhos do Jupyter (A, B, DD, M, Y), escolher o Python numa lista com a origem de cada um (.venv do projeto, Homebrew, Sistema), criar um ambiente .venv no projeto, instalar ou atualizar o Python pelo próprio app e abrir o arquivo como JSON.

### Melhorias

- **Ícone de atualização com bolinha**: quando há versão nova, o ícone ao lado da sua foto agora é um download com uma bolinha vermelha, no lugar do brilho.
- **Barra lateral fica aberta com o navegador**: ao abrir uma página no app, a barra lateral esquerda não fecha mais sozinha. Ela só recolhe quando você clica no ícone de recolher, e contrai e expande com animação.

### Correções

- **Sem aba de navegador repetida**: abrir de novo o link de um site que já está aberto no app volta para a aba dele, mesmo que você tenha navegado para outra página, em vez de criar uma segunda aba igual.
- **Texto legível nos terminais do tema claro**: no tema claro, textos de cores claras (azul, ciano, cinza esmaecido) quase sumiam sobre o fundo dos terminais do CLI. Agora o app garante contraste suficiente em qualquer texto, inclusive nos terminais coloridos pela cor da IA.

## [1.6.0] - 2026-12-01

### Melhorias

- **Arquivos .tex mostram o PDF de verdade**: com tectonic ou pdflatex instalado, a visualização compila o documento e mostra o PDF exato, sem páginas e textos diferentes do resultado final, e recompila sozinha ao editar.
- **Cor da IA no prompt fixo do terminal**: a faixa com o seu último prompt, no topo do terminal da IA, agora usa a cor da própria IA (azul no Antigravity, laranja no Claude) em vez da cor do app.
- **Maestro remove nós e conexões**: o Maestro do canvas agora consegue excluir nós e desfazer conexões quando você pede para limpar ou simplificar o fluxo. A exclusão sempre pede a sua confirmação, uma única vez mesmo com vários nós.
- **Issues e PRs atualizam sozinhos**: o app confere o GitHub a cada 5 segundos e recarrega as listas assim que um PR ou uma issue muda, sem precisar clicar em atualizar.

### Correções

- **Claude retoma a conversa ao reabrir o app**: o Claude voltava sem contexto depois de reiniciar ou reinstalar o app, porque o app não achava a conversa dele. Agora cada terminal Claude volta retomando a mesma conversa, como o Antigravity. O terminal do Claude também deixou de virar Antigravity quando o assunto da conversa citava essa IA.

### Novidades

- **Navegador dentro do app**: a página tem cantos arredondados, como o resto do app. ao clicar no ícone de link de um servidor local no topo, um popup pergunta se você quer abrir no navegador padrão ou no app. No app, a página abre numa aba com o nome dela, ao lado das abas do CLI e do editor do IDE, com voltar, avançar, recarregar e endereço.
- **IA ao selecionar código**: ao selecionar um trecho no editor do IDE ou no visualizador do CLI, aparece um popup com a IA escolhida, atalhos (Explicar, Refatorar, Corrigir bugs, Testes, Comentar, Otimizar) e um mini chat temporário sobre o trecho. Quando a IA devolve código, o botão Aplicar troca a seleção por ele (dá para desfazer com Ctrl+Z) e o Copiar leva para a área de transferência. A conversa some ao fechar e o arquivo só muda se você aplicar.
- **Ícone do site no link do topo**: o ícone de link de cada servidor local, na barra superior, passa a mostrar o ícone do próprio site depois que ele foi aberto numa aba de navegador do app. Enquanto o app não conhece o ícone, continua o de link de sempre.
- **Senhas salvas no navegador do app**: ao fazer login numa página aberta no app, ele pergunta se você quer salvar (ou atualizar) a senha, com as opções Agora não e Nunca neste site. O botão de chave na barra preenche os logins salvos do site, copia a senha ou apaga. As senhas ficam cifradas no cofre do sistema (Keychain no macOS).
- **Simulador de dispositivos no navegador**: o botão de celular na barra do navegador mostra a página como ela aparece em iPhone, Pixel, Galaxy, iPad, notebook e desktop Full HD, com o tamanho de tela, o toque e o navegador do aparelho. Dá para girar entre retrato e paisagem, com moldura do aparelho, tela com os cantos arredondados e botões laterais (ilha dinâmica, furo da câmera, botão home, base do notebook e do monitor), e a página é reduzida sozinha para caber na área. O botão de câmera captura a tela: com um aparelho escolhido, o PNG sai com a moldura inteira (fundo transparente), é salvo e também copiado para a área de transferência.
- **Inspecionar elemento no navegador do CLI**: o botão de seta na barra do navegador identifica os elementos ao passar o mouse, e ao clicar em um abre à direita o painel com o CSS dele. Você edita os valores na hora (arrastando o nome ou o valor para mudar números como px e opacidade, escolhendo cores num seletor e opções em listas), copia uma propriedade, o seletor ou todas as alterações, e desfaz tudo quando quiser. Ao abrir uma página no app, a barra lateral esquerda contrai com animação para dar espaço (e expande ao voltar), e o painel de CSS expande e contrai na direita. As propriedades ficam separadas por categoria. O destaque do elemento some quando o mouse sai da página, e o elemento clicado continua marcado até você escolher outro.
- **Visualizador de SVG**: ao abrir um arquivo .svg no editor do IDE ou do CLI, o olho abre a imagem ao lado do código, com zoom e fundo em xadrez, claro ou escuro. Ela atualiza enquanto você edita.
- **Visualizador de PDF no explorador**: ao clicar em um arquivo .pdf, ele abre num leitor dentro do app, em vez de mostrar o texto bruto do arquivo.
- **IAs conversando entre si no CLI**: no botão "..." da barra dos terminais, o switch Orquestração liga a comunicação entre as IAs abertas. Com ele, cada IA enxerga as outras, pode mandar um prompt para elas, esperar a resposta ou ler a tela delas (comando `aura-term`). A IA aprende o comando por uma regra oculta ao abrir o terminal, sem mensagem no chat. Limpar terminal e Fechar todos os terminais também ficaram nesse menu. Funciona no Mac e no Linux.
- **Ações em massa nos pull requests**: marque os PRs abertos com a caixa de seleção (ou use "Todos") e aprove, solicite alterações ou peça para a IA revisar todos de uma vez. Na revisão com IA, ela analisa um PR por vez, decide entre aprovar ou solicitar alterações e envia a review ao GitHub com o texto dela, com o andamento de cada PR na tela.
- **Visualizador de arquivos .tex**: abra um arquivo LaTeX e clique no olho para ver a prévia ao lado em folhas A4 com a aparência de um documento LaTeX (fonte Computer Modern, texto justificado, seções e equações numeradas, número de página), com zoom e contagem de páginas. Apresentações Beamer (`\documentclass{beamer}`) aparecem como slides no formato da classe (4:3 por padrão) e seguem o tema do documento: Madrid, Berlin, Warsaw, CambridgeUS, Metropolis, o tema padrão e os temas de cores, com barra de título, rodapé, número de slide, blocos, colunas e listas. Se o tectonic ou o pdflatex estiver instalado, a aba PDF compila o documento. O editor também ganhou realce de sintaxe para LaTeX. O botão de código na barra da prévia esconde o editor e deixa só o documento na tela. A prévia segue a página, as margens, a fonte, o espaçamento, a numeração e os títulos do próprio documento (classe, `geometry`, `times`, `setspace`, `fancyhdr`, `titlesec`), expande `\newcommand` e mostra folha de rosto e sumário. O botão "Baixar PDF" salva o documento ou os slides em PDF: o PDF exato do LaTeX quando há compilador instalado, ou a própria prévia em folhas A4 ou slides quando não há.
- **Sites com skills de design**: a IA da aba Sites lê as skills Taste, Web Design Guidelines, Awesome Design MD e Playwright CLI antes de criar ou editar um site, e confere o resultado em capturas. A skill que faltar é instalada sozinha.
- **Recriar um site inteiro a partir de um link**: nas referências da aba Sites, ative "Recriar o site inteiro". A IA lê as páginas do menu, baixa as imagens e monta um site novo com os mesmos textos, dados e mídias, mas com um design totalmente renovado e moderno.
- **Captação de clientes na aba Sites**: a nova barra lateral de ícones tem a seção Captação. Com um clique, a IA procura sites antigos ou mal feitos que mostram WhatsApp, lista os resultados com botão para abrir a conversa e permite recriar o site do negócio com um clique.

## [1.5.0] - 2026-11-25

### Novidades

- **Versão para Windows**: o app abre e funciona no Windows, com terminal em PowerShell, ícone próprio na barra de tarefas e as IAs instaladas detectadas no sistema.
- **Botões da janela no Windows**: minimizar, maximizar e fechar ficam na ponta direita da header, ao lado da sua foto, e o canto esquerdo fica livre. No macOS nada muda.
- **Login da IA no terminal certo**: quando uma IA pede login ou o código de verificação, o app vai para o terminal onde ela foi iniciada, para você colar o código.

### Correções

- **Daily com cards de outra pessoa**: a Daily deixou de mostrar cards de exemplo, e o nome e a foto nos cards são os do usuário logado.
- **Antigravity pedindo login toda hora**: sem login, o app deixa de chamar a CLI em segundo plano e tenta de novo só depois de alguns minutos.

## [1.4.0] - 2026-11-17

### Novidades

- **Revisão de PR com os outros PRs abertos**: o botão "Outros PRs" ao lado de "Revisar com IA" faz a IA considerar os demais PRs abertos do repositório, para avisar quando um problema já foi resolvido em outro. Fica ativado ou desativado conforme sua escolha.
- **Header com abas agrupadas**: IDE, CLI e Sites ficam num único botão com seta; a seta abre um popup para trocar, e um ponto avisa quando uma IA terminou em alguma delas.
- **Brain no estilo Obsidian**: notas em Markdown com `[[links]]`, grafo interativo com cores, curvas e ajustes, backlinks, tags e escopo "Brain" ou "Projeto". Abre num sidesheet que cobre quase toda a tela.
- **Brain com IA**: gerar, ajustar, recriar e limpar o grafo e as notas, conectar nós soltos e sugerir melhorias no contexto do projeto (aceitar ou recusar cada uma), escolhendo a IA e o modelo no próprio botão.
- **Brain sempre em dia**: aviso quando o projeto andou desde a última atualização, notas que citam arquivos que não existem mais e atualização automática opcional.
- **Brain nas CLIs**: um bloco no `CLAUDE.md`, `AGENTS.md` e `GEMINI.md` leva o mapa do projeto para Claude Code, Codex e Gemini no terminal, gastando menos tokens para entender o projeto.
- **Fila de prompts nos Sites**: envie mais prompts enquanto a IA gera; eles acumulam, são enviados quando ela termina e cada um tem um X para sair da fila.
- **Sites com seções sob medida**: a IA deixou de repetir hero, texto, carrossel, cards e preços, e passou a inventar seções para o negócio seguindo o design do hero.
- **Sites com 3D**: cenas Three.js prontas e recriação da experiência 3D de um site de referência.
- **Imagens anexadas**: miniaturas nas mensagens e no campo de envio, e clique para abrir em tela cheia.
- **Brain aceso**: o botão do Brain na header acende enquanto uma IA usa o contexto do projeto.
- **Revisão de PR**: botão "Solicitar review" no alerta de alterações solicitadas.

### Melhorias

- CLI: o cursor do terminal some quando ele não está selecionado e usa a cor da IA em execução (ou a cor de destaque).
- Header: o botão de link e o X seguem a mesma altura dos demais botões.
- Sites: auditoria visual automática (overflow, contraste, texto cortado) antes de entregar, imagens sem perda de qualidade após remover o fundo e tokens de design nas páginas geradas.
- Tooltips próprios no Brain, que aparecem em qualquer lugar da tela e não são cortados.

### Correções

- CLI: a aba CLI não vinha selecionada, e o terminal ficava vazio, ao trocar de projeto.
- CLI: clicar na área de prompt do Claude não aceita mais a sugestão em cinza; só a seta para a direita ou Tab.
- Brain: notas de outro projeto não aparecem mais ao trocar de projeto.

## [1.3.2] - 2026-11-09

### Novidades

- **IA do projeto**: modal e assistente de onboarding (clonar ou abrir pasta) com etapas, pular e sugerir com IA.
- **Retomar conversas**: terminais de IA salvos por projeto e retomados com `/resume` (Claude, Codex, Gemini, Antigravity).
- **Alertas**: contexto da IA cheio e pedidos de review do GitHub, com modal de revisão assistida por IA.
- **Outline, Timeline e Graph**: histórico do Git com ramificações como cards separados na IDE e no CLI.

### Melhorias

- Branches: seletor rápido no estilo VS Code, com criar a partir de e checkout detached.
- Skills: seleção em lote, menu "...", instalação de skills grandes e categorias.
- Daily: sugestões da IA aceitas ou recusadas uma a uma, seleção em lote nos cards e notificação ao gerar cards.
- Histórico do chat por projeto e por IA; seletores de IA seguem as IAs fixadas.
