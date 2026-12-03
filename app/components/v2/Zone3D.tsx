"use client";
import { useEffect, useRef, useState } from "react";
import { dateiUrl } from "../../lib/v2/dateien";
import { flaeche, grenzen, SYMBOLE, type SymbolTyp, type Zonenplan } from "../../lib/v2/zonenplan";

/** Höhe (m) und Höhe über Boden der Symbole in der 3D-Ansicht */
const HOEHE: Partial<Record<SymbolTyp, { h: number; ab?: number }>> = {
  ps4: { h: 2.2 }, ps1: { h: 2.2 }, ms: { h: 2.2 }, mulde: { h: 1.4 }, uhg: { h: 1.1 }, klappe: { h: 0.5, ab: 1.6 },
  sauger: { h: 0.9 }, messung: { h: 0.4, ab: 1.4 }, alarm: { h: 0.4, ab: 2.0 }, wasser: { h: 0.6 }, filter: { h: 0.8 },
  strom: { h: 0.8, ab: 0.6 }, notausgang: { h: 2.1 }, erstehilfe: { h: 0.5, ab: 1.2 }, feuerloescher: { h: 0.7 }, sammelplatz: { h: 0.1 },
};

type Three = typeof import("three");
/** Szene aufbauen (für die Ansicht und für das Bild beim Speichern) */
function szeneBauen(THREE: Three, plan: Zonenplan, bgUrl: string | null, seitenverhaeltnis: number) {
  const scene = new THREE.Scene();
  const g = grenzen(plan);
  // Kamera auf die gezeichneten Elemente ausrichten, nicht auf das ganze Planblatt
  const pts = plan.elemente.flatMap((e) => e.typ === "zone" ? e.punkte : e.typ === "pfeil" ? [e.von, e.nach] : [{ x: e.x, y: e.y }]);
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const f = pts.length ? { x: Math.min(...xs) - 1.5, y: Math.min(...ys) - 1.5, b: Math.max(...xs) - Math.min(...xs) + 3, h: Math.max(...ys) - Math.min(...ys) + 3 } : g;
  const mx = f.x + f.b / 2, mz = f.y + f.h / 2, gross = Math.max(f.b, f.h, 6);
  const camera = new THREE.PerspectiveCamera(45, seitenverhaeltnis, 0.1, 1000);
  camera.position.set(mx + gross * 0.55, gross * 0.75, mz + gross * 0.95);
  camera.lookAt(mx, 0, mz);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb0b0b8, 1.6));
  const sonne = new THREE.DirectionalLight(0xffffff, 1.4); sonne.position.set(mx - gross, gross * 1.5, mz - gross * 0.5); scene.add(sonne);

  // Boden: Grundriss oder Raster
  const bodenB = plan.hintergrund && plan.bgB ? plan.bgB : g.b + 4, bodenH = plan.hintergrund && plan.bgH ? plan.bgH : g.h + 4;
  const bodenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  const boden = new THREE.Mesh(new THREE.PlaneGeometry(bodenB, bodenH), bodenMat);
  boden.rotation.x = -Math.PI / 2;
  boden.position.set(plan.hintergrund ? bodenB / 2 : mx, 0, plan.hintergrund ? bodenH / 2 : mz);
  scene.add(boden);
  const textur = plan.hintergrund && bgUrl ? new Promise<void>((ok) => new THREE.TextureLoader().load(bgUrl, (t) => { t.colorSpace = THREE.SRGBColorSpace; bodenMat.map = t; bodenMat.needsUpdate = true; ok(); }, undefined, () => ok())) : Promise.resolve();
  if (!(plan.hintergrund && bgUrl)) { const r = new THREE.GridHelper(Math.ceil(Math.max(bodenB, bodenH)), Math.ceil(Math.max(bodenB, bodenH)), 0xc7c7cc, 0xe5e5ea); r.position.set(mx, 0.001, mz); scene.add(r); }

  const beschriftung = (text: string, farbe: string, x: number, y: number, z: number, s = 1) => {
    const c = document.createElement("canvas"), ctx = c.getContext("2d")!;
    ctx.font = "700 44px -apple-system, Helvetica, Arial, sans-serif";
    c.width = Math.ceil(ctx.measureText(text).width) + 36; c.height = 68;
    ctx.font = "700 44px -apple-system, Helvetica, Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,.92)"; ctx.beginPath(); ctx.roundRect(0, 0, c.width, c.height, 20); ctx.fill();
    ctx.fillStyle = farbe; ctx.textBaseline = "middle"; ctx.fillText(text, 18, 36);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    const h = Math.max(0.42, gross / 28) * s; sp.scale.set((h * c.width) / c.height, h, 1); sp.position.set(x, y, z); sp.renderOrder = 10;
    scene.add(sp);
  };

  // Zonen als transparente Volumen
  for (const e of plan.elemente) {
    if (e.typ !== "zone" || e.punkte.length < 3) continue;
    const form = new THREE.Shape(e.punkte.map((p) => new THREE.Vector2(p.x, -p.y)));
    const geo = new THREE.ExtrudeGeometry(form, { depth: e.h, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const zone = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xff3b30, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    scene.add(zone);
    scene.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xd70015 })));
    const m = e.punkte.reduce((a, p) => ({ x: a.x + p.x / e.punkte.length, y: a.y + p.y / e.punkte.length }), { x: 0, y: 0 });
    beschriftung(`${e.name} · ${Math.round(flaeche(e.punkte) * e.h)} m³`, "#c4001d", m.x, e.h + 0.5, m.y, 1.3);
  }

  // Schleusen, Geräte, Notfall
  for (const e of plan.elemente) {
    if (e.typ !== "symbol") continue;
    const s = SYMBOLE[e.art], hh = HOEHE[e.art] || { h: 1 };
    const koerper = new THREE.Mesh(new THREE.BoxGeometry(s.b, hh.h, s.h), new THREE.MeshStandardMaterial({ color: s.farbe, roughness: 0.6, transparent: e.art.startsWith("ps") || e.art === "ms", opacity: e.art.startsWith("ps") || e.art === "ms" ? 0.75 : 1 }));
    koerper.position.set(e.x, (hh.ab || 0) + hh.h / 2, e.y);
    koerper.rotation.y = (-e.dreh * Math.PI) / 180;
    scene.add(koerper);
    if (e.art === "ps4") for (const i of [1, 2, 3]) {
      const wand = new THREE.Mesh(new THREE.BoxGeometry(0.04, hh.h, s.h), new THREE.MeshStandardMaterial({ color: 0x1c1c1e }));
      wand.position.set(-s.b / 2 + (s.b / 4) * i, 0, 0); koerper.add(wand);
    }
    beschriftung(s.kurz === "⚡" ? "Strom" : s.kurz, s.farbe, e.x, (hh.ab || 0) + hh.h + 0.35, e.y, 0.8);
  }

  // Luftstrom als Pfeile
  for (const e of plan.elemente) {
    if (e.typ !== "pfeil") continue;
    const von = new THREE.Vector3(e.von.x, 1.2, e.von.y), nach = new THREE.Vector3(e.nach.x, 1.2, e.nach.y);
    const l = von.distanceTo(nach);
    if (l > 0.1) scene.add(new THREE.ArrowHelper(nach.clone().sub(von).normalize(), von, l, 0x007aff, Math.min(0.6, l * 0.3), 0.3));
  }
  for (const e of plan.elemente) if (e.typ === "text") beschriftung(e.text, "#1c1c1e", e.x, 0.3, e.y, 0.8);

  return { scene, camera, ziel: new THREE.Vector3(mx, 0, mz), textur };
}

/** 3D-Bild ohne Anzeige rendern – wird beim Speichern des Zonenplans automatisch erstellt */
export async function zone3DBild(plan: Zonenplan, bgUrl: string | null, breite = 1800, hoehe = 1200): Promise<Blob | null> {
  try {
    const THREE = await import("three");
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(breite, hoehe, false); renderer.setClearColor(0xf2f2f7);
    const { scene, camera, textur } = szeneBauen(THREE, plan, bgUrl, breite / hoehe);
    await textur;
    renderer.render(scene, camera);
    const b = await new Promise<Blob | null>((ok) => renderer.domElement.toBlob(ok, "image/png"));
    renderer.dispose(); renderer.forceContextLoss();
    return b;
  } catch { return null; }
}

/** 3D-Ansicht der Zone: Grundriss als Boden, Zonen als Volumen, Schleusen und Geräte als Körper. Drehen mit Finger/Maus. */
export default function Zone3D({ plan, bgUrl, onBild }: { plan: Zonenplan; bgUrl: string | null; onBild?: (b: Blob) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const bildRef = useRef<(() => Promise<Blob>) | null>(null);
  const [fehler, setFehler] = useState("");

  useEffect(() => {
    let aus = false, aufraeumen = () => {};
    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      if (aus || !box.current) return;
      const el = box.current;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try { renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); }
      catch { setFehler("Dieses Gerät kann keine 3D-Grafik anzeigen."); return; }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(el.clientWidth, el.clientHeight);
      renderer.setClearColor(0xf2f2f7);
      el.appendChild(renderer.domElement);

      const { scene, camera, ziel } = szeneBauen(THREE, plan, bgUrl, el.clientWidth / el.clientHeight);
      const ctl = new OrbitControls(camera, renderer.domElement);
      ctl.target.copy(ziel); ctl.enableDamping = true; ctl.maxPolarAngle = Math.PI / 2.05; ctl.update();

      let lauf = 0;
      const zeichnen = () => { lauf = requestAnimationFrame(zeichnen); ctl.update(); renderer.render(scene, camera); };
      zeichnen();
      const gr = new ResizeObserver(() => { renderer.setSize(el.clientWidth, el.clientHeight); camera.aspect = el.clientWidth / el.clientHeight; camera.updateProjectionMatrix(); });
      gr.observe(el);
      bildRef.current = () => new Promise((ok) => { renderer.render(scene, camera); renderer.domElement.toBlob((b) => ok(b!), "image/png"); });
      aufraeumen = () => { cancelAnimationFrame(lauf); gr.disconnect(); ctl.dispose(); renderer.dispose(); renderer.domElement.remove(); };
    })().catch(() => setFehler("3D-Ansicht konnte nicht geladen werden."));
    return () => { aus = true; aufraeumen(); };
  }, [plan, bgUrl]);

  return (
    <div>
      <div ref={box} className="zonen-3d" />
      {fehler ? <p className="warn">{fehler}</p> : <p className="mut" style={{ margin: "8px 0 0" }}>Drehen: mit einem Finger ziehen · Zoomen: zwei Finger oder Mausrad · Verschieben: zwei Finger oder rechte Maustaste</p>}
      {onBild && !fehler && <button className="btn" style={{ marginTop: 8 }} onClick={async () => { if (bildRef.current) onBild(await bildRef.current()); }}>📷 3D-Bild in den Ordner</button>}
    </div>
  );
}

/** 3D-Ansicht für einen gespeicherten Plan (lädt den Grundriss selbst) */
export function Zone3DAnsicht({ plan }: { plan: Zonenplan }) {
  const [url, setUrl] = useState<string | null | undefined>(plan.hintergrund ? undefined : null);
  useEffect(() => { let a = true; if (plan.hintergrund) void dateiUrl(plan.hintergrund).then((u) => { if (a) setUrl(u); }); return () => { a = false; }; }, [plan.hintergrund]);
  if (url === undefined) return <p className="mut">3D-Ansicht wird geladen …</p>;
  return <Zone3D plan={plan} bgUrl={url} />;
}
