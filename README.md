# ARTEX do Bem — versão standalone defensiva (Render)

Paralelo ao ARTEX ofensivo, **função contrária**: mesma força de análise, virada
para defender os projectos do dono. Interface em português de Angola, responsiva,
chat simples, sem letras chinesas, **sem capacidade ofensiva**.

## O travão (estrutural, no código)

1. **Lista fechada** de projectos do dono — únicos alvos possíveis:
   - TopBid — https://topbid-if7.onrender.com
   - Kito no Gelo — https://kito-no-gelo.onrender.com
   - BITCOIN RUN — https://inaciofirmino456-ux.github.io/bitcoin-run/
2. **Só verificação defensiva**: pedido HTTPS simples, estado online e
   cabeçalhos de segurança (HSTS, CSP, X-Content-Type-Options, X-Frame-Options,
   Referrer-Policy, Permissions-Policy). Sem exploração, sem scan de portas,
   sem força bruta, sem bypass, sem destruição.
3. **Aprovação no chat**: nenhuma verificação corre sem o dono aprovar a
   proposta (id de uso único, válido 5 minutos). Comando exacto à vista.
4. **Recusa automática** de qualquer outro alvo ou ordem ofensiva, com
   explicação e alternativa do bem.
5. **Caixa negra**: registo de ordens, propostas, aprovações, recusas e
   resultados (em memória; reinicia com o serviço).
6. **Sem segredos** no código, sem base de dados, sem dependências externas
   (só Node.js padrão).

## Arrancar localmente

Requisito: Node.js 18 ou superior.

```bash
cd artex-do-bem-render
npm start
# ou: PORT=10000 node server.js
```

Abre http://localhost:10000 e escreve no chat, por exemplo:
«Verifica a segurança do TopBid» → aprova → vês o resultado.

Verificação rápida de saúde:

```bash
curl http://localhost:10000/health
# {"ok":true,"service":"artex-do-bem"}
```

## Publicar no Render

1. Põe esta pasta num repositório GitHub (público ou privado).
2. No Render: **New → Blueprint** e escolhe o repositório — o `render.yaml`
   cria o serviço `artex-do-bem` (plano free, health check em `/health`).
   Em alternativa, **New → Web Service** manual:
   - Runtime: Node
   - Build Command: `true` (sem dependências)
   - Start Command: `node server.js`
3. Não é preciso nenhuma variável de ambiente nem chave. O Render define
   `PORT` automaticamente e o servidor usa-a.
4. No plano free o serviço adormece sem uso; o primeiro acesso pode demorar
   cerca de um minuto a acordar.

## Estrutura

```
server.js            Servidor + travão + verificação defensiva (Node puro)
public/index.html    Interface (chat responsivo em português)
package.json         Scripts e versão do Node
render.yaml          Blueprint do Render
```

## Limites honestos

- A caixa negra vive em memória: perde-se quando o serviço reinicia.
- A verificação lê só estado e cabeçalhos da página inicial de cada projecto;
  não substitui uma auditoria completa ao código.
- Não há autenticação: quem tiver o endereço pode pedir verificações dos três
  projectos do dono (só leitura defensiva) e ver a caixa negra. Se isso
  incomodar, o próximo passo é pôr uma senha de acesso.
