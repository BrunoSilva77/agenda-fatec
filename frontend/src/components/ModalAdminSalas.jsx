import React, { useState } from 'react';
import { Plus, Pencil, X, ShieldAlert, Save } from 'lucide-react';
import { PALETA_LABS, estiloLab } from './labCores';

const HEX_COR_RE = /^#[0-9a-fA-F]{6}$/;

// Cadastro e edição de sala/laboratório. Restrito à identidade autenticada
// pelo SIGA com perfil de Coordenador/Administrador.
export function ModalAdminSalas({ onClose, onCriarSala, onEditarSala, sala = null, emailsSugeridos = [], usuario }) {
  const ehCoordenador = Number(usuario?.perfil) === 2;
  const ehEdicao = Boolean(sala);
  const corValidaInicial = HEX_COR_RE.test(sala?.cor || '') ? sala.cor : null;

  const [erro, setErro] = useState('');
  const [nome, setNome] = useState(() => sala?.nome || '');
  const [capacidade, setCapacidade] = useState(() => sala?.capacidade ?? 30);
  const [perfil, setPerfil] = useState(() => sala?.perfil || (sala?.compartilhadoEtec ? 'Fatec/ETEC' : 'Fatec'));
  const [cor, setCor] = useState(() => corValidaInicial || PALETA_LABS[(Number(sala?.id) || 1) % PALETA_LABS.length]);
  const [corAlterada, setCorAlterada] = useState(() => !ehEdicao || Boolean(corValidaInicial));
  const [emailNotificacao1, setEmailNotificacao1] = useState(() => sala?.emailNotificacao1 || '');
  const [emailNotificacao2, setEmailNotificacao2] = useState(() => sala?.emailNotificacao2 || '');
  const [salvando, setSalvando] = useState(false);

  const selecionarCor = (novaCor) => {
    setCor(novaCor);
    setCorAlterada(true);
  };

  const corPreview = !corAlterada && ehEdicao && !corValidaInicial
    ? estiloLab(sala).solid
    : cor;

  const preencherEmailSugerido = (email) => {
    const e1 = emailNotificacao1.trim().toLowerCase();
    const e2 = emailNotificacao2.trim().toLowerCase();
    if (e1 === email.toLowerCase() || e2 === email.toLowerCase()) return;
    if (!e1) {
      setEmailNotificacao1(email);
    } else if (!e2) {
      setEmailNotificacao2(email);
    } else {
      setEmailNotificacao2(email);
    }
  };

  const salvarSala = async (e) => {
    e.preventDefault();
    setSalvando(true);
    setErro('');
    const payload = {
      nome: nome.trim(),
      capacidade: Number(capacidade),
      perfil,
      // Preserva a cor institucional fixa (null) ao editar uma sala padrão sem trocar a cor
      cor: (!corAlterada && ehEdicao && !corValidaInicial) ? null : cor,
      // Salas com perfil ETEC ou misto recebem os blocos de horário da ETEC
      compartilhadoEtec: perfil !== 'Fatec',
      emailNotificacao1: emailNotificacao1.trim() || null,
      emailNotificacao2: emailNotificacao2.trim() || null,
    };

    try {
      if (ehEdicao) {
        await onEditarSala(sala.id, payload);
      } else {
        await onCriarSala(payload);
      }
      onClose();
    } catch (falha) {
      setErro(falha.message || 'Não foi possível salvar a sala.');
    } finally {
      setSalvando(false);
    }
  };

  const iconeTitulo = !ehCoordenador
    ? <ShieldAlert size={17} />
    : ehEdicao ? <Pencil size={16} /> : <Plus size={17} />;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-header">
          <h3>{iconeTitulo} {ehEdicao ? 'Editar Sala' : 'Nova Sala'}</h3>
          <button className="modal-close" onClick={onClose} aria-label="Fechar">
            <X size={22} />
          </button>
        </div>

        {!ehCoordenador ? (
          <div className="modal-body">
            <div className="login-error" role="alert">
              Acesso restrito à Coordenação: apenas usuários com perfil de Coordenador/Administrador
              (identidade fornecida pelo SIGA) podem {ehEdicao ? 'editar' : 'cadastrar'} salas.
            </div>
            <div className="modal-footer" style={{ padding: '8px 0 0' }}>
              <button type="button" className="btn-primary" onClick={onClose}>Entendi</button>
            </div>
          </div>
        ) : (
        <form className="modal-body" onSubmit={salvarSala}>
          {erro && <div className="login-error" role="alert">{erro}</div>}

          <label>Nome da sala *</label>
          <input
            required
            maxLength={100}
            autoFocus
            placeholder="Ex: Laboratório 3"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />

          <label>Capacidade *</label>
          <input
            type="number"
            min="1"
            max="200"
            required
            placeholder="Ex: 30"
            value={capacidade}
            onChange={(e) => setCapacidade(e.target.value)}
          />

          <label>Perfil de uso *</label>
          <select value={perfil} onChange={(e) => setPerfil(e.target.value)}>
            <option value="Fatec">Fatec — somente professores Fatec</option>
            <option value="ETEC">ETEC — somente ETEC</option>
            <option value="Fatec/ETEC">Fatec/ETEC — compartilhado</option>
          </select>
          <p className="modal-dica">Só quem tem o perfil compatível consegue reservar a sala.</p>

          <label>E-mails de notificação (opcional — até 2)</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <input
              type="email"
              maxLength={150}
              list="emails-notificacao-sala"
              placeholder="1º e-mail (ex: tecnico@fatec.sp.gov.br)"
              value={emailNotificacao1}
              onChange={(e) => setEmailNotificacao1(e.target.value)}
            />
            <input
              type="email"
              maxLength={150}
              list="emails-notificacao-sala"
              placeholder="2º e-mail (opcional)"
              value={emailNotificacao2}
              onChange={(e) => setEmailNotificacao2(e.target.value)}
            />
          </div>
          <datalist id="emails-notificacao-sala">
            {emailsSugeridos.map((email) => (
              <option key={email} value={email} />
            ))}
          </datalist>
          {emailsSugeridos.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6, alignItems: 'center' }}>
              <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                Recentes:
              </span>
              {emailsSugeridos.slice(0, 5).map((email) => (
                <button
                  key={email}
                  type="button"
                  onClick={() => preencherEmailSugerido(email)}
                  style={{
                    background: '#F1F5F9',
                    border: '1px solid var(--border-light)',
                    borderRadius: 999,
                    padding: '2px 8px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    cursor: 'pointer'
                  }}
                  title="Clique para preencher um dos campos de notificação"
                >
                  {email}
                </button>
              ))}
            </div>
          )}
          <p className="modal-dica">Recebem notificação por e-mail quando esta sala for reservada ou acompanhada de equipamentos.</p>

          <label>Cor da sala *</label>
          <div className="cor-picker">
            <div className="cor-swatches">
              {PALETA_LABS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`cor-swatch ${corAlterada && cor === c ? 'ativa' : ''}`}
                  style={{ background: c }}
                  onClick={() => selecionarCor(c)}
                  aria-label={`Cor ${c}`}
                  title={c}
                />
              ))}
            </div>
            <div className="cor-custom">
              <input type="color" value={cor} onChange={(e) => selecionarCor(e.target.value)} aria-label="Escolher outra cor" />
              <span>ou escolha qualquer outra cor</span>
            </div>
            <div className="cor-preview">
              <span className="mini-chip" style={{ borderColor: corPreview, color: corPreview }}>
                <span className="chip-dot" style={{ background: corPreview }} />
                {nome.trim() || (ehEdicao ? sala.nome : 'Nova sala')}
              </span>
            </div>
          </div>
          <p className="modal-dica">A cor identifica a sala nos chips do filtro e no calendário.</p>

          <div className="modal-footer" style={{ padding: '8px 0 0' }}>
            <button type="button" className="btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn-primary" disabled={salvando}>
              {ehEdicao ? <Save size={15} /> : <Plus size={15} />}
              {salvando
                ? (ehEdicao ? 'Salvando...' : 'Cadastrando...')
                : (ehEdicao ? 'Salvar alterações' : 'Cadastrar sala')}
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
}
