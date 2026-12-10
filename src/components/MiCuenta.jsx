import { avisar, confirmar } from "../lib/dialogos.js";
// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · MiCuenta — perfil, configuración y miembros (Fase 3)
//
// Página unificada que reemplaza la antigua "Configuración" + "Mi cuenta".
// Tiene tabs:
//   - Miembros y permisos: gestión de invitaciones (Pro Familiar)
//   - Configuración: perfil, preferencias, datos, plan
//
// La tab "Configuración" recibe su contenido como prop `configContent`
// (JSX rendereado por App.jsx), porque ese contenido tiene muchas
// dependencias internas (componentes Cd/Bt/In/T, callbacks setU, demo,
// showToast, etc.) que viven en el closure de App.jsx. Mover todo eso
// a este componente requeriría un refactor enorme; render-prop es la
// manera más limpia de mantener la separación de responsabilidades.
//
// Para readers: la tab "Miembros" muestra el listado read-only.
// Para isLegacy (mono-cuenta sin multi-usuario): la tab "Miembros"
// se oculta y la tab activa es "Configuración" por default.
//
// Llama a las RPCs del Fase 3 commit 1 para gestión de miembros:
//   list_account_members, list_pending_invitations,
//   create_invitation, revoke_invitation, remove_member, update_member_role
// ═══════════════════════════════════════════════════════════════════════════

import { useEffect, useState, useCallback } from "react";
import { fetchAuth } from "../lib/apiFetch";

const T = {
  bg: "var(--fp-bg)", bg2: "var(--fp-card)", bg3: "var(--fp-raised)",
  card: "var(--fp-card)",
  border: "rgba(var(--fp-ink),0.06)", borderL: "rgba(var(--fp-ink),0.1)",
  txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", txt3: "var(--fp-txt3)",
  green: "#00c805", greenB: "rgba(0,200,5,0.1)",
  blue: "#3b82f6", blueB: "rgba(59,130,246,0.1)",
  red: "#ff5000", redB: "rgba(255,80,0,0.1)",
  amber: "#f59e0b", amberB: "rgba(245,158,11,0.1)",
  purple: "#3b82f6",
};

const PLAN_LABELS = {
  basic: "Básico",
  pro: "Pro",
  pro_familiar: "Pro Familiar",
  managed: "Gestionado por asesor",
};

const ROLE_LABELS = {
  admin: "Administrador",
  reader: "Solo lectura",
  contador: "Contador",
};

// ── Utilidades ─────────────────────────────────────────────────────────────
const fmtDate = (d) => {
  if (!d) return "";
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleDateString("es-CO", { day: "numeric", month: "short", year: "numeric" });
};

const daysUntil = (d) => {
  if (!d) return 0;
  const dt = typeof d === "string" ? new Date(d) : d;
  return Math.max(0, Math.ceil((dt - new Date()) / 86400000));
};

// ── Componente principal ───────────────────────────────────────────────────
export default function MiCuenta({
  supabase, accountId, role, displayName, plan, maxMembers,
  currentUserId, currentUserName, onChange, isLegacy, configContent, defaultTab,
  subscriptionStatus, graceUntil, pagoUnico, onUpgrade, onDescargarDatos,
}) {
  // Tabs disponibles según contexto
  const showMembersTab = !isLegacy && accountId;
  const tabs = [
    showMembersTab && { id: "miembros", label: "Personas con acceso" },
    configContent && { id: "config", label: "Configuración" },
  ].filter(Boolean);

  // Tab activa: si vienen explícitamente, respetar. Sino, default según contexto.
  const initialTab = defaultTab || (showMembersTab ? "miembros" : "config");
  const [activeTab, setActiveTab] = useState(initialTab);

  // Si no hay tabs (caso edge), no renderizar nada
  if (tabs.length === 0) return null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header con tabs */}
      <div>
        <h2 style={{ fontSize: 22, fontWeight: 700, margin: "0 0 16px" }}>Mi cuenta</h2>
        {tabs.length > 1 && (
          <div style={{
            display: "flex", gap: 4, borderBottom: `1px solid ${T.border}`,
            marginBottom: 4, overflowX: "auto", flexWrap: "wrap",
          }}>
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  background: "transparent",
                  border: "none",
                  borderBottom: `2px solid ${activeTab === tab.id ? T.green : "transparent"}`,
                  color: activeTab === tab.id ? T.txt : T.txt3,
                  padding: "10px 14px",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: activeTab === tab.id ? 700 : 500,
                  transition: "all 0.15s",
                  marginBottom: -1,
                  whiteSpace: "nowrap",
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {role !== "reader" && <TuSuscripcion plan={plan} onUpgrade={onUpgrade} onChange={onChange} />}
      {/* Contenido según tab activa */}
      {activeTab === "miembros" && showMembersTab && (
        <MiembrosTab
          supabase={supabase} accountId={accountId} role={role}
          displayName={displayName} plan={plan} maxMembers={maxMembers}
          currentUserId={currentUserId} currentUserName={currentUserName} onChange={onChange}
          subscriptionStatus={subscriptionStatus} graceUntil={graceUntil} pagoUnico={pagoUnico} onUpgrade={onUpgrade}
        />
      )}
      {activeTab === "config" && configContent && (
        <div>{configContent}</div>
      )}
      <TusDatos onDescargarDatos={onDescargarDatos} esDueno={role !== "reader"} />
    </div>
  );
}

// 5-nov-2026 · Tus datos: llevártelos o borrarlos, sin escribirle a nadie
// (Santiago: "que la info quede disponible"; Ley 1581 de 2012).
function TusDatos({ onDescargarDatos, esDueno }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const [descargando, setDescargando] = useState(false);
  const borrar = async () => {
    setEnviando(true); setError(null);
    try {
      const r = await fetchAuth("/api/borrar-cuenta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ confirmacion: texto }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || "No pudimos borrar tu cuenta."); setEnviando(false); return; }
      try { localStorage.clear(); } catch { /* sin almacenamiento */ }
      window.location.href = "/?cuenta=borrada";
    } catch { setError("Error de red. Intenta de nuevo."); setEnviando(false); }
  };
  return (
    <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: T.txt, marginBottom: 4 }}>Tus datos</div>
      <div style={{ fontSize: 12, color: T.txt2, lineHeight: 1.6, marginBottom: 14 }}>Son tuyos. Puedes descargarlos cuando quieras, también si tu plan está vencido.</div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {onDescargarDatos && (
          <button type="button" disabled={descargando} onClick={async () => { setDescargando(true); try { await onDescargarDatos(); } finally { setDescargando(false); } }}
            style={{ background: T.bg3, color: T.txt, border: `1px solid ${T.border}`, padding: "10px 16px", borderRadius: 10, cursor: "pointer", fontWeight: 600, fontSize: 12 }}>
            {descargando ? "Preparando…" : "Descargar mis datos (Excel + copia completa)"}
          </button>
        )}
        {esDueno && !abierto && (
          <button type="button" onClick={() => setAbierto(true)}
            style={{ background: "transparent", color: T.txt3, border: `1px solid ${T.border}`, padding: "10px 16px", borderRadius: 10, cursor: "pointer", fontWeight: 600, fontSize: 12 }}>
            Borrar mi cuenta
          </button>
        )}
      </div>
      {abierto && (
        <div style={{ marginTop: 14, padding: 14, borderRadius: 10, border: `1px solid ${T.border}`, background: T.bg3, fontSize: 12, color: T.txt2, lineHeight: 1.6 }}>
          <strong style={{ color: T.txt }}>Esto borra tu cuenta y toda tu información para siempre.</strong> Cancelamos cualquier cobro automático y no se puede deshacer. Si compartes la cuenta con otras personas, ellas también pierden el acceso. Te recomendamos descargar tus datos antes.
          <div style={{ marginTop: 10 }}>Escribe <strong style={{ color: T.txt }}>BORRAR</strong> para confirmar:</div>
          <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="BORRAR" style={{ padding: "8px 10px", borderRadius: 8, border: `1px solid ${T.border}`, background: T.card, color: T.txt, fontSize: 13, minWidth: 140 }} />
            <button type="button" disabled={texto.trim().toUpperCase() !== "BORRAR" || enviando} onClick={borrar}
              style={{ background: texto.trim().toUpperCase() === "BORRAR" ? "#ff5000" : T.bg3, color: texto.trim().toUpperCase() === "BORRAR" ? "#fff" : T.txt3, border: "none", padding: "8px 14px", borderRadius: 8, cursor: texto.trim().toUpperCase() === "BORRAR" && !enviando ? "pointer" : "default", fontWeight: 700, fontSize: 12 }}>
              {enviando ? "Borrando…" : "Borrar definitivamente"}
            </button>
            <button type="button" onClick={() => { setAbierto(false); setTexto(""); setError(null); }} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 12 }}>Cancelar</button>
          </div>
          {error && <div style={{ marginTop: 8, color: "#ff5000" }}>{error}</div>}
        </div>
      )}
    </div>
  );
}

// ═══ Tab Miembros ═══════════════════════════════════════════════════════
function MiembrosTab({ supabase, accountId, role, displayName, plan, maxMembers, currentUserId, currentUserName, onChange, subscriptionStatus, graceUntil, pagoUnico, onUpgrade }) {
  const [members, setMembers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [inviteResult, setInviteResult] = useState(null);
  const [inviteContador, setInviteContador] = useState(false);

  const isAdmin = role === "admin";
  // 30-oct-2026: los contadores van aparte y no ocupan cupo (máx. 3).
  const esCont = (x) => x.role === "contador";
  const familia = members.filter((m) => !esCont(m));
  const contadores = members.filter(esCont);
  const invFamilia = invitations.filter((i) => !esCont(i));
  const invContadores = invitations.filter(esCont);
  const totalUsed = familia.length + invFamilia.length;
  const contadoresLibres = Math.max(0, 3 - contadores.length - invContadores.length);
  const slotsLeft = Math.max(0, (maxMembers || 1) - totalUsed);

  // ── Cargar miembros + invitaciones ─────────────────────────────────────
  const loadAll = useCallback(async () => {
    if (!accountId || !supabase) return;
    setLoading(true);
    setError("");
    try {
      const [membersRes, invitationsRes] = await Promise.all([
        supabase.rpc("list_account_members", { p_account_id: accountId }),
        isAdmin
          ? supabase.rpc("list_pending_invitations", { p_account_id: accountId })
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (membersRes.error) throw membersRes.error;
      if (invitationsRes.error) throw invitationsRes.error;
      setMembers(membersRes.data || []);
      setInvitations(invitationsRes.data || []);
    } catch (e) {
      console.error("[MiCuenta] error cargando datos:", e);
      setError(e.message || "No se pudieron cargar los datos de la cuenta");
    } finally {
      setLoading(false);
    }
  }, [accountId, supabase, isAdmin]);

  useEffect(() => { loadAll(); }, [loadAll]);

  // ── Acciones de admin ──────────────────────────────────────────────────
  const handleRemove = async (userId, email) => {
    if (!(await confirmar(`¿Expulsar a ${email} de la cuenta? Va a perder acceso a todos los datos.`, { peligro: true, si: "Expulsar" }))) return;
    try {
      const { error } = await supabase.rpc("remove_member", { p_account_id: accountId, p_user_id: userId });
      if (error) throw error;
      await loadAll();
      onChange?.();
    } catch (e) {
      avisar("No se pudo expulsar al miembro: " + (e.message || "error desconocido"));
    }
  };

  const handleRoleChange = async (userId, currentRole, email) => {
    const newRole = currentRole === "admin" ? "reader" : "admin";
    const verb = newRole === "admin" ? "promover a administrador" : "degradar a solo lectura";
    if (!(await confirmar(`¿${verb.charAt(0).toUpperCase() + verb.slice(1)} a ${email}?`))) return;
    try {
      const { error } = await supabase.rpc("update_member_role", {
        p_account_id: accountId,
        p_user_id: userId,
        p_new_role: newRole,
      });
      if (error) throw error;
      await loadAll();
      onChange?.();
    } catch (e) {
      avisar("No se pudo cambiar el rol: " + (e.message || "error desconocido"));
    }
  };

  const handleRevoke = async (invitationId, email) => {
    if (!(await confirmar(`¿Revocar invitación a ${email}?`, { peligro: true, si: "Revocar" }))) return;
    try {
      const { error } = await supabase.rpc("revoke_invitation", { p_invitation_id: invitationId });
      if (error) throw error;
      await loadAll();
    } catch (e) {
      avisar("No se pudo revocar la invitación: " + (e.message || "error desconocido"));
    }
  };

  if (loading) {
    return <div style={{ padding: 40, textAlign: "center", color: T.txt3 }}>Cargando...</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Header de la cuenta */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 16 }}>
          <div>
            <h3 style={{ fontSize: 18, fontWeight: 700, margin: "0 0 8px", color: T.txt }}>
              {displayName || "Mi cuenta"}
            </h3>
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ background: T.blueB, color: T.blue, padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                Plan {PLAN_LABELS[plan] || plan}
              </span>
              <span style={{ color: T.txt2, fontSize: 13 }}>
                {totalUsed} de {maxMembers || 1} personas</span>
              <span style={{ color: T.txt3, fontSize: 13 }}>
                · {contadores.length} de 3 contadores
              </span>
              {role === "reader" && (
                <span style={{ background: T.amberB, color: T.amber, padding: "3px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600 }}>
                  Vista de solo lectura
                </span>
              )}
            </div>
          </div>
          {isAdmin && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {slotsLeft > 0 ? (
                <button
                  onClick={() => { setInviteContador(false); setShowInvite(true); }}
                  style={{
                    background: T.green, color: "#000", border: "none",
                    padding: "10px 18px", borderRadius: 10, cursor: "pointer",
                    fontWeight: 700, fontSize: 13,
                  }}
                >
                  + Invitar persona
                </button>
              ) : (
                <div style={{ background: T.amberB, color: T.amber, padding: "10px 16px", borderRadius: 10, fontSize: 12, fontWeight: 600 }}>
                  Cuenta llena · sube de plan para invitar más
                </div>
              )}
              {/* Botón Gestionar suscripción — para todos los planes pagos (incluido Básico).
                  El portal de Stripe muestra qué se puede hacer según el estado de la cuenta:
                  si está en trial muestra "Cancel anyway", si pagó muestra cambio de plan, etc.
                  Sesión 4-may-2026: ampliamos de solo pro/pro_familiar a también basico para
                  que no haya users pagos sin acceso a su portal. */}
              {(plan === "pro_familiar" || plan === "pro" || plan === "basico") && (
                <button
                  onClick={async () => {
                    // 5-nov-2026 (Santiago: "me gustan las páginas que le permiten a uno salir
                    // de las suscripciones fácilmente"). Primero se mira cómo paga: Mercado
                    // Pago se cancela aquí mismo en un toque; Stripe abre su portal.
                    const fecha = (iso) => iso ? new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" }) : null;
                    try {
                      const rv = await fetchAuth("/api/mi-suscripcion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "ver" }) });
                      const v = rv.ok ? await rv.json() : {};
                      if (v.via === "pago_unico") {
                        avisar(`Tu plan es de pago único: no hay cobros automáticos que cancelar.${v.hasta ? ` Tienes acceso hasta el ${fecha(v.hasta)}.` : ""} Si no renuevas, tu cuenta queda en modo consulta: ves todos tus datos y para editar renuevas.`);
                        return;
                      }
                      if (v.via === "mercado_pago") {
                        if (v.cancelada) { avisar(`Tu suscripción ya está cancelada. No te vamos a cobrar más.${v.hasta ? ` Tienes acceso hasta el ${fecha(v.hasta)}.` : ""}`); return; }
                        if (!(await confirmar("¿Cancelar tu suscripción de Mercado Pago?\n\nNo te volvemos a cobrar. Sigues con acceso completo 30 días. Después tu cuenta queda en modo consulta: ves todos tus datos y para editar vuelves a pagar.", { peligro: true, si: "Cancelar la suscripción", no: "Volver" }))) return;
                        const rc = await fetchAuth("/api/mi-suscripcion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "cancelar" }) });
                        const c = await rc.json();
                        if (!rc.ok) { avisar(c.error || "No pudimos cancelar. Escríbenos a soporte@finpathia.com."); return; }
                        avisar(`Listo, cancelada. No te vamos a cobrar más.${c.hasta ? ` Tienes acceso completo hasta el ${fecha(c.hasta)}.` : ""}`);
                        onChange && onChange();
                        return;
                      }
                    } catch { /* si falla la consulta, se intenta el portal de Stripe */ }
                    try {
                      const res = await fetchAuth("/.netlify/functions/stripe-customer-portal", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          userId: currentUserId,
                          returnUrl: window.location.href,
                        }),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        if (data.error === "no_stripe_customer") {
                          avisar("No tienes una suscripción activa que cancelar. Si estás en la prueba gratis, no hay nada que hacer: al terminar tu cuenta queda en modo consulta, sin cobros. Dudas: soporte@finpathia.com.");
                        } else if (data.error === "portal_not_configured") {
                          avisar("El portal de Stripe no está configurado todavía. Soporte ya fue notificado.");
                        } else {
                          avisar("Error abriendo portal: " + (data.message || data.error || "desconocido"));
                        }
                        return;
                      }
                      window.location.href = data.url;
                    } catch (e) {
                      avisar("Error de red abriendo portal: " + e.message);
                    }
                  }}
                  style={{
                    background: T.bg3, color: T.txt, border: `1px solid ${T.border}`,
                    padding: "10px 16px", borderRadius: 10, cursor: "pointer",
                    fontWeight: 600, fontSize: 12,
                  }}
                  title="Ver cómo pagas o cancelar en un toque"
                >
                  Gestionar o cancelar suscripción
                </button>
              )}
            </div>
          )}
        </div>

        {/* Banner: subscription cancelada · grace period activo */}
        {/* 5-nov-2026 · Pago único (PSE/Efecty): pagado hasta una fecha, sin cobro automático. */}
        {subscriptionStatus === "canceled" && graceUntil && pagoUnico && (
          <div style={{ marginTop: 16, padding: "12px 14px", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 10, fontSize: 12, color: T.txt2, lineHeight: 1.6 }}>
            <strong style={{ color: T.txt }}>Tu plan {PLAN_LABELS[plan] || plan} está pagado hasta el {new Date(graceUntil).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })}.</strong>{" "}
            Fue un pago único: no hay cobros automáticos. Te avisamos por correo 5 días antes. Si renuevas antes, se suma desde esa fecha.{" "}
            {isAdmin && onUpgrade && (
              <button type="button" onClick={onUpgrade} style={{ background: "none", border: "none", padding: 0, color: T.txt, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 12 }}>Renovar ahora</button>
            )}
          </div>
        )}
        {subscriptionStatus === "canceled" && graceUntil && !pagoUnico && (
          <div style={{
            marginTop: 16,
            padding: "12px 14px",
            background: T.amberB,
            border: `1px solid ${T.amber}`,
            borderRadius: 10,
            fontSize: 12,
            color: T.amber,
            lineHeight: 1.6,
          }}>
            <strong>Tu plan {PLAN_LABELS[plan] || plan} fue cancelado.</strong>{" "}
            Sigues teniendo acceso completo hasta el {new Date(graceUntil).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" })}.
            Después, tu cuenta queda en modo consulta: ves tus datos y para editar vuelves a pagar.{" "}
            {isAdmin && (
              <span>Si fue un error, vuelve a suscribirte desde Planes cuando quieras.</span>
            )}
          </div>
        )}

        {/* Explicación del modelo */}
        <div style={{ marginTop: 16, padding: "12px 14px", background: T.bg3, borderRadius: 10, fontSize: 12, color: T.txt2, lineHeight: 1.6 }}>
          {plan === "pro_familiar" ? (
            <><strong style={{ color: T.txt }}>Plan Pro Familiar:</strong> hasta 10 personas pueden ver y trabajar con los mismos datos. Útil para familia + contador.</>
          ) : plan === "pro" ? (
            <><strong style={{ color: T.txt }}>Tu plan:</strong> hasta 3 personas con la misma información y el mismo acceso, y aparte hasta 3 contadores que solo ven lo tributario, sin poder cambiar nada.</>
          ) : plan === "managed" ? (
            <><strong style={{ color: T.txt }}>Cuenta gestionada por asesor:</strong> tu asesor configuró este espacio.</>
          ) : plan === "basico" ? (
            <><strong style={{ color: T.txt }}>Plan Básico:</strong> 1 usuario por cuenta. Para compartir con familia o contador, sube a Pro.</>
          ) : (
            // 25-jul-2026 (Santiago): esta rama decía "Plan Básico" para
            // CUALQUIER plan que no fuera pro/pro_familiar/managed. Un usuario
            // gratuito veía el badge "Plan free" y debajo "Plan Básico" —
            // dos planes distintos en la misma tarjeta.
            <><strong style={{ color: T.txt }}>Plan gratuito:</strong> 1 usuario por cuenta. Con Pro tienes todo: el motor fiscal, el Asesor IA, los Coaches y hasta 3 personas sobre los mismos datos.</>
          )}
          {onUpgrade && plan !== "pro_familiar" && (
            <div style={{ marginTop: 10 }}>
              <button onClick={onUpgrade} style={{ background: T.gn, color: "#000", border: "none", padding: "8px 18px", borderRadius: 8, cursor: "pointer", fontWeight: 700, fontSize: 12 }}>
                Ver planes y mejorar →
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Error global */}
      {error && (
        <div style={{ background: T.redB, border: `1px solid ${T.red}`, color: T.red, padding: "10px 14px", borderRadius: 10, fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Personas de la cuenta */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>Personas de la cuenta ({familia.length})</div>
          <div style={{ fontSize: 12, color: T.txt3, marginTop: 4 }}>Ven y trabajan con la misma información. «Administrador» puede editar; «Solo lectura» solo mira.</div>
        </div>
        <div>
          {familia.map((m, idx) => (
            <MemberRow
              key={m.user_id}
              member={m}
              isLast={idx === familia.length - 1}
              isAdmin={isAdmin}
              currentUserId={currentUserId}
              onRoleChange={handleRoleChange}
              onRemove={handleRemove}
            />
          ))}
        </div>
      </div>

      {/* Contadores: solo lectura de lo tributario, no ocupan cupo */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: contadores.length ? `1px solid ${T.border}` : "none", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div style={{ minWidth: 0, flex: "1 1 260px" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>Tus contadores ({contadores.length} de 3)</div>
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 4, lineHeight: 1.5 }}>Solo ven, sin poder cambiar nada: declaraciones, ingresos, patrimonio, deudas y los gastos que cuentan para la renta (de las sociedades, todos sus gastos). No ven tus gastos del día a día, metas ni simulaciones. Queda registro de cada vez que entran, y les quitas el acceso cuando quieras.</div>
          </div>
          {isAdmin && (contadoresLibres > 0
            ? <button onClick={() => { setInviteContador(true); setShowInvite(true); }} style={{ background: T.bg3, color: T.txt, border: `1px solid ${T.borderL}`, padding: "9px 14px", borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 12 }}>+ Invitar a mi contador</button>
            : <span style={{ fontSize: 12, color: T.txt3 }}>Ya tienes 3 contadores</span>)}
        </div>
        {contadores.map((m, idx) => (
          <MemberRow key={m.user_id} member={m} isLast={idx === contadores.length - 1} isAdmin={isAdmin} currentUserId={currentUserId} onRoleChange={handleRoleChange} onRemove={handleRemove} />
        ))}
      </div>

      {/* Invitaciones pendientes (solo admin) */}
      {isAdmin && invitations.length > 0 && (
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
          <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.border}` }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>
              Invitaciones pendientes ({invitations.length})
            </div>
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 4 }}>
              Estas personas todavía no aceptaron. Puedes copiarles el link o revocar la invitación.
            </div>
          </div>
          <div>
            {invitations.map((inv, idx) => (
              <InvitationRow
                key={inv.invitation_id}
                invitation={inv}
                isLast={idx === invitations.length - 1}
                onRevoke={handleRevoke}
              />
            ))}
          </div>
        </div>
      )}

      {/* Modal de invitación */}
      {showInvite && (
        <InviteModal
          supabase={supabase}
          accountId={accountId}
          accountName={displayName && !/^mi cuenta$/i.test(displayName.trim()) ? displayName : `la cuenta de ${currentUserName || "tu contacto"}`}
          inviterName={currentUserName}
          onClose={() => { setShowInvite(false); setInviteResult(null); loadAll(); }}
          onSuccess={(result) => setInviteResult(result)}
          inviteResult={inviteResult}
          soloContador={inviteContador}
          renombrarA={(!displayName || /^mi cuenta$/i.test(displayName.trim())) && currentUserName ? `Cuenta de ${currentUserName}` : null}
        />
      )}
    </div>
  );
}

// ═══ Subcomponentes ═══════════════════════════════════════════════════════

function MemberRow({ member, isLast, isAdmin, currentUserId, onRoleChange, onRemove }) {
  const isMe = member.user_id === currentUserId;
  const isOwner = member.is_owner;
  const canModify = isAdmin && !isMe && !isOwner;
  const esContador = member.role === "contador";

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12, padding: "14px 20px",
      borderBottom: isLast ? "none" : `1px solid ${T.border}`,
      flexWrap: "wrap",
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 999, background: T.blueB,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 14, fontWeight: 700, color: T.blue, flexShrink: 0,
      }}>
        {(member.display_name || member.email || "U").charAt(0).toUpperCase()}
      </div>
      <div style={{ flex: "1 1 170px", minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.txt, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          <span>{member.display_name || member.email.split("@")[0]}</span>
          {isMe && <span style={{ fontSize: 11, color: T.txt3, fontWeight: 400 }}>(tú)</span>}
          {isOwner && <span style={{ background: T.greenB, color: T.green, padding: "1px 6px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>OWNER</span>}
        </div>
        <div style={{ fontSize: 12, color: T.txt3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {member.email}
        </div>
      </div>
      <div style={{
        background: member.role === "admin" ? T.greenB : T.bg3,
        color: member.role === "admin" ? T.green : T.txt2,
        padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600,
      }}>
        {ROLE_LABELS[member.role] || member.role}
      </div>
      {canModify && (
        <div style={{ display: "flex", gap: 6 }}>
          {!esContador && <button
            onClick={() => onRoleChange(member.user_id, member.role, member.email)}
            style={{
              background: T.bg3, border: `1px solid ${T.borderL}`,
              color: T.txt2, padding: "5px 10px", borderRadius: 8,
              cursor: "pointer", fontSize: 12, fontWeight: 600,
            }}
            title={member.role === "admin" ? "Bajar a solo lectura" : "Promover a administrador"}
          >
            {member.role === "admin" ? "↓ A reader" : "↑ A admin"}
          </button>}
          <button
            onClick={() => onRemove(member.user_id, member.email)}
            style={{
              background: T.redB, border: `1px solid ${T.red}`,
              color: T.red, padding: "5px 10px", borderRadius: 8,
              cursor: "pointer", fontSize: 12, fontWeight: 600,
            }}
            title="Expulsar miembro"
          >
            Expulsar
          </button>
        </div>
      )}
    </div>
  );
}

function InvitationRow({ invitation, isLast, onRevoke }) {
  const [copied, setCopied] = useState(false);
  const days = daysUntil(invitation.expires_at);

  const copyLink = () => {
    navigator.clipboard?.writeText(invitation.invitation_url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 12, padding: "14px 20px",
      borderBottom: isLast ? "none" : `1px solid ${T.border}`,
      flexWrap: "wrap",
    }}>
      <div style={{
        width: 36, height: 36, borderRadius: 999, background: T.amberB,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 14, color: T.amber, flexShrink: 0,
      }}>
        
      </div>
      <div style={{ flex: "1 1 170px", minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.txt, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {invitation.email}
        </div>
        <div style={{ fontSize: 12, color: T.txt3 }}>
          Rol: {ROLE_LABELS[invitation.role]} · expira en {days} {days === 1 ? "día" : "días"}
        </div>
      </div>
      <button
        onClick={copyLink}
        style={{
          background: copied ? T.greenB : T.bg3,
          border: `1px solid ${copied ? T.green : T.borderL}`,
          color: copied ? T.green : T.txt2,
          padding: "5px 12px", borderRadius: 8,
          cursor: "pointer", fontSize: 12, fontWeight: 600,
        }}
      >
        {copied ? "✓ Copiado" : "Copiar link"}
      </button>
      <button
        onClick={() => onRevoke(invitation.invitation_id, invitation.email)}
        style={{
          background: T.redB, border: `1px solid ${T.red}`,
          color: T.red, padding: "5px 10px", borderRadius: 8,
          cursor: "pointer", fontSize: 12, fontWeight: 600,
        }}
      >
        ✕ Revocar
      </button>
    </div>
  );
}

function InviteModal({ supabase, accountId, accountName, inviterName, onClose, onSuccess, inviteResult, soloContador = false, renombrarA = null }) {
  const [email, setEmail] = useState("");
  const [memberRole, setMemberRole] = useState(soloContador ? "contador" : "reader");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [copied, setCopied] = useState(false);
  // Fase 3 commit 4: estado del envío automático del email vía Resend.
  // 'idle' antes del submit, 'sending' mientras se llama a la function,
  // 'sent' si el email salió OK, 'fallback' si Resend no está configurado
  // o falló (el link copyable sigue siendo el camino de respaldo).
  const [emailStatus, setEmailStatus] = useState("idle");

  const submit = async (e) => {
    e?.preventDefault?.();
    if (submitting) return;
    setSubmitError("");
    setSubmitting(true);
    try {
      // 30-oct-2026: «Mi cuenta» no le dice nada al invitado (ni en su selector de cuentas).
      if (renombrarA) { try { await supabase.from("accounts").update({ display_name: renombrarA }).eq("id", accountId); } catch { /* no bloquea */ } }
      const { data, error } = await supabase.rpc("create_invitation", {
        p_account_id: accountId,
        p_email: email,
        p_role: memberRole,
      });
      if (error) throw error;
      // Mostrar pantalla de éxito inmediatamente con el link copyable.
      // El envío del email es non-blocking — si falla, el admin igual tiene
      // el link visible y puede mandarlo manualmente.
      onSuccess(data);
      // Disparar envío del email en background.
      setEmailStatus("sending");
      try {
        const res = await fetchAuth("/.netlify/functions/family-invite-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: data.email,
            invitation_url: data.invitation_url,
            role: data.role,
            account_name: accountName,
            invited_by_name: inviterName,
            expires_at: data.expires_at,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (body?.sent) {
          setEmailStatus("sent");
        } else {
          // Fallback graceful: Resend no configurado, o error de envío.
          // Loguear pero no preocupar al usuario — el link copyable está visible.
          console.log("[invite-email] no enviado:", body?.reason || body?.error || "unknown");
          setEmailStatus("fallback");
        }
      } catch (e) {
        console.warn("[invite-email] fetch falló:", e);
        setEmailStatus("fallback");
      }
    } catch (e) {
      setSubmitError(e.message || "No se pudo crear la invitación");
    } finally {
      setSubmitting(false);
    }
  };

  const copyLink = () => {
    if (!inviteResult?.invitation_url) return;
    navigator.clipboard?.writeText(inviteResult.invitation_url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  // Si ya hay un resultado de invitación, mostrar pantalla de éxito con link
  if (inviteResult) {
    return (
      <div onClick={onClose} style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
        backdropFilter: "blur(8px)", display: "flex", alignItems: "center",
        justifyContent: "center", zIndex: 1000, padding: 20,
      }}>
        <div onClick={(e) => e.stopPropagation()} style={{
          background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12,
          width: "100%", maxWidth: 520, maxHeight: "90vh", overflowY: "auto", padding: 32,
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0, color: T.green }}>✓ Invitación creada</h3>
            <button onClick={onClose} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 18 }}>✕</button>
          </div>
          <div style={{ fontSize: 13, color: T.txt2, marginBottom: 16, lineHeight: 1.6 }}>
            {emailStatus === "sent"
              ? <>Le mandamos un email a <strong style={{ color: T.txt }}>{inviteResult.email}</strong> con el link de invitación. Al abrirlo y hacer login, va a quedar como <strong style={{ color: T.txt }}>{ROLE_LABELS[inviteResult.role]}</strong> en tu cuenta.</>
              : <>Mandale este link a <strong style={{ color: T.txt }}>{inviteResult.email}</strong> por WhatsApp, email o como prefieras. Al abrirlo y hacer login con ese email, va a quedar como <strong style={{ color: T.txt }}>{ROLE_LABELS[inviteResult.role]}</strong> en tu cuenta.</>}
          </div>
          {emailStatus === "sending" && (
            <div style={{
              background: "rgba(59,130,246,0.08)", border: `1px solid rgba(59,130,246,0.25)`,
              borderRadius: 10, padding: "8px 12px", fontSize: 12, color: T.blue, marginBottom: 12,
            }}>
              Enviando email…
            </div>
          )}
          {emailStatus === "sent" && (
            <div style={{
              background: "rgba(16,185,129,0.08)", border: `1px solid rgba(16,185,129,0.25)`,
              borderRadius: 10, padding: "8px 12px", fontSize: 12, color: T.green, marginBottom: 12,
            }}>
              ✓ Email enviado · igualmente puedes copiar el link como respaldo
            </div>
          )}
          {emailStatus === "fallback" && (
            <div style={{
              background: "rgba(245,158,11,0.08)", border: `1px solid rgba(245,158,11,0.25)`,
              borderRadius: 10, padding: "8px 12px", fontSize: 12, color: "#f59e0b", marginBottom: 12,
            }}>
              Email automático no disponible · copia el link y envíalo manualmente
            </div>
          )}
          <div style={{
            background: T.bg3, border: `1px solid ${T.borderL}`, borderRadius: 10,
            padding: 14, fontSize: 12, color: T.txt, wordBreak: "break-all",
            fontFamily: "ui-monospace, monospace", marginBottom: 12,
          }}>
            {inviteResult.invitation_url}
          </div>
          <button
            onClick={copyLink}
            style={{
              width: "100%", background: copied ? T.green : T.blue, color: "#fff",
              border: "none", padding: "12px 16px", borderRadius: 10,
              cursor: "pointer", fontWeight: 700, fontSize: 13, marginBottom: 8,
            }}
          >
            {copied ? "✓ Link copiado al portapapeles" : "Copiar link"}
          </button>
          <div style={{ fontSize: 12, color: T.txt3, textAlign: "center" }}>
            Expira en 7 días.
          </div>
        </div>
      </div>
    );
  }

  // Pantalla del formulario
  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)",
      backdropFilter: "blur(8px)", display: "flex", alignItems: "center",
      justifyContent: "center", zIndex: 1000, padding: 20,
    }}>
      <div onClick={(e) => e.stopPropagation()} style={{
        background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12,
        width: "100%", maxWidth: 480, maxHeight: "90vh", overflowY: "auto", padding: 32,
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{soloContador ? "Invitar a tu contador" : "Invitar a una persona"}</h3>
          <button onClick={onClose} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 18 }}>✕</button>
        </div>
        <div>
          <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.05em" }}>
            Email del invitado
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={soloContador ? "contador@email.com" : "familiar@email.com"}
            autoFocus
            style={{
              width: "100%", marginTop: 6, padding: "10px 12px",
              background: T.bg3, border: `1px solid ${T.borderL}`,
              borderRadius: 10, color: T.txt, fontSize: 13,
            }}
          />
          <div style={{ fontSize: 12, color: T.txt3, marginTop: 6 }}>
            Tiene que ser el email exacto con el que la persona va a hacer login.
          </div>
        </div>

        {soloContador ? (
          <div style={{ marginTop: 18, padding: "12px 14px", background: T.bg3, borderRadius: 10, fontSize: 12, color: T.txt2, lineHeight: 1.6 }}>
            Tu contador va a poder <strong style={{ color: T.txt }}>ver, sin cambiar nada</strong>: tus declaraciones, ingresos, patrimonio, deudas y los gastos que cuentan para la renta, y descargar el informe en PDF. No ve tus gastos del día a día, metas ni simulaciones. No ocupa cupo de tu plan.
          </div>
        ) : (
        <div style={{ marginTop: 18 }}>
          <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.05em" }}>
            Rol
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
            <RoleOption
              value="reader"
              currentValue={memberRole}
              onChange={setMemberRole}
              title="Solo lectura"
              description="Puede ver toda la información pero no editarla. Para tu contador, mejor usa «Invitar a mi contador»: solo ve lo tributario."
            />
            <RoleOption
              value="admin"
              currentValue={memberRole}
              onChange={setMemberRole}
              title="Administrador"
              description="Puede agregar y editar ingresos, gastos, deudas e inversiones, igual que tú."
            />
          </div>
        </div>
        )}

        {submitError && (
          <div style={{ marginTop: 12, padding: "10px 12px", background: T.redB, border: `1px solid ${T.red}`, color: T.red, borderRadius: 10, fontSize: 12 }}>
            {submitError}
          </div>
        )}

        <div style={{ display: "flex", gap: 8, marginTop: 20 }}>
          <button
            onClick={onClose}
            style={{
              flex: 1, background: T.bg3, border: `1px solid ${T.borderL}`,
              color: T.txt2, padding: "12px 16px", borderRadius: 10,
              cursor: "pointer", fontWeight: 600, fontSize: 13,
            }}
          >
            Cancelar
          </button>
          <button
            onClick={submit}
            disabled={submitting || !email}
            style={{
              flex: 2, background: T.green, color: "#000", border: "none",
              padding: "12px 16px", borderRadius: 10,
              cursor: submitting || !email ? "not-allowed" : "pointer",
              fontWeight: 700, fontSize: 13, opacity: submitting || !email ? 0.5 : 1,
            }}
          >
            {submitting ? "Generando..." : "Generar invitación"}
          </button>
        </div>
      </div>
    </div>
  );
}

function RoleOption({ value, currentValue, onChange, title, description }) {
  const selected = value === currentValue;
  return (
    <div
      onClick={() => onChange(value)}
      style={{
        background: selected ? T.greenB : T.bg3,
        border: `1px solid ${selected ? T.green : T.borderL}`,
        borderRadius: 10, padding: 12, cursor: "pointer",
        transition: "all 0.15s",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{
          width: 16, height: 16, borderRadius: 999,
          border: `2px solid ${selected ? T.green : T.txt3}`,
          background: selected ? T.green : "transparent",
          flexShrink: 0,
        }} />
        <div style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>{title}</div>
      </div>
      <div style={{ fontSize: 12, color: T.txt2, marginTop: 6, marginLeft: 24, lineHeight: 1.5 }}>
        {description}
      </div>
    </div>
  );
}


// 5-nov-2026 (Santiago: "cómo cancela para que no cobren más… que los clientes también
// puedan cancelar sin mayor problema"). Arriba de todo en Mi cuenta, sin buscar en
// pestañas: cómo pagas, cuánto y cuándo es el próximo cobro, y cancelar en un toque.
function TuSuscripcion({ plan, onUpgrade, onChange }) {
  const [info, setInfo] = useState(null);
  const [paso, setPaso] = useState("ver"); // ver | confirmar | cancelando | listo
  const [error, setError] = useState(null);
  const cargar = async () => {
    try {
      const r = await fetchAuth("/api/mi-suscripcion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "ver" }) });
      setInfo(r.ok ? await r.json() : { via: null });
    } catch { setInfo({ via: null }); }
  };
  useEffect(() => { cargar(); }, []);
  if (!info) return null;
  const fecha = (iso) => iso ? new Date(iso).toLocaleDateString("es-CO", { day: "numeric", month: "long", year: "numeric" }) : null;
  const plata = (n) => "$" + Number(n || 0).toLocaleString("es-CO");
  const pagado = ["pro", "pro_familiar", "basico"].includes(plan);
  const caja = { background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20 };
  const titulo = <div style={{ fontSize: 15, fontWeight: 700, color: T.txt, marginBottom: 6 }}>Tu suscripción</div>;
  const texto = { fontSize: 13, color: T.txt2, lineHeight: 1.6 };
  const btnCancelar = { background: "transparent", color: T.txt, border: `1px solid ${T.border}`, padding: "10px 16px", borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 13 };

  const cancelar = async () => {
    setPaso("cancelando"); setError(null);
    try {
      if (info.via === "stripe") {
        const res = await fetchAuth("/.netlify/functions/stripe-customer-portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ returnUrl: window.location.href }) });
        const d = await res.json();
        if (res.ok && d.url) { window.location.href = d.url; return; }
        setError("No pudimos abrir la página de cancelación. Escríbenos a soporte@finpathia.com y la cancelamos hoy."); setPaso("confirmar"); return;
      }
      const r = await fetchAuth("/api/mi-suscripcion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "cancelar" }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || "No pudimos cancelar. Escríbenos a soporte@finpathia.com y la cancelamos hoy."); setPaso("confirmar"); return; }
      setInfo({ ...info, cancelada: true, hasta: d.hasta, proximoCobro: null }); setPaso("listo");
      onChange && onChange();
    } catch { setError("Error de red. Intenta de nuevo."); setPaso("confirmar"); }
  };

  if (info.via === "mercado_pago" || info.via === "stripe") {
    const activa = !info.cancelada && info.estadoMP !== "cancelled";
    return (
      <div style={caja}>
        {titulo}
        {activa ? (<>
          <div style={texto}>
            <strong style={{ color: T.txt }}>Pro con cobro automático</strong>
            {info.monto ? <> · {plata(info.monto)} {info.frecuencia === 12 ? "al año" : "al mes"}</> : null}
            {info.via === "mercado_pago" ? " a tu tarjeta, por Mercado Pago." : " a tu tarjeta, en dólares (Stripe)."}
            {info.proximoCobro && <><br />Próximo cobro: <strong style={{ color: T.txt }}>{fecha(info.proximoCobro)}</strong>.</>}
          </div>
          {paso === "ver" && <button type="button" onClick={() => setPaso("confirmar")} style={{ ...btnCancelar, marginTop: 14 }}>Cancelar suscripción</button>}
          {(paso === "confirmar" || paso === "cancelando") && (
            <div style={{ marginTop: 14, padding: 14, borderRadius: 10, background: T.bg3, ...texto }}>
              <strong style={{ color: T.txt }}>¿Cancelar tu suscripción?</strong> No te volvemos a cobrar.
              {info.via === "mercado_pago" ? " Sigues con acceso completo 30 días; después tu cuenta queda en modo consulta y tus datos se guardan." : " Stripe te muestra hasta cuándo tienes acceso."}
              <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
                <button type="button" disabled={paso === "cancelando"} onClick={cancelar} style={{ background: "#ff5000", color: "#fff", border: "none", padding: "10px 16px", borderRadius: 10, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>{paso === "cancelando" ? "Cancelando…" : "Sí, cancelar"}</button>
                <button type="button" onClick={() => { setPaso("ver"); setError(null); }} style={{ background: "none", border: "none", color: T.txt2, cursor: "pointer", fontSize: 13 }}>No, seguir con Pro</button>
              </div>
              {error && <div style={{ marginTop: 8, color: "#ff5000" }}>{error}</div>}
            </div>
          )}
        </>) : (
          <div style={texto}>
            {paso === "listo" ? <strong style={{ color: T.txt }}>Listo, cancelada. </strong> : <strong style={{ color: T.txt }}>Suscripción cancelada. </strong>}
            No te vamos a cobrar más.{info.hasta ? ` Tienes acceso completo hasta el ${fecha(info.hasta)}.` : ""}
            {onUpgrade && <> <button type="button" onClick={onUpgrade} style={{ background: "none", border: "none", padding: 0, color: T.txt, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 13 }}>Volver a suscribirme</button></>}
          </div>
        )}
      </div>
    );
  }
  if (info.via === "pago_unico") {
    return (
      <div style={caja}>{titulo}
        <div style={texto}><strong style={{ color: T.txt }}>Pro con pago único</strong>{info.hasta ? `, pagado hasta el ${fecha(info.hasta)}` : ""}. No hay cobros automáticos que cancelar: si no renuevas, tu cuenta queda en modo consulta y tus datos se guardan.
          {onUpgrade && <> <button type="button" onClick={onUpgrade} style={{ background: "none", border: "none", padding: 0, color: T.txt, fontWeight: 700, textDecoration: "underline", cursor: "pointer", fontSize: 13 }}>Renovar</button></>}
        </div>
      </div>
    );
  }
  if (!pagado) return null;
  return null;
}
