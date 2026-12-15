"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

const FEATURES = [
  ["🔒", "Aman dan adil", "Soal dan pilihan diacak untuk setiap siswa."],
  ["⏱️", "Waktu dari server", "Timer tidak bisa diakali dari perangkat."],
  ["🛡️", "Pengawasan otomatis", "Pindah tab dan aktivitas mencurigakan tercatat."],
];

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
    if (!res.ok) { setBusy(false); return setError(d.error || "Gagal masuk."); }
    r.push("/ujian");
  }

  return (
    <main className="auth">
      <section className="auth-hero">
        <div className="brand"><div className="logo">✎</div>Ulangan Online</div>
        <div style={{ position: "relative", zIndex: 1 }}>
          <h1>Ujian online yang jujur, rapi, dan terpantau.</h1>
          <p>Kerjakan ulangan dengan tenang. Jawaban tersimpan otomatis setiap kali kamu memilih.</p>
          <div className="feat">
            {FEATURES.map(([ic, t, d]) => <div key={t}><div className="ic">{ic}</div><div><b>{t}</b><span>{d}</span></div></div>)}
          </div>
        </div>
        <div className="small" style={{ opacity: 0.7, position: "relative", zIndex: 1 }}>© {new Date().getFullYear()} Ulangan Online</div>
      </section>
      <section className="auth-form">
        <div className="card">
          <h1>Masuk ujian</h1>
          <p className="muted" style={{ marginTop: 0 }}>Masukkan kode ujian dari guru, lalu nama dan NIS kamu.</p>
          <form onSubmit={submit}>
            <label className="lbl">Kode ujian</label>
            <input className="code-input" value={f.code} onChange={set("code")} maxLength={8} autoCapitalize="characters" autoComplete="off" placeholder="XXXXXX" required />
            <label className="lbl">Nama lengkap</label>
            <input value={f.name} onChange={set("name")} autoComplete="off" placeholder="cth. Budi Santoso" required />
            <label className="lbl">NIS</label>
            <input value={f.nis} onChange={set("nis")} autoComplete="off" inputMode="numeric" placeholder="Nomor induk siswa" required />
            {error && <div className="error">{error}</div>}
            <button className="btn pri lg block" disabled={busy} style={{ marginTop: 22 }}>{busy ? "Memproses..." : "Masuk ujian →"}</button>
          </form>
          <p className="muted small center" style={{ marginTop: 20, marginBottom: 0 }}>Guru? <a href="/guru">Masuk ke panel guru</a></p>
        </div>
      </section>
    </main>
  );
}
