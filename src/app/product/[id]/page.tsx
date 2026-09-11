"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MEDIA, findProduct } from "@/lib/catalog";
import Link from "next/link";

type Gender = "남" | "여";

export default function ProductPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const product = findProduct(id);
  const router = useRouter();
  const [form, setForm] = useState({
    year: "", month: "", day: "", hour: "", gender: "남" as Gender,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  if (!product) {
    return (
      <div className="wrap">
        <h1 className="ttl">商品が見つかりません</h1>
        <Link className="back" href="/">← ホームへ戻る</Link>
      </div>
    );
  }

  const submit = async () => {
    setError("");
    const y = Number(form.year), mo = Number(form.month), d = Number(form.day);
    if (!y || y < 1900 || y > 2100) { setError("1900〜2100年の西暦を入力してください"); return; }
    if (!mo || mo < 1 || mo > 12) { setError("月は1〜12で入力してください"); return; }
    if (!d || d < 1 || d > 31) { setError("日は1〜31で入力してください"); return; }
    if (form.hour !== "" && (Number(form.hour) < 0 || Number(form.hour) > 23)) {
      setError("時間は0〜23で入力してください"); return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/saju", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: y, month: mo, day: d,
          hour: form.hour === "" ? null : Number(form.hour),
          gender: form.gender,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "計算エラー");
      sessionStorage.setItem("sajuResult", JSON.stringify(data));
      sessionStorage.setItem("sajuProduct", product.id);
      sessionStorage.setItem("sajuInput", JSON.stringify({ year: y, month: mo, day: d, hour: form.hour === "" ? null : Number(form.hour), gender: form.gender }));
      sessionStorage.setItem("sajuOrderReady", "1");
      router.push(`/result?product=${product.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "エラーが発生しました");
      setLoading(false);
    }
  };

  const inputStyle = "w-full px-4 py-3.5 text-[16px] border border-[#E1E1E1] rounded-[10px] outline-none focus:border-[#111]";

  return (
    <div className="wrap">
      {/* 히어로: 상품 매핑 영상 (레이어 카드와 동일 소스) */}
      <div className="hero">
        <video
          className="hero-video"
          src={MEDIA(product.video)}
          poster={product.poster ? MEDIA(product.poster) : undefined}
          autoPlay muted loop playsInline
        />
        <div className="hero-grad" />
        <div className="hero-txt">
          {product.badge && <span className="hero-badge">{product.badge}</span>}
          <h1>{product.name}</h1>
          <p>{product.hook}</p>
        </div>
      </div>

      <div className="price-line">
        <span className="old">¥{product.orig.toLocaleString()}</span>
        <span className="new">¥{product.price.toLocaleString()}</span>
        <span className="disc">{product.discount}% OFF</span>
      </div>

      <ul className="feat">
        {product.features.map((f, i) => <li key={i}>{f}</li>)}
      </ul>

      <div className="card">
        <h2>生年月日を入力してください</h2>
        <div className="grid">
          <input className={inputStyle} type="number" placeholder="年 (例: 1990)" value={form.year}
            onChange={(e) => setForm({ ...form, year: e.target.value })} />
          <input className={inputStyle} type="number" placeholder="月 (例: 3)" value={form.month}
            onChange={(e) => setForm({ ...form, month: e.target.value })} />
          <input className={inputStyle} type="number" placeholder="日 (例: 15)" value={form.day}
            onChange={(e) => setForm({ ...form, day: e.target.value })} />
          <input className={inputStyle} type="number" placeholder="時 (0〜23, 不明なら空欄)" value={form.hour}
            onChange={(e) => setForm({ ...form, hour: e.target.value })} />
        </div>
        <div className="gender">
          {(["남", "여"] as Gender[]).map((g) => (
            <button key={g} type="button"
              className="gbtn"
              style={{
                background: form.gender === g ? "#111" : "#F0F0F0",
                color: form.gender === g ? "#fff" : "#111",
              }}
              onClick={() => setForm({ ...form, gender: g })}>
              {g === "남" ? "男性" : "女性"}
            </button>
          ))}
        </div>
        {error && <p className="error">{error}</p>}
        <button className="submit" onClick={submit} disabled={loading}>
          {loading ? "計算中..." : "鑑定を受ける"}
        </button>
        <p className="note">入力データは鑑定結果の生成のみに使用され、保存されません。</p>
      </div>

      <Link className="back" href="/">← ホームへ戻る</Link>

      <style jsx>{`
        .wrap { max-width: 480px; margin: 0 auto; padding: 16px 20px 60px; }
        .hero { position: relative; border-radius: 16px; overflow: hidden; height: 300px; margin-bottom: 18px; background: #111; }
        .hero-video { width: 100%; height: 100%; object-fit: cover; }
        .hero-grad { position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,0.75), transparent 55%); }
        .hero-txt { position: absolute; left: 16px; right: 16px; bottom: 14px; color: #fff; }
        .hero-txt h1 { font-size: 21px; font-weight: 800; letter-spacing: -0.02em; }
        .hero-txt p { font-size: 12px; opacity: 0.85; margin-top: 4px; }
        .hero-badge { display: inline-block; font-size: 10px; font-weight: 700; background: #E53935; padding: 2px 8px; border-radius: 8px; margin-bottom: 6px; }
        .price-line { display: flex; align-items: baseline; gap: 10px; margin-bottom: 12px; }
        .old { color: #bbb; text-decoration: line-through; font-size: 14px; }
        .new { font-size: 28px; font-weight: 800; }
        .disc { color: #E53935; font-weight: 700; font-size: 13px; }
        .feat { padding-left: 18px; color: #555; font-size: 13px; line-height: 2; margin-bottom: 20px; }
        .card { border: 1px solid #E1E1E1; border-radius: 14px; padding: 20px; }
        .card h2 { font-size: 16px; font-weight: 700; margin-bottom: 14px; }
        .grid { display: grid; gap: 10px; }
        .gender { display: flex; gap: 8px; margin-top: 12px; }
        .gbtn { flex: 1; padding: 13px; font-size: 15px; font-weight: 600; border-radius: 10px; transition: all .15s; }
        .submit { display: block; width: 100%; margin-top: 16px; padding: 16px; background: #111; color: #fff; font-size: 16px; font-weight: 700; border-radius: 10px; }
        .submit:disabled { opacity: 0.5; }
        .error { color: #E53935; font-size: 13px; margin-top: 10px; }
        .note { font-size: 11px; color: #999; margin-top: 12px; text-align: center; }
        .back { display: inline-block; margin-top: 24px; color: #888; font-size: 14px; }
      `}</style>
    </div>
  );
}
