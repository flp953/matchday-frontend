// =====================================================================
// Matchday gérant : inscription par invitation, et page "Inviter un five"
// pour l'administrateur Matchday.
// =====================================================================
(function () {
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(path, opts) {
    const res = await apiFetch(path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(data.error || 'Erreur, réessayez.');
    return data;
  }
  const post = (p, b) => api(p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });

  // ---------------------------------------------------------------
  // Inscription avec un lien d'invitation : /gerant?invite=…
  // ---------------------------------------------------------------
  const invite = new URLSearchParams(location.search).get('invite');
  // Un lien d'invitation ouvre toujours l'écran d'inscription, même si une session existe
  if (invite) localStorage.removeItem('matchday_gerant_session');
  async function ecranInvitation() {
    const carte = document.querySelector('#authGate .auth-card');
    if (!carte) return;
    localStorage.removeItem('matchday_gerant_session');
    document.getElementById('authGate').style.display = '';
    document.getElementById('appContent').style.display = 'none';
    let inv;
    try { inv = await api('/api/gerant?invite=' + encodeURIComponent(invite)); }
    catch (e) {
      carte.innerHTML = `<div class="auth-logo">Match<em>day</em></div><div class="auth-sub">Invitation</div>
        <div class="auth-error" style="display:block">${esc(e.message)}</div>
        <p class="auth-hint"><a href="/gerant">Se connecter</a></p>`;
      return;
    }
    const champ = (id, label, attrs) => `<label class="auth-label" for="${id}">${label}</label><input class="auth-input" id="${id}" ${attrs || ''}>`;
    carte.innerHTML = `<div class="auth-logo">Match<em>day</em></div>
      <div class="auth-sub">${inv.five ? 'Accès gérant · ' + esc(inv.five) : 'Inscrire votre five'}</div>
      <div class="auth-error" id="invErr"></div>
      ${inv.five ? '' : `
        ${champ('inv-five', 'Nom du five', 'placeholder="Five Arena Pigalle" maxlength="60"')}
        ${champ('inv-adresse', 'Adresse complète', 'placeholder="12 rue Exemple, 75018 Paris" maxlength="160"')}
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div>${champ('inv-nb', 'Nombre de terrains', 'type="number" min="1" max="20" value="3"')}</div>
          <div>${champ('inv-pj', 'Prix / joueur / h (€)', 'type="number" min="3" max="60" step="0.5" value="8"')}</div>
        </div>`}
      ${champ('inv-nom', 'Votre prénom', 'maxlength="30" autocomplete="given-name"')}
      ${champ('inv-email', 'Email', 'type="email" autocomplete="email"')}
      ${champ('inv-tel', 'Téléphone', 'type="tel" placeholder="06 12 34 56 78" autocomplete="tel"')}
      ${champ('inv-mdp', 'Mot de passe (8 caractères min.)', 'type="password" autocomplete="new-password"')}
      <button class="auth-btn" id="inv-btn">Créer mon espace gérant</button>
      <p class="auth-hint">Déjà un compte ? <a href="/gerant">Se connecter</a></p>`;
    document.getElementById('inv-btn').onclick = async function () {
      const v = id => (document.getElementById(id) || {}).value || '';
      const err = document.getElementById('invErr');
      err.style.display = 'none';
      this.disabled = true; this.textContent = 'Création…';
      try {
        const r = await post('/api/auth', {
          action: 'registerGerant', invite, email: v('inv-email').trim(), password: v('inv-mdp'), phone: v('inv-tel'), pseudo: v('inv-nom'),
          five: inv.five ? null : { nom: v('inv-five'), adresse: v('inv-adresse'), nb_terrains: v('inv-nb'), prix_joueur: v('inv-pj') }
        });
        setSession(r.user);
        history.replaceState(null, '', '/gerant');
        location.reload();
      } catch (e) {
        err.textContent = e.message; err.style.display = 'block';
        this.disabled = false; this.textContent = 'Créer mon espace gérant';
      }
    };
  }
  if (invite) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(ecranInvitation, 0));
    else ecranInvitation();
  }

  // ---------------------------------------------------------------
  // Page "Inviter un five" (visible seulement pour l'administrateur)
  // ---------------------------------------------------------------
  async function installerAdmin() {
    if (invite || document.getElementById('nav-inviter')) return;
    let moi;
    try { moi = await api('/api/gerant?moi=1'); } catch { return; }
    if (!moi.admin) return;
    const nav = document.getElementById('nav-terrains');
    if (!nav) return;
    nav.insertAdjacentHTML('afterend', `<button class="nav-item" id="nav-inviter" onclick="showPage('inviter', this)">
      <span class="nav-icon"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor"><circle cx="8" cy="7" r="3"/><path d="M3 16c0-2.8 2.2-5 5-5s5 2.2 5 5M15 6v5M12.5 8.5h5"/></svg></span>Inviter un five</button>`);
    const ref = document.getElementById('page-terrains');
    ref.insertAdjacentHTML('afterend', `<div class="page" id="page-inviter">
      <div class="topbar"><div><div class="page-label">Administration</div><div class="page-title">Inviter <em>un five</em></div></div></div>
      <div class="content-area" id="inviter-zone"></div></div>`);
    rendreInviter();
  }
  function rendreInviter(lien) {
    const z = document.getElementById('inviter-zone');
    const opts = Array.from(document.querySelectorAll('#five-select option')).map(o => o.value).filter(Boolean);
    z.innerHTML = `<div style="max-width:640px;font-family:'Barlow',sans-serif">
      <p style="font-size:14px;line-height:1.6;color:var(--muted);margin-bottom:18px">Créez un lien et envoyez-le au gérant (SMS, WhatsApp, email). Il crée son compte lui-même, avec son mot de passe. Le lien est valable 14 jours.</p>
      <div style="background:var(--paper2);border:1px solid var(--line-heavy);padding:20px;border-radius:8px">
        <label style="font-size:13px;font-weight:600;display:block;margin-bottom:6px">Pour quel five ?</label>
        <select id="inv-cible" class="filter-select" style="width:100%;padding:10px 12px;margin-bottom:14px">
          <option value="">Un nouveau five (le gérant renseigne nom, adresse, terrains, prix)</option>
          ${opts.map(o => `<option value="${esc(o)}">Accès à « ${esc(o)} » (five déjà inscrit)</option>`).join('')}
        </select>
        <button class="btn btn-lime" id="inv-creer">Créer le lien</button>
        ${lien ? `<div style="margin-top:18px"><label style="font-size:13px;font-weight:600;display:block;margin-bottom:6px">Lien à envoyer</label>
          <div style="display:flex;gap:8px"><input id="inv-lien" class="filter-select" style="flex:1;padding:10px 12px;font-family:'DM Mono',monospace;font-size:12px" readonly value="${esc(lien)}">
          <button class="btn btn-outline" id="inv-copier">Copier</button></div></div>` : ''}
      </div></div>`;
    document.getElementById('inv-creer').onclick = async function () {
      this.disabled = true;
      try { const r = await post('/api/gerant', { action: 'inviter', five: document.getElementById('inv-cible').value || null }); rendreInviter(r.url); }
      catch (e) { showToast(e.message); this.disabled = false; }
    };
    const c = document.getElementById('inv-copier');
    if (c) c.onclick = async () => {
      const i = document.getElementById('inv-lien');
      try { await navigator.clipboard.writeText(i.value); } catch { i.select(); document.execCommand('copy'); }
      showToast('LIEN COPIÉ');
    };
  }
  const ancienShowApp = window.showApp;
  if (typeof ancienShowApp === 'function') {
    window.showApp = async function () {
      const r = await ancienShowApp.apply(this, arguments);
      installerAdmin();
      return r;
    };
  }
})();
