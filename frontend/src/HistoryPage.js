import React, { useState, useEffect, useCallback } from "react";

const API = "http://localhost:5000/api";

const REGION_COLORS = {
  "Africa":   "#f59e0b",
  "Americas": "#34d399",
  "Asia":     "#60a5fa",
  "Europe":   "#a78bfa",
  "Oceania":  "#f472b6",
  "Unknown":  "#64748b",
};

const FMT_META = {
  json:   { color: "#60a5fa", icon: "📄", type: "Texto",   desc: "json.dump / json.load",       ext: ".json" },
  csv:    { color: "#34d399", icon: "📊", type: "Texto",   desc: "csv.DictWriter / DictReader",  ext: ".csv"  },
  pickle: { color: "#f59e0b", icon: "🥒", type: "Binário", desc: "pickle.dump / pickle.load",   ext: ".pkl"  },
  struct: { color: "#f472b6", icon: "⚙️", type: "Binário", desc: "struct.pack / struct.unpack", ext: ".bin"  },
};

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  });
}

function RegionBar({ regions, total }) {
  const entries = Object.entries(regions).sort((a, b) => b[1] - a[1]);
  return (
    <div>
      <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", marginBottom: 10, gap: 2 }}>
        {entries.map(([region, count]) => (
          <div key={region}
            style={{ flex: count, background: REGION_COLORS[region] || "#64748b", borderRadius: 3 }}
            title={`${region}: ${count} países`}
          />
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        {entries.map(([region, count]) => (
          <div key={region} style={{ display: "flex", alignItems: "center", gap: 5 }}>
            <div style={{ width: 10, height: 10, borderRadius: "50%", background: REGION_COLORS[region] || "#64748b", flexShrink: 0 }} />
            <span style={{ fontSize: 11, color: "#94a3b8" }}>{region}</span>
            <span style={{ fontSize: 11, color: "#64748b" }}>({count})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FormatCard({ fmt, info }) {
  const meta  = FMT_META[fmt] || { color: "#64748b", icon: "📁", type: "?", desc: fmt, ext: "" };
  const color = meta.color;
  const [showHex, setShowHex] = useState(false);

  return (
    <div style={{ background: "#060f1e", border: `1px solid ${color}44`, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 20 }}>{meta.icon}</span>
        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 14, fontWeight: 900, color, textTransform: "uppercase" }}>{fmt}</span>
            <span style={{ fontSize: 10, padding: "2px 8px", borderRadius: 20,
              background: meta.type === "Texto" ? "#031a0e" : "#1a0505",
              color: meta.type === "Texto" ? "#34d399" : "#f87171",
              border: `1px solid ${meta.type === "Texto" ? "#065f46" : "#ef444444"}`,
              fontWeight: 700 }}>
              {meta.type}
            </span>
          </div>
          <div style={{ fontSize: 10, color: "#3d5a80", marginTop: 2 }}>{meta.desc}{meta.ext}</div>
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div style={{ background: "#0a1628", borderRadius: 8, padding: "8px 10px", textAlign: "center" }}>
          <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, textTransform: "uppercase" }}>Tamanho</div>
          <div style={{ fontSize: 22, fontWeight: 900, color: "#e2e8f0", lineHeight: 1.2 }}>{info.size_kb}</div>
          <div style={{ fontSize: 9, color: "#3d5a80" }}>KB ({info.size_bytes?.toLocaleString("pt-BR")} bytes)</div>
        </div>
        <div style={{ background: "#0a1628", borderRadius: 8, padding: "8px 10px", textAlign: "center" }}>
          <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, textTransform: "uppercase" }}>Tempo escrita</div>
          <div style={{ fontSize: 22, fontWeight: 900, color: "#34d399", lineHeight: 1.2 }}>{info.time_ms}</div>
          <div style={{ fontSize: 9, color: "#3d5a80" }}>ms</div>
        </div>
      </div>

      {/* Text preview */}
      <div>
        <div style={{ fontSize: 9, color: "#3d5a80", fontWeight: 700, textTransform: "uppercase", marginBottom: 4 }}>
          {info.readable ? "📖 Prévia (texto legível)" : "🔒 Conteúdo (binário ilegível)"}
        </div>
        <pre style={{ margin: 0, padding: "8px 10px", background: "#020812", borderRadius: 8,
          fontSize: 9, color: info.readable ? "#93c5fd" : "#64748b",
          overflow: "hidden", maxHeight: 64, whiteSpace: "pre-wrap", wordBreak: "break-all",
          border: `1px solid ${color}22`, lineHeight: 1.5 }}>
          {info.preview}
        </pre>
      </div>

      {/* Hexdump toggle */}
      <div>
        <button onClick={() => setShowHex(h => !h)}
          style={{ fontSize: 10, color: "#f59e0b", background: "#1c1000", border: "1px solid #92400e44",
            borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontWeight: 700, marginBottom: 4 }}>
          {showHex ? "▲ Ocultar" : "▼ Ver"} Hexdump (64 bytes brutos)
        </button>
        {showHex && (
          <pre style={{ margin: 0, padding: "8px 10px", background: "#020812", borderRadius: 8,
            fontSize: 9, color: "#f59e0b", whiteSpace: "pre-wrap", wordBreak: "break-all",
            border: "1px solid #92400e44", lineHeight: 1.8 }}>
            {info.hexdump?.match(/.{1,2}/g)?.join(" ")}
          </pre>
        )}
      </div>
    </div>
  );
}

function CountryCard({ c, rank }) {
  return (
    <div style={{ background: "#060f1e", border: "1px solid #1a3050", borderRadius: 10,
      padding: "10px 12px", display: "flex", alignItems: "center", gap: 10, minWidth: 200 }}>
      <div style={{ fontSize: 11, color: "#1e3a5f", fontWeight: 900, minWidth: 18, textAlign: "center" }}>#{rank}</div>
      {c.flag
        ? <img src={c.flag} alt={c.name} style={{ width: 36, height: 24, objectFit: "cover", borderRadius: 4, border: "1px solid #1a3050", flexShrink: 0 }}
            onError={e => e.target.style.display = "none"} />
        : <div style={{ width: 36, height: 24, background: "#1a3050", borderRadius: 4, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 14 }}>🏳️</div>
      }
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 800, color: "#e2e8f0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name}</div>
        <div style={{ display: "flex", gap: 6, marginTop: 2, flexWrap: "wrap" }}>
          <span style={{ fontSize: 9, color: REGION_COLORS[c.region] || "#64748b", fontWeight: 700 }}>{c.region}</span>
          <span style={{ fontSize: 9, color: "#3d5a80" }}>👥 {Number(c.population).toLocaleString("pt-BR")}</span>
        </div>
      </div>
    </div>
  );
}

export default function HistoryPage() {
  const [history, setHistory]   = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [activeSection, setActiveSection] = useState({}); // { [id]: "countries"|"formats"|"regions" }

  const fetchHistory = useCallback(() => {
    setLoading(true);
    fetch(`${API}/historico`)
      .then(r => r.json())
      .then(d => { setHistory(Array.isArray(d) ? d : []); setError(null); })
      .catch(() => setError("Backend indisponível. Inicie o servidor Python para ver o histórico."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  const handleDelete = async (id) => {
    setDeleting(id);
    try {
      await fetch(`${API}/historico/${id}`, { method: "DELETE" });
      setHistory(prev => prev.filter(h => h.id !== id));
    } catch (_) {}
    setDeleting(null);
  };

  const handleClearAll = async () => {
    if (!window.confirm("Apagar todo o histórico?")) return;
    setClearing(true);
    try {
      await fetch(`${API}/historico`, { method: "DELETE" });
      setHistory([]);
    } catch (_) {}
    setClearing(false);
  };

  const toggleExpand = (id) => setExpanded(prev => prev === id ? null : id);

  const setSection = (id, sec) =>
    setActiveSection(prev => ({ ...prev, [id]: prev[id] === sec ? null : sec }));

  if (loading) return (
    <div style={{ padding: 60, textAlign: "center", color: "#3d5a80", fontSize: 16 }}>
      ⏳ Carregando histórico...
    </div>
  );

  if (error) return (
    <div style={{ padding: 40 }}>
      <div style={{ background: "#1a0505", border: "1px solid #ef4444", borderRadius: 12, padding: 24, color: "#fca5a5", fontSize: 14 }}>
        ⚠️ {error}
      </div>
    </div>
  );

  return (
    <div style={{ padding: "24px 0" }}>

      {/* Page header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24, flexWrap: "wrap", gap: 12 }}>
        <div>
          <div style={{ fontSize: 22, fontWeight: 900, color: "#f1f5f9" }}>📋 Histórico de Salvamentos</div>
          <div style={{ fontSize: 13, color: "#3d5a80", marginTop: 4 }}>
            {history.length === 0
              ? "Nenhum salvamento registrado ainda."
              : `${history.length} salvamento${history.length !== 1 ? "s" : ""} — dados persistidos entre sessões`}
          </div>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button onClick={fetchHistory} style={btnSec}>🔄 Atualizar</button>
          {history.length > 0 && (
            <button onClick={handleClearAll} disabled={clearing}
              style={{ ...btnSec, color: "#f87171", borderColor: "#ef444444" }}>
              {clearing ? "⏳..." : "🗑️ Limpar tudo"}
            </button>
          )}
        </div>
      </div>

      {/* Empty state */}
      {history.length === 0 ? (
        <div style={{ background: "#0d1f3c", border: "1px dashed #1a3050", borderRadius: 16, padding: 56, textAlign: "center" }}>
          <div style={{ fontSize: 52, marginBottom: 14 }}>📭</div>
          <div style={{ color: "#3d5a80", fontSize: 16, fontWeight: 700 }}>Nenhum salvamento ainda</div>
          <div style={{ color: "#1e3a5f", fontSize: 13, marginTop: 8 }}>
            Vá para <strong style={{ color: "#60a5fa" }}>🌍 Países</strong> → clique em <strong style={{ color: "#60a5fa" }}>💾 Salvar</strong>
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {history.map((entry, idx) => {
            const isExpanded = expanded === entry.id;
            const isFirst    = idx === 0;
            const fmtKeys    = entry.chosen_formats || Object.keys(entry.formats || {});
            const sec        = activeSection[entry.id];

            return (
              <div key={entry.id} style={{
                background: isFirst ? "linear-gradient(135deg,#0d1f3c,#091525)" : "#0a1628",
                border: isFirst ? "1px solid #1d4ed8" : "1px solid #1a3050",
                borderRadius: 16, overflow: "hidden",
                boxShadow: isFirst ? "0 0 32px #1d4ed820" : "none",
              }}>

                {/* ── Card summary row ── */}
                <div style={{ padding: "18px 20px", display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>

                  {/* ID bubble */}
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", minWidth: 48 }}>
                    <div style={{ width: 40, height: 40, borderRadius: "50%",
                      background: isFirst ? "linear-gradient(135deg,#1d4ed8,#3b82f6)" : "#1a3050",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 15, fontWeight: 900, color: isFirst ? "#fff" : "#3d5a80" }}>
                      {entry.id}
                    </div>
                    {isFirst && (
                      <span style={{ fontSize: 8, color: "#60a5fa", fontWeight: 800, marginTop: 4, textTransform: "uppercase", letterSpacing: 0.5 }}>
                        Último
                      </span>
                    )}
                  </div>

                  {/* Label + timestamp + count */}
                  <div style={{ flex: 1, minWidth: 180 }}>
                    <div style={{ fontSize: 16, fontWeight: 900, color: "#f1f5f9", marginBottom: 4 }}>{entry.label}</div>
                    <div style={{ fontSize: 11, color: "#3d5a80" }}>🕐 {formatDate(entry.timestamp)}</div>
                    <div style={{ fontSize: 11, color: "#3d5a80", marginTop: 2 }}>
                      🌍 <strong style={{ color: "#94a3b8" }}>{entry.total}</strong> países salvos
                    </div>
                  </div>

                  {/* Format badges */}
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {fmtKeys.map(fmt => {
                      const meta  = FMT_META[fmt] || { color: "#64748b", icon: "📁", ext: fmt };
                      const info  = entry.formats?.[fmt];
                      return (
                        <div key={fmt} style={{ display: "flex", flexDirection: "column", alignItems: "center",
                          background: `${meta.color}12`, border: `1px solid ${meta.color}44`,
                          borderRadius: 10, padding: "8px 12px", minWidth: 72 }}>
                          <span style={{ fontSize: 16 }}>{meta.icon}</span>
                          <span style={{ fontSize: 10, fontWeight: 900, color: meta.color, textTransform: "uppercase" }}>{fmt}</span>
                          {info && <span style={{ fontSize: 9, color: "#64748b", marginTop: 2 }}>{info.size_kb} KB</span>}
                          {info && <span style={{ fontSize: 9, color: "#34d399" }}>{info.time_ms}ms</span>}
                        </div>
                      );
                    })}
                  </div>

                  {/* Sample country flags */}
                  {entry.sample?.length > 0 && (
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap", maxWidth: 220 }}>
                      {entry.sample.slice(0, 6).map(c => (
                        <div key={c.code} title={c.name}>
                          {c.flag
                            ? <img src={c.flag} alt={c.name} style={{ width: 28, height: 18, objectFit: "cover", borderRadius: 3, border: "1px solid #1a3050" }}
                                onError={e => e.target.style.display = "none"} />
                            : <div style={{ width: 28, height: 18, background: "#1a3050", borderRadius: 3, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10 }}>🏳️</div>
                          }
                        </div>
                      ))}
                      {entry.sample.length > 6 && (
                        <div style={{ width: 28, height: 18, background: "#1a3050", borderRadius: 3, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, color: "#64748b", fontWeight: 700 }}>
                          +{entry.total - 6}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Actions */}
                  <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
                    <button onClick={() => toggleExpand(entry.id)} style={btnSec}>
                      {isExpanded ? "▲ Fechar" : "▼ Detalhes"}
                    </button>
                    <button onClick={() => handleDelete(entry.id)} disabled={deleting === entry.id}
                      style={{ ...btnSec, color: "#f87171", borderColor: "#ef444433" }}>
                      {deleting === entry.id ? "⏳" : "🗑️"}
                    </button>
                  </div>
                </div>

                {/* ── Expanded details ── */}
                {isExpanded && (
                  <div style={{ borderTop: "1px solid #1a3050" }}>

                    {/* Sub-tab buttons */}
                    <div style={{ display: "flex", gap: 0, borderBottom: "1px solid #1a3050", padding: "0 20px" }}>
                      {[
                        { key: "formats",   label: `💾 Formatos (${fmtKeys.length})` },
                        { key: "countries", label: `🌍 Países (${entry.sample?.length ?? 0} mostrados)` },
                        { key: "regions",   label: "📊 Regiões" },
                      ].map(tab => (
                        <button key={tab.key} onClick={() => setSection(entry.id, tab.key)}
                          style={{ padding: "10px 18px", border: "none",
                            borderBottom: sec === tab.key ? "2px solid #60a5fa" : "2px solid transparent",
                            background: "transparent",
                            color: sec === tab.key ? "#60a5fa" : "#3d5a80",
                            fontWeight: 700, fontSize: 12, cursor: "pointer" }}>
                          {tab.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ padding: "20px" }}>

                      {/* FORMATS section */}
                      {sec === "formats" && (
                        <div>
                          {fmtKeys.length === 0 ? (
                            <div style={{ color: "#3d5a80", fontSize: 13 }}>Nenhum formato registrado.</div>
                          ) : (
                            <>
                              {/* Quick comparison bar */}
                              <div style={{ marginBottom: 16 }}>
                                <div style={lbl}>Comparação de tamanho</div>
                                {(() => {
                                  const max = Math.max(...fmtKeys.map(f => entry.formats?.[f]?.size_kb || 0));
                                  return fmtKeys.map(fmt => {
                                    const meta = FMT_META[fmt] || { color: "#64748b" };
                                    const info = entry.formats?.[fmt];
                                    if (!info) return null;
                                    return (
                                      <div key={fmt} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                                        <span style={{ fontSize: 10, fontWeight: 800, color: meta.color, textTransform: "uppercase", minWidth: 52 }}>{fmt}</span>
                                        <div style={{ flex: 1, height: 10, background: "#0a1628", borderRadius: 5, overflow: "hidden" }}>
                                          <div style={{ height: "100%", width: `${(info.size_kb / max) * 100}%`, background: meta.color, borderRadius: 5 }} />
                                        </div>
                                        <span style={{ fontSize: 11, color: "#94a3b8", minWidth: 60, textAlign: "right" }}>{info.size_kb} KB</span>
                                        <span style={{ fontSize: 10, color: meta.type === "Texto" ? "#34d399" : "#f59e0b",
                                          padding: "1px 7px", borderRadius: 10, border: `1px solid ${meta.color}33`,
                                          fontWeight: 700, minWidth: 52, textAlign: "center" }}>
                                          {FMT_META[fmt]?.type || "?"}
                                        </span>
                                      </div>
                                    );
                                  });
                                })()}
                              </div>

                              {/* Format detail cards */}
                              <div style={lbl}>Detalhes por formato</div>
                              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
                                {fmtKeys.map(fmt => (
                                  entry.formats?.[fmt]
                                    ? <FormatCard key={fmt} fmt={fmt} info={entry.formats[fmt]} />
                                    : null
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}

                      {/* COUNTRIES section */}
                      {sec === "countries" && (
                        <div>
                          <div style={lbl}>Países incluídos neste salvamento (amostra dos primeiros {entry.sample?.length})</div>
                          {entry.sample?.length > 0 ? (
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10 }}>
                              {entry.sample.map((c, i) => (
                                <CountryCard key={c.code || i} c={c} rank={i + 1} />
                              ))}
                            </div>
                          ) : (
                            <div style={{ color: "#3d5a80", fontSize: 13 }}>Nenhuma amostra disponível.</div>
                          )}
                          {entry.total > (entry.sample?.length ?? 0) && (
                            <div style={{ marginTop: 12, fontSize: 12, color: "#3d5a80", fontStyle: "italic" }}>
                              … e mais {entry.total - (entry.sample?.length ?? 0)} países não exibidos.
                            </div>
                          )}
                        </div>
                      )}

                      {/* REGIONS section */}
                      {sec === "regions" && entry.regions && (
                        <div>
                          <div style={lbl}>Distribuição geográfica</div>
                          <RegionBar regions={entry.regions} total={entry.total} />
                          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))", gap: 10, marginTop: 16 }}>
                            {Object.entries(entry.regions).sort((a,b) => b[1]-a[1]).map(([region, count]) => (
                              <div key={region} style={{ background: "#060f1e",
                                border: `1px solid ${REGION_COLORS[region] || "#1a3050"}44`,
                                borderRadius: 10, padding: "12px 14px" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                                  <div style={{ width: 10, height: 10, borderRadius: "50%", background: REGION_COLORS[region] || "#64748b", flexShrink: 0 }} />
                                  <span style={{ fontSize: 12, fontWeight: 800, color: "#e2e8f0" }}>{region}</span>
                                </div>
                                <div style={{ fontSize: 28, fontWeight: 900, color: REGION_COLORS[region] || "#64748b" }}>{count}</div>
                                <div style={{ fontSize: 10, color: "#3d5a80" }}>países · {Math.round((count / entry.total) * 100)}%</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {!sec && (
                        <div style={{ color: "#1e3a5f", fontSize: 13, textAlign: "center", padding: "10px 0" }}>
                          Escolha uma aba acima para ver os detalhes
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const btnSec = {
  padding: "7px 14px", borderRadius: 8, border: "1px solid #1e3a5f",
  background: "#0a1628", color: "#94a3b8", fontSize: 12, fontWeight: 700, cursor: "pointer",
};
const lbl = {
  fontSize: 10, color: "#3d5a80", fontWeight: 800,
  textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 12,
};
