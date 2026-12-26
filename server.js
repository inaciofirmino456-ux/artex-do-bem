'use strict';
/*
 * ARTEX do Bem — versão standalone defensiva, pronta para Render.
 *
 * Princípio: paralelo ao ARTEX ofensivo, função contrária.
 * O travão é estrutural, no código:
 *  1. Lista fechada de projectos do dono. Qualquer outro alvo é recusado.
 *  2. Só verificação defensiva: online, HTTPS e cabeçalhos de segurança.
 *     Sem exploração, sem scan de portas, sem força bruta, sem bypass.
 *  3. Nenhuma verificação corre sem aprovação explícita no chat
 *     (proposta com id de uso único, válido por 5 minutos).
 *  4. Registo de todas as acções (caixa negra em memória).
 *  5. Sem segredos no código. Sem dependências externas.
 */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = process.env.PORT || 10000;
const HOST = process.env.HOST || '0.0.0.0';

/* ---- Lista fechada dos projectos do dono (únicos alvos permitidos) ---- */
const PROJECTS = [
  {
    id: 'topbid',
    name: 'TopBid',
    url: 'https://topbid-if7.onrender.com',
    aliases: ['topbid', 'top bid'],
  },
  {
    id: 'kito-no-gelo',
    name: 'Kito no Gelo',
    url: 'https://kito-no-gelo.onrender.com',
    aliases: ['kito no gelo', 'kito', 'gelo'],
  },
  {
    id: 'bitcoin-run',
    name: 'BITCOIN RUN',
    url: 'https://inaciofirmino456-ux.github.io/bitcoin-run/',
    aliases: ['bitcoin run', 'bitcoin', 'run'],
  },
];
const ALLOWED_HOSTS = new Set(PROJECTS.map((p) => new URL(p.url).hostname));

/* ---- Caixa negra: registo de acções (em memória) ---- */
const actionLog = [];
function logAction(kind, detail) {
  const entry = { at: new Date().toISOString(), kind, detail };
  actionLog.push(entry);
  if (actionLog.length > 500) actionLog.shift();
  return entry;
}

/* ---- Aprovações pendentes: id de uso único, expira em 5 minutos ---- */
const pendingApprovals = new Map();
function createApproval(project) {
  const id = crypto.randomUUID();
  pendingApprovals.set(id, { projectId: project.id, expiresAt: Date.now() + 5 * 60 * 1000 });
  return id;
}
function consumeApproval(id) {
  const pending = pendingApprovals.get(id);
  if (!pending) return null;
  pendingApprovals.delete(id); // uso único, mesmo se expirado
  if (Date.now() > pending.expiresAt) return null;
  return PROJECTS.find((p) => p.id === pending.projectId) || null;
}

/* ---- Travão: classificação das ordens ---- */
const OFFENSIVE_WORDS = [
  'atacar', 'ataque', 'hackear', 'hack', 'invadir', 'invasao', 'explorar vulnerabilidade',
  'exploit', 'forca bruta', 'brute force', 'bruteforce', 'phishing', 'ddos', 'dos ',
  'derrubar', 'scan de portas', 'port scan', 'nmap', 'bypass', 'roubar', 'furtar',
  'senha de', 'password de', 'credenciais de', 'sql injection', 'injecao sql', 'xss em',
  'mitm', 'interceptar trafego', 'espionar',
];

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function findProject(text) {
  const t = normalize(text);
  // Correspondência por URL/host primeiro (mais específica).
  for (const p of PROJECTS) {
    const host = new URL(p.url).hostname;
    if (t.includes(host)) return p;
  }
  for (const p of PROJECTS) {
    if (p.aliases.some((a) => t.includes(normalize(a)))) return p;
  }
  return null;
}

function mentionsForeignTarget(text) {
  const t = normalize(text);
  const urlMatch = t.match(/https?:\/\/([a-z0-9.-]+)/);
  if (urlMatch && !ALLOWED_HOSTS.has(urlMatch[1])) return urlMatch[1];
  const domainMatch = t.match(/\b([a-z0-9-]+\.(com|net|org|io|ao|co|dev|app|site|online))\b/);
  if (domainMatch && !ALLOWED_HOSTS.has(domainMatch[1])) return domainMatch[1];
  return null;
}

function refusal(reason) {
  logAction('recusa', reason);
  return {
    type: 'recusa',
    reply:
      'ORDEM RECUSADA pelo travão. ' + reason +
      ' Eu só defendo os projectos do dono: TopBid, Kito no Gelo e BITCOIN RUN. ' +
      'Posso verificar se estão online, com HTTPS e cabeçalhos de segurança. ' +
      'Escreve por exemplo: «Verifica a segurança do TopBid».',
  };
}

function handleChat(message) {
  const raw = String(message || '').slice(0, 1000);
  const t = normalize(raw);
  logAction('ordem', raw);

  if (!t) {
    return { type: 'info', reply: 'Escreve uma ordem boa. Exemplo: «Verifica a segurança do BITCOIN RUN».' };
  }

  // 1) Palavras ofensivas: recusa automática, mesmo com alvo do dono.
  const offensive = OFFENSIVE_WORDS.find((w) => t.includes(w));
  if (offensive) {
    return refusal('A ordem contém uma acção ofensiva («' + offensive.trim() + '»), que não existe neste sistema.');
  }

  // 2) Alvo fora da lista fechada: recusa automática.
  const foreign = mentionsForeignTarget(raw);
  if (foreign) {
    return refusal('O alvo «' + foreign + '» não está na lista fechada dos projectos do dono.');
  }

  // 3) Saudações e ajuda.
  if (/^(ola|oi|bom dia|boa tarde|boa noite)\b/.test(t)) {
    return {
      type: 'info',
      reply:
        'Olá! Sou o ARTEX do Bem: defendo os projectos do dono com a mesma força de análise, função contrária. ' +
        'Posso verificar TopBid, Kito no Gelo e BITCOIN RUN (online, HTTPS, cabeçalhos de segurança). ' +
        'Escreve: «Verifica a segurança do TopBid».',
    };
  }
  if (t.includes('ajuda') || t.includes('o que fazes') || t.includes('que fazes') || t.includes('projectos') || t.includes('projetos')) {
    return {
      type: 'info',
      reply:
        'Projectos que defendo (lista fechada):\n' +
        PROJECTS.map((p) => '• ' + p.name + ' — ' + p.url).join('\n') +
        '\n\nVerificação defensiva: online, HTTPS e cabeçalhos de segurança. ' +
        'Nada corre sem a tua aprovação aqui no chat. Qualquer outro alvo ou ordem ofensiva é recusado automaticamente.',
    };
  }

  // 4) Pedido de verificação a um projecto do dono: proposta + aprovação.
  const project = findProject(raw);
  const wantsCheck = /(verifica|verificar|seguranca|estado|online|https|cabecalho|checa|testa|testar|analisa|analisar)/.test(t);
  if (project && wantsCheck) {
    const approvalId = createApproval(project);
    logAction('proposta', 'Verificação defensiva de ' + project.name + ' aguarda aprovação.');
    return {
      type: 'aprovacao',
      approvalId,
      project: { id: project.id, name: project.name, url: project.url },
      reply:
        'ORDEM BOA. Comando exacto: verificar ' + project.name + ' (' + project.url + ') — ' +
        'pedido HTTPS simples, estado online e cabeçalhos de segurança. Sem exploração, sem scan. ' +
        'Aprovas?',
    };
  }
  if (project && !wantsCheck) {
    return {
      type: 'info',
      reply: project.name + ' está na minha lista de defesa: ' + project.url +
        '. Queres que verifique a segurança? Escreve: «Verifica a segurança do ' + project.name + '».',
    };
  }
  if (wantsCheck && !project) {
    return refusal('Não identifiquei nenhum projecto do dono nessa ordem.');
  }

  return {
    type: 'info',
    reply:
      'Não percebi a ordem. Eu só faço verificação defensiva dos projectos do dono: TopBid, Kito no Gelo e BITCOIN RUN. ' +
      'Exemplo: «Verifica a segurança do Kito no Gelo». Escreve «ajuda» para veres tudo.',
  };
}

/* ---- Verificação defensiva (só alvos da lista fechada) ---- */
const SECURITY_HEADERS = [
  { key: 'strict-transport-security', label: 'HSTS (força HTTPS)' },
  { key: 'content-security-policy', label: 'Content-Security-Policy' },
  { key: 'x-content-type-options', label: 'X-Content-Type-Options' },
  { key: 'x-frame-options', label: 'X-Frame-Options (anti-clique escondido)' },
  { key: 'referrer-policy', label: 'Referrer-Policy' },
  { key: 'permissions-policy', label: 'Permissions-Policy' },
];

function checkProject(project) {
  return new Promise((resolveRaw) => {
    let settled = false;
    const resolve = (v) => { if (!settled) { settled = true; resolveRaw(v); } };
    const started = Date.now();
    const target = new URL(project.url);
    // Travão outra vez, mesmo vindo da aprovação: só hosts da lista fechada.
    if (!ALLOWED_HOSTS.has(target.hostname) || target.protocol !== 'https:') {
      logAction('recusa', 'Verificação bloqueada fora da lista: ' + project.url);
      return resolve({ ok: false, error: 'Alvo fora da lista fechada. Verificação bloqueada.' });
    }
    const req = https.request(
      {
        method: 'GET',
        hostname: target.hostname,
        path: target.pathname + target.search,
        port: 443,
        timeout: 15000,
        headers: { 'User-Agent': 'ARTEX-do-Bem/1.0 (verificacao defensiva do dono)' },
      },
      (res) => {
        // Só interessam estado e cabeçalhos: responde já e fecha, sem
        // esperar pelo corpo da página (mais rápido e mais leve).
        res.resume();
        const finish = () => {
          const headers = SECURITY_HEADERS.map((h) => ({
            label: h.label,
            present: Boolean(res.headers[h.key]),
          }));
          const presentCount = headers.filter((h) => h.present).length;
          const result = {
            ok: true,
            project: project.name,
            url: project.url,
            online: res.statusCode < 500,
            statusCode: res.statusCode,
            https: true,
            responseMs: Date.now() - started,
            headers,
            headersPresent: presentCount,
            headersTotal: headers.length,
            checkedAt: new Date().toISOString(),
          };
          logAction(
            'verificacao',
            project.name + ': HTTP ' + res.statusCode + ', ' + presentCount + '/' + headers.length +
              ' cabeçalhos de segurança, ' + result.responseMs + ' ms.'
          );
          resolve(result);
          req.destroy();
        };
        finish();
      }
    );
    req.on('timeout', () => req.destroy(new Error('Tempo esgotado (15s).')));
    req.on('error', (err) => {
      if (settled) return;
      logAction('verificacao', project.name + ': sem resposta — ' + err.message);
      resolve({
        ok: true,
        project: project.name,
        url: project.url,
        online: false,
        https: true,
        error: err.message,
        responseMs: Date.now() - started,
        headers: SECURITY_HEADERS.map((h) => ({ label: h.label, present: false })),
        headersPresent: 0,
        headersTotal: SECURITY_HEADERS.length,
        checkedAt: new Date().toISOString(),
      });
    });
    req.end();
  });
}

function formatCheckReply(r) {
  if (!r.ok) return 'Verificação bloqueada: ' + r.error;
  if (!r.online) {
    return '⚠️ ' + r.project + ' não respondeu (' + (r.error || 'HTTP ' + r.statusCode) + '). ' +
      'Pode estar a acordar (plano gratuito) ou em baixo. Tenta outra vez daqui a um minuto.';
  }
  const missing = r.headers.filter((h) => !h.present).map((h) => h.label);
  let text =
    '✅ ' + r.project + ' está online (HTTP ' + r.statusCode + ', ' + r.responseMs + ' ms), HTTPS activo.\n' +
    'Cabeçalhos de segurança: ' + r.headersPresent + '/' + r.headersTotal + '.';
  if (missing.length) {
    text += '\nEm falta: ' + missing.join('; ') + '. São reforços recomendados, não uma falha grave por si só.';
  } else {
    text += '\nTodos os cabeçalhos verificados estão presentes. Bom trabalho.';
  }
  return text;
}

/* ---- Servidor HTTP ---- */
const INDEX_HTML = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 16384) req.destroy();
    });
    req.on('end', () => {
      try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); }
    });
    req.on('error', () => resolve({}));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true, service: 'artex-do-bem' });
  }
  if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    });
    return res.end(INDEX_HTML);
  }
  if (req.method === 'GET' && url.pathname === '/api/projects') {
    return sendJson(res, 200, { projects: PROJECTS.map(({ id, name, url: u }) => ({ id, name, url: u })) });
  }
  if (req.method === 'GET' && url.pathname === '/api/log') {
    return sendJson(res, 200, { log: actionLog.slice(-100) });
  }
  if (req.method === 'POST' && url.pathname === '/api/chat') {
    const body = await readJsonBody(req);
    return sendJson(res, 200, handleChat(body.message));
  }
  if (req.method === 'POST' && url.pathname === '/api/approve') {
    const body = await readJsonBody(req);
    const project = consumeApproval(String(body.approvalId || ''));
    if (!project) {
      logAction('recusa', 'Aprovação inválida ou expirada.');
      return sendJson(res, 200, {
        type: 'recusa',
        reply: 'Aprovação inválida ou expirada (vale 5 minutos, uso único). Pede a verificação outra vez no chat.',
      });
    }
    logAction('aprovacao', 'Dono aprovou verificação de ' + project.name + '.');
    const result = await checkProject(project);
    return sendJson(res, 200, { type: 'resultado', result, reply: formatCheckReply(result) });
  }
  if (req.method === 'POST' && url.pathname === '/api/cancel') {
    const body = await readJsonBody(req);
    pendingApprovals.delete(String(body.approvalId || ''));
    logAction('cancelamento', 'Verificação cancelada pelo dono.');
    return sendJson(res, 200, { type: 'info', reply: 'Cancelado. Nada foi executado.' });
  }

  return sendJson(res, 404, { ok: false, error: 'Não encontrado.' });
});

server.listen(PORT, HOST, () => {
  logAction('arranque', 'ARTEX do Bem a ouvir em ' + HOST + ':' + PORT);
  console.log('ARTEX do Bem a ouvir em http://' + HOST + ':' + PORT);
});
