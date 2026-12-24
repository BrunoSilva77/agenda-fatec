// Catálogo de equipamentos que o professor pode pedir junto da aula.
// No modo simulado (API offline) o catálogo vive no localStorage; com a API
// online o backend é a fonte da verdade (ver services/api.js).
const CHAVE = 'agenda-fatec:equipamentos';
const CHAVE_EMAILS = 'agenda-fatec:emails-notificacao';

// Itens padrão — mesmos códigos usados no seed do backend .NET.
const PADRAO = [
  { id: 'carrinho-notebooks', nome: 'Carrinho de notebooks', detalhe: 'Uso compartilhado entre as aulas', exclusivo: true, emailNotificacao1: '', emailNotificacao2: '' },
  { id: 'projetor', nome: 'Projetor multimídia', detalhe: 'Projetor da sala', exclusivo: false, emailNotificacao1: '', emailNotificacao2: '' },
  { id: 'caixa-som', nome: 'Caixa de som', detalhe: 'Áudio para a aula', exclusivo: false, emailNotificacao1: '', emailNotificacao2: '' },
];

export function listarEmailsHistoricoLocal() {
  try {
    const bruto = localStorage.getItem(CHAVE_EMAILS);
    if (!bruto) return [];
    const lista = JSON.parse(bruto);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export function registrarEmailsHistoricoLocal(...emails) {
  const limpos = emails
    .flat()
    .map(e => String(e || '').trim().toLowerCase())
    .filter(Boolean);
  if (!limpos.length) return listarEmailsHistoricoLocal();

  const atual = listarEmailsHistoricoLocal();
  const vistos = new Set();
  const resultado = [];
  for (const e of [...limpos, ...atual]) {
    if (!vistos.has(e)) {
      vistos.add(e);
      resultado.push(e);
    }
  }
  try {
    localStorage.setItem(CHAVE_EMAILS, JSON.stringify(resultado.slice(0, 50)));
  } catch { /* localStorage indisponível */ }
  return resultado;
}

export function normalizarParEmails(email1, email2) {
  let e1 = String(email1 || '').trim().toLowerCase();
  let e2 = String(email2 || '').trim().toLowerCase();
  const valido = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  if (e1 && !valido(e1)) throw new Error(`E-mail de notificação inválido: "${email1.trim()}".`);
  if (e2 && !valido(e2)) throw new Error(`E-mail de notificação inválido: "${email2.trim()}".`);

  if (!e1 && e2) { e1 = e2; e2 = ''; }
  if (e1 && e2 && e1 === e2) e2 = '';

  return { emailNotificacao1: e1 || null, emailNotificacao2: e2 || null };
}

export function listarEquipamentos() {
  try {
    const bruto = localStorage.getItem(CHAVE);
    // Sem chave ainda → catálogo padrão; com chave (mesmo vazia) → respeita o que está salvo.
    if (bruto == null) return PADRAO;
    const lista = JSON.parse(bruto);
    return Array.isArray(lista) ? lista : PADRAO;
  } catch {
    return PADRAO;
  }
}

export function salvarEquipamentos(lista) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(lista));
  } catch {
    // localStorage indisponível (modo privado) — segue só em memória
  }
  return lista;
}

// Gera um id estável a partir do nome (ex: "Mesa digital" → "mesa-digital").
function gerarId(nome) {
  const base = String(nome)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Date.now().toString(36)}`;
}

// Adiciona um item ao catálogo. Devolve a lista atualizada.
export function adicionarEquipamento({ nome, detalhe, exclusivo = false, emailNotificacao1 = '', emailNotificacao2 = '' }) {
  const lista = listarEquipamentos();
  const nomeLimpo = String(nome || '').trim();
  if (!nomeLimpo) return lista;

  const emails = normalizarParEmails(emailNotificacao1, emailNotificacao2);
  let id = gerarId(nomeLimpo);
  while (lista.some((e) => e.id === id)) id = `${id}-${Date.now().toString(36)}`;

  const novo = {
    id,
    nome: nomeLimpo,
    detalhe: String(detalhe || '').trim() || 'Cadastrado pela Coordenação',
    exclusivo: Boolean(exclusivo),
    emailNotificacao1: emails.emailNotificacao1 || '',
    emailNotificacao2: emails.emailNotificacao2 || '',
  };
  registrarEmailsHistoricoLocal(emails.emailNotificacao1, emails.emailNotificacao2);
  return salvarEquipamentos([...lista, novo]);
}

// Atualiza um item do catálogo. Devolve o item atualizado.
export function atualizarEquipamentoLocal(id, { nome, detalhe, exclusivo = false, emailNotificacao1 = '', emailNotificacao2 = '' }) {
  const lista = listarEquipamentos();
  const nomeLimpo = String(nome || '').trim();
  if (!nomeLimpo) throw new Error('Informe o nome do equipamento.');

  const emails = normalizarParEmails(emailNotificacao1, emailNotificacao2);
  let atualizado = null;
  const novaLista = lista.map((item) => {
    if (item.id !== id) return item;
    atualizado = {
      ...item,
      nome: nomeLimpo,
      detalhe: String(detalhe || '').trim(),
      exclusivo: Boolean(exclusivo),
      emailNotificacao1: emails.emailNotificacao1 || '',
      emailNotificacao2: emails.emailNotificacao2 || '',
    };
    return atualizado;
  });

  if (!atualizado) throw new Error(`Equipamento "${id}" não encontrado.`);
  registrarEmailsHistoricoLocal(emails.emailNotificacao1, emails.emailNotificacao2);
  salvarEquipamentos(novaLista);
  return atualizado;
}

// Remove um item do catálogo. Devolve a lista atualizada.
export function removerEquipamento(id) {
  return salvarEquipamentos(listarEquipamentos().filter((e) => e.id !== id));
}
