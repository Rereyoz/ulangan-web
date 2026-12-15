"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function Masuk() {
  const r = useRouter();
  const [f, setF] = useState({ code: "", name: "", nis: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch("/api/start", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(d.error || "Gagal masuk.");
    r.push("/ujian");
  }

  return (
    <main className="wrap" style={{ maxWidth: 480 }}>
      <div className="card">
        <h1>Ulangan Online</h1>
        <p className="muted">Masukkan kode ujian dari guru, lalu nama dan NIS kamu.</p>
        <form onSubmit={submit}>
          <label>Kode ujian</label>
          <input value={f.code} onChange={set("code")} autoCapitalize="characters" autoComplete="off" required style={{ textTransform: "uppercase", letterSpacing: 2 }} />
          <label>Nama lengkap</label>
          <input value={f.name} onChange={set("name")} autoComplete="off" required />
          <label>NIS</label>
          <input value={f.nis} onChange={set("nis")} autoComplete="off" inputMode="numeric" required />
          {error && <div className="error">{error}</div>}
          <div style={{ marginTop: 16 }}><button className="pri" disabled={busy} style={{ width: "100%" }}>{busy ? "Memproses..." : "Masuk ujian"}</button></div>
        </form>
      </div>
      <p className="muted" style={{ textAlign: "center" }}>Guru? <a href="/guru">Masuk ke halaman guru</a></p>
    </main>
  );
}
