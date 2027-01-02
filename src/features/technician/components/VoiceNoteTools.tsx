// ============================================================================
// VOICE NOTE TOOLS — Piloto 9001 (Carlos) — v3, 2026-12-26
// Archivo completo de reemplazo para:
//   src/features/technician/components/VoiceNoteTools.tsx
// Se monta SOLO para el técnico piloto (ver config/pilot.ts).
//
//   SECCIÓN 1  Ayudas: formatos, texto del post, archivos del trabajo.
//   SECCIÓN 2  Marca "falta compartir en WhatsApp" (guardada en el teléfono).
//   SECCIÓN 3  VoiceNoteTools: nota de voz + transcripción a la vez. El audio va
//              al almacén nuevo job-media y a la tabla job_media (NO a job_photos,
//              para que ningún reporte, ZIP o galería lo trate como foto).
//   SECCIÓN 3B VideoNoteTools: grabar video en la app (comprimido al grabar,
//              720p) o escoger uno de la galería (hasta 50 MB).
//   SECCIÓN 3C ShareNowButton: compartir a WhatsApp en cualquier momento, con el
//              trabajo abierto, cuantas veces quieran (ej.: foto de llegada).
//   SECCIÓN 4  WhatsAppShareStep: comparte fotos, audios, videos y texto juntos.
//              Después de Done / Not Done sigue siendo obligatorio.
//   SECCIÓN 5  Abrir el paso fuera de la tarjeta + aviso "Falta WhatsApp".
//   SECCIÓN 6  Borrado de video y audio al cierre del día (llama a la función
//              gfs-purge-temp-media; si no está publicada no pasa nada).
// Video y audio se borran del servidor al cierre del día o a las 48 horas;
// las fotos se quedan siempre; la transcripción se queda como texto.
// ============================================================================
import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { sb } from '../../../config/supabase';
import { createAuditLog } from '../../../services/audit.service';

type Props = {
  job: any;
  techId: string | number;
  lang?: string;
  photos?: any[];
  onUseText?: (text: string) => void;
};

export type WhatsAppInfo = { kind: 'done' | 'notdone' | 'update'; billing?: string; note?: string; reason?: string };

const MEDIA_BUCKET = 'job-media';
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_VIDEO_SECONDS = 90;

const boxStyle: any = {
  marginTop: 10, background: '#0a1428', border: '1px solid #9d5fff55', borderRadius: 10, padding: 10,
};
const btnStyle: any = {
  borderRadius: 8, padding: '8px 11px', cursor: 'pointer', fontSize: 11, fontWeight: 700,
  fontFamily: "'Barlow',sans-serif",
};

// ---------------------------------------------------------------------------
// SECCIÓN 1 — Ayudas
// ---------------------------------------------------------------------------

// Formato de grabación: primero los que WhatsApp acepta mejor (m4a / ogg).
function pickAudioMime(): string {
  const MR: any = (window as any).MediaRecorder;
  if (!MR || !MR.isTypeSupported) return '';
  const options = ['audio/mp4', 'audio/aac', 'audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm'];
  for (const o of options) { try { if (MR.isTypeSupported(o)) return o; } catch { /* noop */ } }
  return '';
}

// Formato de video: mp4 primero (iPhone y WhatsApp), luego webm
function pickVideoMime(): string {
  const MR: any = (window as any).MediaRecorder;
  if (!MR || !MR.isTypeSupported) return '';
  const options = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const o of options) { try { if (MR.isTypeSupported(o)) return o; } catch { /* noop */ } }
  return '';
}
function videoExt(type: string): string {
  if (type.includes('quicktime')) return 'mov';
  if (type.includes('mp4')) return 'mp4';
  return 'webm';
}
const baseMime = (t: string) => (t || '').split(';')[0];

// Guarda audio o video en job-media y lo registra en job_media
async function uploadJobMedia(job: any, techId: any, kind: 'audio' | 'video', blob: Blob, ext: string, transcript = ''): Promise<string> {
  const path = `${kind}/${techId}/${job.job_id || job.id}/${Date.now()}.${ext}`;
  const mime = baseMime(blob.type) || (kind === 'audio' ? 'audio/webm' : 'video/webm');
  const { error: upError } = await sb.storage.from(MEDIA_BUCKET).upload(path, blob, { upsert: false, contentType: mime });
  if (upError) throw upError;
  const { data, error } = await sb.rpc('gfs_job_media_add', {
    p_route_id: job.id, p_tech_id: String(techId), p_kind: kind, p_path: path,
    p_mime: mime, p_size: blob.size, p_transcript: transcript || null,
  });
  if (error) throw error;
  return String(data || '');
}

// Extensión para guardar en Storage
function storageExt(type: string): string {
  if (type.includes('mp4') || type.includes('aac')) return 'm4a';
  if (type.includes('ogg')) return 'ogg';
  return 'webm';
}

// Archivo para compartir: Chrome solo deja compartir audio webm con extensión .weba
function shareFileFor(blob: Blob, base: string): File {
  const t = blob.type || '';
  if (t.startsWith('video/')) return new File([blob], `${base}.${videoExt(t)}`, { type: baseMime(t) });
  if (t.includes('mp4') || t.includes('aac')) return new File([blob], `${base}.m4a`, { type: 'audio/mp4' });
  if (t.includes('ogg')) return new File([blob], `${base}.ogg`, { type: 'audio/ogg' });
  if (t.includes('webm')) return new File([blob], `${base}.weba`, { type: 'audio/webm' });
  if (t.includes('png')) return new File([blob], `${base}.png`, { type: 'image/png' });
  if (t.includes('webp')) return new File([blob], `${base}.webp`, { type: 'image/webp' });
  return new File([blob], `${base}.jpg`, { type: t || 'image/jpeg' });
}

function buildShareText(job: any, techId: any, info: WhatsAppInfo, transcripts: string[], photoCount: number, audioCount: number, audioLinks: string[], es: boolean, videoCount = 0, videoLinks: string[] = []): string {
  const hora = new Date().toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
  const lines = [
    `*Guajiro & Sons — Job #${job?.job_id || ''}*`,
    `📍 ${job?.address || ''}${job?.city ? `, ${job.city}` : ''} ${job?.zip || ''}`.trim(),
    `👷 Tech #${techId}`,
    info.kind === 'update'
      ? `📌 ${es ? 'Actualización en sitio' : 'On-site update'} · ${hora}`
      : info.kind === 'done'
        ? `✅ ${es ? 'Completado' : 'Completed'} · Billing: ${info.billing || '-'}`
        : `❌ Not Done · ${es ? 'Razón' : 'Reason'}: ${info.reason || '-'}`,
    info.note && info.note.trim() ? `📝 ${es ? 'Nota' : 'Note'}: ${info.note.trim()}` : '',
    ...transcripts.filter(t => t && t.trim()).map((t, i, arr) => `🎙️ ${es ? 'Transcripción' : 'Transcript'}${arr.length > 1 ? ` ${i + 1}` : ''}: ${t.trim()}`),
    ...audioLinks.map(u => `🔊 ${es ? 'Audio' : 'Audio'}: ${u}`),
    ...videoLinks.map(u => `🎥 Video: ${u}`),
    `📷 ${photoCount} ${es ? 'foto(s)' : 'photo(s)'}${audioCount ? ` · 🎙️ ${audioCount} audio(s)` : ''}${videoCount ? ` · 🎥 ${videoCount} video(s)` : ''}`,
  ];
  return lines.filter(Boolean).join('\n');
}

// Lee las fotos (job_photos) y los audios y videos (job_media) del trabajo
async function loadJobMedia(job: any) {
  const [ph, md] = await Promise.all([
    sb.from('job_photos').select('id,photo_url,photo_type,note,created_at').eq('route_id', job.id).order('created_at', { ascending: true }),
    sb.rpc('gfs_job_media_for_route', { p_route_id: job.id }),
  ]);
  const rows = ((ph as any).data as any[]) || [];
  const media = ((md as any).data as any[]) || [];
  const order = (t: string) => (t === 'evidence' || t === 'before' || !t) ? 0 : 1;
  const photos = rows.filter(r => r.photo_type !== 'voice_note').sort((a, b) => order(a.photo_type) - order(b.photo_type));
  // Notas de voz viejas que hubieran quedado en job_photos también cuentan
  const voice = [
    ...rows.filter(r => r.photo_type === 'voice_note').map(r => ({ id: r.id, url: r.photo_url, transcript: r.note || '' })),
    ...media.filter(m => m.kind === 'audio').map(m => ({ id: m.id, url: m.url || '', transcript: m.transcript || '' })),
  ];
  const videos = media.filter(m => m.kind === 'video' && m.url).map(m => ({ id: m.id, url: m.url }));
  return { photos, voice, videos };
}

// ---------------------------------------------------------------------------
// SECCIÓN 2 — Marca "falta compartir en WhatsApp" (en el teléfono)
// ---------------------------------------------------------------------------
const WA_KEY = 'gfs_wa_pending_v1';
function readWa(): Record<string, any> { try { return JSON.parse(localStorage.getItem(WA_KEY) || '{}') || {}; } catch { return {}; } }
function writeWa(v: Record<string, any>) { try { localStorage.setItem(WA_KEY, JSON.stringify(v)); } catch { /* noop */ } }
const WA_EVENT = 'gfs-wa-pending-changed';
// ── WHATSAPP SHARE · partes por tipo (Dec 28) ──
// En iPhone, si el texto o tipos mezclados van en el mismo envío, WhatsApp manda todo como archivos.
// El texto va solo; fotos, video y audio se comparten cada uno por separado.
function gfsShareParts(files: File[], batch: number): File[][] {
  const img = files.filter(f => (f.type || '').startsWith('image/'));
  const vid = files.filter(f => (f.type || '').startsWith('video/'));
  const aud = files.filter(f => (f.type || '').startsWith('audio/'));
  const rest = files.filter(f => !img.includes(f) && !vid.includes(f) && !aud.includes(f));
  const out: File[][] = [];
  for (let k = 0; k < img.length; k += batch) out.push(img.slice(k, k + batch));
  vid.forEach(f => out.push([f]));
  aud.forEach(f => out.push([f]));
  rest.forEach(f => out.push([f]));
  return out;
}
function gfsPartLabel(b: File[], es: any): string {
  const ty = (b[0] && b[0].type) || '';
  if (ty.startsWith('image/')) return (es ? '📷 Fotos' : '📷 Photos') + ' (' + b.length + ')';
  if (ty.startsWith('video/')) return '🎥 Video';
  if (ty.startsWith('audio/')) return es ? '🎙️ Nota de voz' : '🎙️ Voice note';
  return es ? 'Archivo' : 'File';
}

export function getWhatsAppPending(routeId: any): WhatsAppInfo | null { return readWa()[String(routeId)] || null; }
export function markWhatsAppPending(routeId: any, info: WhatsAppInfo) { const v = readWa(); v[String(routeId)] = { ...info, at: new Date().toISOString() }; writeWa(v); window.dispatchEvent(new CustomEvent(WA_EVENT)); }
export function clearWhatsAppPending(routeId: any) { const v = readWa(); delete v[String(routeId)]; writeWa(v); window.dispatchEvent(new CustomEvent(WA_EVENT)); }

// ---------------------------------------------------------------------------
// SECCIÓN 3 — Nota de voz con transcripción + dictado
// ---------------------------------------------------------------------------
export function VoiceNoteTools({ job, techId, lang, onUseText }: Props) {
  const es = (lang || 'es') === 'es';
  const [msg, setMsg] = useState('');
  // Grabación
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [attaching, setAttaching] = useState(false);
  const [attachedId, setAttachedId] = useState<string>('');
  const [savedText, setSavedText] = useState('');
  const recorderRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const chunksRef = useRef<any[]>([]);
  const timerRef = useRef<any>(null);
  // Texto (dictado o transcripción del audio)
  const [dictating, setDictating] = useState(false);
  const [transcript, setTranscript] = useState('');
  const transcriptRef = useRef('');
  const recognitionRef = useRef<any>(null);
  const finalBaseRef = useRef('');

  const flash = (m: string) => { setMsg(m); window.setTimeout(() => setMsg(''), 4500); };
  const setText = (t: string) => { transcriptRef.current = t; setTranscript(t); };

  useEffect(() => () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    try { streamRef.current?.getTracks?.().forEach((t: any) => t.stop()); } catch { /* noop */ }
    try { recognitionRef.current?.stop?.(); } catch { /* noop */ }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Reconocimiento de voz (se usa en el dictado y mientras se graba audio)
  const startRecognition = (fromScratch: boolean): boolean => {
    const w: any = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) return false;
    const rec = new SR();
    recognitionRef.current = rec;
    rec.lang = 'es-US';
    rec.continuous = true;
    rec.interimResults = true;
    finalBaseRef.current = fromScratch ? '' : (transcriptRef.current ? transcriptRef.current.replace(/\s+$/, '') + ' ' : '');
    rec.onresult = (ev: any) => {
      let finalText = '';
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i += 1) {
        const r = ev.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      if (finalText) finalBaseRef.current += finalText;
      setText(finalBaseRef.current + interim);
    };
    rec.onend = () => setDictating(false);
    rec.onerror = () => setDictating(false);
    try { rec.start(); setDictating(true); return true; } catch { return false; }
  };

  // Adjunta el audio al trabajo, con su transcripción en `note`
  const attachAudio = async (blob: Blob | null = audioBlob) => {
    // GFS PILOTO 9001 solo audio — no subir audio vacío
    if (['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId)) && blob && blob.size < 1000) {
      flash(es ? '⚠️ El audio salió vacío y no se subió. Graba otra vez.' : '⚠️ The audio came out empty and was not uploaded. Record again.');
      return;
    }
    if (!blob) return;
    setAttaching(true);
    try {
      const text = transcriptRef.current.trim();
      const id = await uploadJobMedia(job, techId, 'audio', blob, storageExt(blob.type || ''), text);
      setAttachedId(id || 'ok');
      setSavedText(text);
      flash(es ? '🎙️ Nota de voz y transcripción adjuntas al trabajo.' : '🎙️ Voice note and transcript attached to the job.');
    } catch (e: any) {
      flash((es ? 'Error al adjuntar: ' : 'Attach error: ') + (e?.message || e));
    }
    setAttaching(false);
  };

  // Guarda la transcripción corregida en la misma nota de voz
  const saveEditedTranscript = async () => {
    if (!attachedId || attachedId === 'ok') return;
    const text = transcriptRef.current.trim();
    const { error } = await sb.rpc('gfs_job_media_set_transcript', { p_id: attachedId, p_route_id: job.id, p_text: text });
    if (error) { flash((es ? 'Error: ' : 'Error: ') + error.message); return; }
    setSavedText(text);
    flash(es ? 'Transcripción actualizada.' : 'Transcript updated.');
  };

  // Grabar = audio + transcripción a la vez
  const startRecording = async () => {
    try {
      try { recognitionRef.current?.stop?.(); } catch { /* noop */ }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      const mime = pickAudioMime();
      const recorder = new MediaRecorder(stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: 32000 }); // voz clara, archivo liviano
      recorderRef.current = recorder;
      setAttachedId(''); setSavedText(''); setText('');
      recorder.ondataavailable = (e: any) => { if (e.data && e.data.size) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mime || 'audio/webm' });
        setAudioBlob(blob);
        setAudioUrl((prev) => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob); });
        try { stream.getTracks().forEach((t) => t.stop()); } catch { /* noop */ }
        if (timerRef.current) window.clearInterval(timerRef.current);
        setRecording(false);
        // Espera un momento a que llegue el último pedazo de la transcripción y adjunta solo
        window.setTimeout(() => { attachAudio(blob); }, 1200);
      };
      if (['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId))) recorder.start(1000); else recorder.start();
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
      setRecording(true);
      const ok = ['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId)) ? true : startRecognition(true); // GFS PILOTO 9001 solo audio: sin dictado
      if (!ok) flash(es ? 'Grabando. Este teléfono no transcribe a la vez: usa Dictar después.' : 'Recording. This phone cannot transcribe at the same time: use Dictate afterward.');
    } catch {
      flash(es ? 'No se pudo abrir el micrófono. Revisa el permiso del navegador.' : 'Could not open the microphone. Check the browser permission.');
    }
  };

  const stopRecording = () => {
    try { recognitionRef.current?.stop?.(); } catch { /* noop */ }
    try { recorderRef.current?.stop(); } catch { /* noop */ }
  };

  // Dictado solo-texto (igual que antes)
  const toggleDictation = () => {
    if (dictating) { try { recognitionRef.current?.stop(); } catch { /* noop */ } return; }
    if (!startRecognition(false)) flash(es ? 'Este navegador no soporta dictado por voz.' : 'This browser does not support voice dictation.');
  };

  const transcriptChanged = !!attachedId && transcript.trim() !== savedText;

  return (
    <div style={boxStyle}>
      <div style={{ fontSize: 11, color: '#c8acff', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, fontWeight: 800 }}>
        🎙️ {['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId)) ? (es ? 'Nota de voz (piloto)' : 'Voice note (pilot)') : (es ? 'Nota de voz + transcripción · dictado (piloto)' : 'Voice note + transcript · dictation (pilot)')}
      </div>

      {/* Grabación (audio + transcripción) */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        {!recording
          ? <button onClick={startRecording} disabled={dictating} style={{ ...btnStyle, background: '#ff334822', border: '1px solid #ff3348', color: '#ff6677', opacity: dictating ? 0.5 : 1 }}>⏺ {es ? 'Grabar nota de voz' : 'Record voice note'}</button>
          : <button onClick={stopRecording} style={{ ...btnStyle, background: '#ff3348', border: '1px solid #ff3348', color: '#fff' }}>⏹ {es ? 'Detener' : 'Stop'} ({seconds}s)</button>}
        {audioUrl && !recording && <audio controls src={audioUrl} style={{ height: 34, maxWidth: 210 }} />}
        {audioBlob && !recording && !attachedId && (
          <button onClick={() => attachAudio()} disabled={attaching} style={{ ...btnStyle, background: '#9d5fff22', border: '1px solid #9d5fff', color: '#c8acff', opacity: attaching ? 0.5 : 1 }}>
            {attaching ? '…' : (es ? '📎 Adjuntar al trabajo' : '📎 Attach to job')}
          </button>
        )}
        {attachedId && <span style={{ fontSize: 11, color: '#00dc85', fontWeight: 700 }}>✓ {['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId)) ? (es ? 'Audio adjunto' : 'Audio attached') : (es ? 'Audio + texto adjuntos' : 'Audio + text attached')}</span>}
      </div>

      {!(['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId))) && (<>
      {/* Texto: transcripción del audio o dictado */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
        {!recording && (
          <button onClick={toggleDictation} style={{ ...btnStyle, background: dictating ? '#ffbe00' : '#ffbe0022', border: '1px solid #ffbe00', color: dictating ? '#04091c' : '#ffbe00' }}>
            {dictating ? (es ? '🎤 Escuchando… toca para parar' : '🎤 Listening… tap to stop') : (es ? '🎤 Dictar en español' : '🎤 Dictate in Spanish')}
          </button>
        )}
        {transcript.trim() && onUseText && !recording && (
          <button onClick={() => { onUseText(transcript.trim()); flash(es ? 'Texto aplicado como nota.' : 'Text applied as the note.'); }}
            style={{ ...btnStyle, background: '#00dc8522', border: '1px solid #00dc85', color: '#00dc85' }}>
            ✓ {es ? 'Usar como nota' : 'Use as note'}
          </button>
        )}
        {transcriptChanged && (
          <button onClick={saveEditedTranscript} style={{ ...btnStyle, background: '#00b8f522', border: '1px solid #00b8f5', color: '#00b8f5' }}>
            💾 {es ? 'Guardar transcripción corregida' : 'Save edited transcript'}
          </button>
        )}
      </div>
      <textarea
        value={transcript}
        onChange={(e) => setText(e.target.value)}
        placeholder={es ? 'Aquí aparece lo que dices al grabar o dictar. Lo puedes corregir…' : 'What you say while recording or dictating appears here. You can edit it…'}
        style={{ width: '100%', boxSizing: 'border-box', background: '#071327', border: '1px solid #162e58', borderRadius: 8, padding: '8px 10px', color: '#e6eefc', fontSize: 12, fontFamily: "'Barlow',sans-serif", outline: 'none', minHeight: 70, resize: 'vertical' }}
      />
      <div style={{ fontSize: 10, color: '#8aa0c8', marginTop: 6 }}>
        {es ? 'El audio se borra del servidor al cierre del día; la transcripción se queda. Al darle Done o Not Done te sale el paso para compartir todo en WhatsApp.' : 'The audio is deleted from the server at day close; the transcript stays. After Done or Not Done you get the step to share everything on WhatsApp.'}
      </div>

      </>)}
      {['9001', 'I0CB', '6017', '8807', '8799', '7163', '7102', '7260', '7164', '8723', '7270', '7272', '7137', '6053', '7235', '7419', '8804', 'I03S', 'I0Q2', 'I0QK', '7065'].includes(String(techId)) && <div style={{ fontSize: 10, color: '#8aa0c8', marginTop: 6 }}>{es ? 'El audio se borra del servidor al cierre del día. Escribe tus notas en el campo de notas del trabajo. Al darle Done o Not Done te sale el paso para compartir en WhatsApp.' : 'The audio is deleted from the server at day close. Write your notes in the job notes field. After Done or Not Done you get the step to share on WhatsApp.'}</div>}
      {msg && <div style={{ fontSize: 11, color: '#8aa0c8', marginTop: 8 }}>{msg}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SECCIÓN 3B — Video del trabajo
// Grabado en la app: 1280x720 a ~2.5 Mbps (un minuto pesa unos 19 MB), se ve
// bien en el teléfono. De la galería: se sube tal cual si pesa hasta 50 MB.
// ---------------------------------------------------------------------------
export function VideoNoteTools({ job, techId, lang }: { job: any; techId: any; lang?: string }) {
  const es = (lang || 'es') === 'es';
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(0);
  const [msg, setMsg] = useState('');
  const videoRef = useRef<any>(null);
  const streamRef = useRef<any>(null);
  const recRef = useRef<any>(null);
  const chunksRef = useRef<any[]>([]);
  const timerRef = useRef<any>(null);
  const fileRef = useRef<any>(null);
  const flash = (m: string) => { setMsg(m); window.setTimeout(() => setMsg(''), 6000); };

  const stopStream = () => { try { streamRef.current?.getTracks?.().forEach((t: any) => t.stop()); } catch { /* noop */ } streamRef.current = null; };
  useEffect(() => () => { if (timerRef.current) window.clearInterval(timerRef.current); stopStream(); }, []);

  const upload = async (blob: Blob, ext: string) => {
    if (blob.size > MAX_VIDEO_BYTES) { flash(es ? 'El video pesa más de 50 MB. Grábalo más corto desde aquí.' : 'The video is over 50 MB. Record a shorter one here.'); return; }
    setBusy(true);
    try {
      await uploadJobMedia(job, techId, 'video', blob, ext);
      setCount((c) => c + 1);
      flash(es ? `🎥 Video adjunto (${(blob.size / 1048576).toFixed(1)} MB). Se borra del servidor al cierre del día.` : `🎥 Video attached (${(blob.size / 1048576).toFixed(1)} MB). Deleted from the server at day close.`);
    } catch (e: any) { flash((es ? 'No se pudo subir el video: ' : 'Could not upload the video: ') + (e?.message || e)); }
    setBusy(false);
  };

  const openCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true });
      streamRef.current = stream; setOpen(true);
      window.setTimeout(() => { if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play?.().catch(() => {}); } }, 50);
    } catch { flash(es ? 'No se pudo abrir la cámara. Revisa el permiso del navegador.' : 'Could not open the camera. Check the browser permission.'); }
  };

  const start = () => {
    const mime = pickVideoMime();
    const rec = new MediaRecorder(streamRef.current, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2500000, audioBitsPerSecond: 64000 });
    recRef.current = rec; chunksRef.current = [];
    rec.ondataavailable = (e: any) => { if (e.data && e.data.size) chunksRef.current.push(e.data); };
    rec.onstop = () => {
      const type = rec.mimeType || mime || 'video/webm';
      const blob = new Blob(chunksRef.current, { type });
      if (timerRef.current) window.clearInterval(timerRef.current);
      setRecording(false); setOpen(false); stopStream();
      upload(blob, videoExt(type));
    };
    rec.start(1000);
    setSeconds(0); setRecording(true);
    timerRef.current = window.setInterval(() => setSeconds((s) => {
      if (s + 1 >= MAX_VIDEO_SECONDS) { try { recRef.current?.stop(); } catch { /* noop */ } }
      return s + 1;
    }), 1000);
  };
  const stop = () => { try { recRef.current?.stop(); } catch { /* noop */ } };
  const cancel = () => { if (timerRef.current) window.clearInterval(timerRef.current); setRecording(false); setOpen(false); stopStream(); };

  const pickFile = (e: any) => {
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    upload(f, videoExt(f.type || 'video/mp4'));
  };

  return (
    <div style={{ ...boxStyle, borderColor: '#00b8f555' }}>
      <div style={{ fontSize: 11, color: '#7fd8ff', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8, fontWeight: 800 }}>
        🎥 {es ? 'Video del trabajo (piloto)' : 'Job video (pilot)'}{count ? ` · ${count}` : ''}
      </div>
      {!open && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button onClick={openCamera} disabled={busy} style={{ ...btnStyle, background: '#00b8f522', border: '1px solid #00b8f5', color: '#00b8f5', opacity: busy ? 0.5 : 1 }}>⏺ {es ? 'Grabar video' : 'Record video'}</button>
          <button onClick={() => fileRef.current?.click()} disabled={busy} style={{ ...btnStyle, background: 'none', border: '1px solid #162e58', color: '#e6eefc', opacity: busy ? 0.5 : 1 }}>📁 {es ? 'De la galería' : 'From gallery'}</button>
          <input ref={fileRef} type="file" accept="video/*" onChange={pickFile} style={{ display: 'none' }} />
          {busy && <span style={{ fontSize: 11, color: '#8aa0c8' }}>{es ? 'Subiendo video…' : 'Uploading video…'}</span>}
        </div>
      )}
      {open && (
        <div>
          <video ref={videoRef} muted playsInline style={{ width: '100%', borderRadius: 8, background: '#000', maxHeight: 260 }} />
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            {!recording
              ? <button onClick={start} style={{ ...btnStyle, background: '#ff3348', border: '1px solid #ff3348', color: '#fff' }}>⏺ {es ? 'Empezar' : 'Start'}</button>
              : <button onClick={stop} style={{ ...btnStyle, background: '#ff3348', border: '1px solid #ff3348', color: '#fff' }}>⏹ {es ? 'Detener' : 'Stop'} ({seconds}s / {MAX_VIDEO_SECONDS}s)</button>}
            <button onClick={cancel} style={{ ...btnStyle, background: 'none', border: '1px solid #162e58', color: '#8aa0c8' }}>{es ? 'Cancelar' : 'Cancel'}</button>
          </div>
        </div>
      )}
      <div style={{ fontSize: 10, color: '#8aa0c8', marginTop: 6 }}>{es ? `Hasta ${MAX_VIDEO_SECONDS} segundos grabando aquí. El video se borra del servidor al cierre del día o a las 48 horas.` : `Up to ${MAX_VIDEO_SECONDS} seconds when recorded here. Deleted from the server at day close or after 48 hours.`}</div>
      {msg && <div style={{ fontSize: 11, color: '#8aa0c8', marginTop: 6 }}>{msg}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// SECCIÓN 3C — Compartir ahora (trabajo abierto, cuantas veces quieran)
// ---------------------------------------------------------------------------
export function ShareNowButton({ job, techId, lang }: { job: any; techId: any; lang?: string }) {
  const es = (lang || 'es') === 'es';
  return (
    <button onClick={(e) => { e.stopPropagation(); if (!navigator.onLine) { alert(es ? 'Necesitas señal para compartir.' : 'You need signal to share.'); return; } openWhatsAppStep(job, techId, lang, { kind: 'update' }); }}
      style={{ ...btnStyle, width: '100%', marginTop: 10, padding: '11px 12px', fontSize: 13, background: '#25d36622', border: '1px solid #25d366', color: '#25d366' }}>
      📲 {es ? 'Compartir a WhatsApp ahora (fotos, audio y video subidos)' : 'Share to WhatsApp now (uploaded photos, audio and video)'}
    </button>
  );
}

// ---------------------------------------------------------------------------
// SECCIÓN 4 — Paso obligatorio: Compartir en WhatsApp
// ---------------------------------------------------------------------------
const BATCH = 10;

export function WhatsAppShareStep({ job, techId, lang, info, onShared, onClose }: {
  job: any; techId: any; lang?: string; info: WhatsAppInfo; onShared?: () => void; onClose: () => void;
}) {
  const es = (lang || 'es') === 'es';
  const [stage, setStage] = useState<'loading' | 'ready' | 'shared'>('loading');
  const [files, setFiles] = useState<File[]>([]);
  const [text, setTextState] = useState('');
  const [counts, setCounts] = useState({ photos: 0, audios: 0, videos: 0 });
  const isUpdate = info.kind === 'update';
  const [batches, setBatches] = useState<File[][] | null>(null);
  const [sentBatches, setSentBatches] = useState<number[]>([]);
  // GFS WA2: primero se manda el texto solo; luego fotos y videos debajo, sin texto
  const [textSent, setTextSent] = useState(false);
  const [msg, setMsg] = useState('');

  // Prepara los archivos ANTES del toque (el iPhone exige compartir al instante)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { photos, voice, videos } = await loadJobMedia(job);
        const out: File[] = [];
        const audioLinks: string[] = [];
        const nav: any = navigator as any;
        let i = 0;
        for (const p of photos) {
          try { const b = await (await fetch(p.photo_url)).blob(); out.push(shareFileFor(b, `foto-${job.job_id || 'job'}-${++i}`)); } catch { /* sigue */ }
        }
        let a = 0;
        let audios = 0;
        for (const v of voice) {
          if (!v.url) continue; // audio ya borrado: queda la transcripción en el texto
          try {
            const b = await (await fetch(v.url)).blob();
            const f = shareFileFor(b, `nota-voz-${job.job_id || 'job'}-${++a}`);
            if (nav.canShare && nav.canShare({ files: [f] })) { out.push(f); audios += 1; }
            else audioLinks.push(v.url); // el teléfono no deja compartir este audio: va como enlace
          } catch { audioLinks.push(v.url); }
        }
        let vi = 0;
        let vids = 0;
        const videoLinks: string[] = [];
        for (const v of videos) {
          try {
            const b = await (await fetch(v.url)).blob();
            const f = shareFileFor(b, `video-${job.job_id || 'job'}-${++vi}`);
            if (nav.canShare && nav.canShare({ files: [f] })) { out.push(f); vids += 1; }
            else videoLinks.push(v.url);
          } catch { videoLinks.push(v.url); }
        }
        const t = buildShareText(job, techId, info, voice.map(v => v.transcript || ''), photos.length, voice.filter(v => v.url).length, audioLinks, es, videos.length, videoLinks);
        if (!alive) return;
        setFiles(out); setTextState(t); setCounts({ photos: photos.length, audios, videos: vids }); setStage('ready');
      } catch {
        if (!alive) return;
        setTextState(buildShareText(job, techId, info, [], 0, 0, [], es)); setStage('ready');
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.id]);

  const markShared = (how: string) => {
    if (!isUpdate) clearWhatsAppPending(job.id);
    setStage('shared');
    onShared?.();
    createAuditLog({
      action: 'whatsapp_shared', entity: 'route', entityId: job.id,
      metadata: { tech_id: String(techId), job_id: job.job_id, kind: info.kind, how, photos: counts.photos, audios: counts.audios, videos: counts.videos, summary: `Job ${job.job_id || ''} shared to WhatsApp (${how})` },
    }).catch(() => {});
  };

  // WHATSAPP EN UN SOLO TOQUE: texto + todas las fotos + video + audio en una sola hoja de compartir.
  // Si el teléfono no acepta todo junto, manda fotos y video con el texto y deja el audio en un botón aparte.
  const shareAll = async () => {
    const nav: any = navigator as any;
    try { navigator.clipboard?.writeText(text).catch(() => {}); } catch { /* noop */ }
    if (!files.length) { shareTextOnly(); return; }
    const img = files.filter(f => (f.type || '').startsWith('image/'));
    const vid = files.filter(f => (f.type || '').startsWith('video/'));
    const aud = files.filter(f => (f.type || '').startsWith('audio/'));
    const rest = files.filter(f => !img.includes(f) && !vid.includes(f) && !aud.includes(f));
    const todo = [...img, ...vid, ...aud, ...rest];
    const can = (fs: File[]) => { try { return !nav.canShare || nav.canShare({ files: fs, text }); } catch { return false; } };
    // GFS MEDIA: en iPhone, si va un audio mezclado, WhatsApp manda TODO como documento.
    // Fotos y videos salen solos (álbum en el chat); los audios quedan en su propio botón verde.
    let enviar = [...img, ...vid]; let quedan: File[] = [...aud, ...rest];
    if (!enviar.length) { enviar = todo; quedan = []; }
    if (!nav.share || !enviar.length || !can(enviar)) {
      setBatches(gfsShareParts(files, BATCH)); setSentBatches([]);
      setMsg(es ? 'Tu teléfono no deja mandar todo junto. Toca cada botón verde y escoge el mismo grupo.' : 'Your phone cannot send everything at once. Tap each green button and pick the same group.');
      return;
    }
    try {
      await nav.share({ files: enviar }); // GFS WA2: sin texto, el texto ya salió en su propio mensaje
      if (quedan.length) {
        setBatches(gfsShareParts(quedan, BATCH)); setSentBatches([]);
        setMsg(es ? 'Fotos y video enviados. Falta la nota de voz: toca el botón verde.' : 'Photos and video sent. Voice note left: tap the green button.');
      } else markShared('all');
    } catch (e: any) {
      if (e?.name === 'AbortError') { setMsg(es ? 'No se compartió. Toca otra vez y escoge tu grupo.' : 'Not shared. Tap again and pick your group.'); return; }
      setBatches(gfsShareParts(files, BATCH)); setSentBatches([]);
      setMsg((es ? 'No se pudo mandar todo junto: ' : 'Could not send everything at once: ') + (e?.message || e));
    }
  };

  // GFS WA2: toque 1 — manda solo el texto, para que quede en su propio mensaje arriba de las fotos
  const shareText = async () => {
    const nav: any = navigator as any;
    if (!nav.share) {
      try { await nav.clipboard?.writeText(text); } catch {}
      setTextSent(true);
      setMsg(es ? 'Texto copiado. Pégalo en el grupo y luego toca Fotos y videos.' : 'Text copied. Paste it in the group, then tap Photos and videos.');
      return;
    }
    try {
      await nav.share({ text });
      if (!files.length) { markShared('text'); return; }
      setTextSent(true);
      setMsg(es ? 'Texto enviado. Ahora toca Fotos y videos y escoge el mismo grupo.' : 'Text sent. Now tap Photos and videos and pick the same group.');
    } catch (e: any) {
      if (e?.name === 'AbortError') setMsg(es ? 'No se compartió. Toca otra vez y escoge tu grupo.' : 'Not shared. Tap again and pick your group.');
      else setMsg((es ? 'No se pudo mandar el texto: ' : 'Could not send the text: ') + (e?.message || e));
    }
  };

  const shareBatch = async (idx: number) => {
    const nav: any = navigator as any;
    try {
      await nav.share({ files: batches![idx] });
      const next = [...sentBatches, idx];
      setSentBatches(next);
      if (next.length === batches!.length) markShared('parts');
    } catch (e: any) {
      if (e?.name !== 'AbortError') setMsg((es ? 'No se pudo compartir: ' : 'Could not share: ') + (e?.message || e));
    }
  };

  const shareTextOnly = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    if (!files.length) markShared('text');
  };

  const copyText = async () => {
    try { await navigator.clipboard.writeText(text); setMsg(es ? 'Texto copiado. Pégalo en el grupo si no salió con las fotos.' : 'Text copied. Paste it in the group if it did not go with the photos.'); }
    catch { setMsg(es ? 'No se pudo copiar el texto.' : 'Could not copy the text.'); }
  };

  const big: any = { ...btnStyle, width: '100%', padding: '14px 12px', fontSize: 15, marginBottom: 8 };
  return (
    <div onClick={e => e.stopPropagation()} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.88)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div style={{ background: '#0b1830', border: '1px solid #25d36688', borderRadius: 16, padding: 18, width: '100%', maxWidth: 430, color: '#e6eefc', maxHeight: '90vh', overflowY: 'auto' }}>
        <div style={{ fontFamily: "'Barlow Condensed',sans-serif", fontSize: 22, fontWeight: 900, color: '#25d366' }}>
          📲 {isUpdate ? (es ? 'Compartir en WhatsApp' : 'Share on WhatsApp') : (es ? 'Paso obligatorio: Compartir en WhatsApp' : 'Required step: Share on WhatsApp')}
        </div>
        <div style={{ fontSize: 12, color: '#8aa0c8', margin: '6px 0 12px' }}>
          #{job?.job_id} · {es ? 'Escoge tu grupo de WhatsApp y envía.' : 'Pick your WhatsApp group and send.'}
          {stage !== 'loading' && <><br />📷 {counts.photos} · 🎙️ {counts.audios} · 🎥 {counts.videos}</>}
        </div>

        {stage === 'loading' && <div style={{ color: '#8aa0c8', padding: 12, textAlign: 'center' }}>{es ? 'Preparando fotos, audio y video…' : 'Preparing photos, audio and video…'}</div>}

        {stage === 'ready' && !batches && !textSent && (
          <button onClick={shareText} style={{ ...big, background: '#25d366', border: '1px solid #25d366', color: '#04091c' }}>
            {es ? '1️⃣ Compartir texto' : '1️⃣ Share text'}
          </button>
        )}
        {stage === 'ready' && !batches && textSent && (
          <button onClick={shareAll} style={{ ...big, background: '#25d366', border: '1px solid #25d366', color: '#04091c' }}>
            {es ? '2️⃣ Fotos y videos' : '2️⃣ Photos and videos'}
          </button>
        )}
        {stage === 'ready' && batches && batches.map((b, i) => (
          <button key={i} onClick={() => shareBatch(i)} disabled={sentBatches.includes(i)}
            style={{ ...big, background: sentBatches.includes(i) ? '#00dc8522' : '#25d366', border: '1px solid #25d366', color: sentBatches.includes(i) ? '#00dc85' : '#04091c' }}>
            {sentBatches.includes(i) ? '✓ ' : '📤 '}{gfsPartLabel(b, es)}
          </button>
        ))}

        {stage !== 'loading' && (
          <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
            <button onClick={copyText} style={{ ...btnStyle, flex: 1, background: 'none', border: '1px solid #162e58', color: '#e6eefc' }}>📋 {es ? 'Copiar texto' : 'Copy text'}</button>
            <button onClick={shareTextOnly} style={{ ...btnStyle, flex: 1, background: 'none', border: '1px solid #25d36666', color: '#25d366' }}>💬 {es ? 'Enviar solo el texto' : 'Send text only'}</button>
          </div>
        )}

        {stage === 'shared' && (
          <>
            <div style={{ color: '#00dc85', fontWeight: 800, margin: '8px 0' }}>✅ {es ? 'Compartido. Revisa que llegó a tu grupo.' : 'Shared. Check that it reached your group.'}</div>
            <button onClick={() => { setBatches(gfsShareParts(files, BATCH)); setSentBatches([]); setMsg(''); setStage('ready'); }} style={{ background: 'none', border: 'none', color: '#8aa0c8', fontSize: 12, margin: '0 0 8px', cursor: 'pointer', textDecoration: 'underline' }}>
              {es ? '¿Faltó algo o llegó como archivo? Mandar por partes' : 'Something missing? Send in parts'}
            </button>
            <button onClick={onClose} style={{ ...big, background: '#00dc85', border: 'none', color: '#04091c' }}>{es ? 'Listo' : 'Done'}</button>
          </>
        )}

        {msg && <div style={{ fontSize: 12, color: '#ffbe00', margin: '6px 0' }}>{msg}</div>}

        {stage !== 'shared' && (
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#ff6677', fontSize: 11, marginTop: 6, cursor: 'pointer', textDecoration: 'underline' }}>
            {isUpdate ? (es ? 'Cerrar' : 'Close') : (es ? 'Compartir después (el trabajo queda marcado: Falta WhatsApp)' : 'Share later (job stays marked: WhatsApp missing)')}
          </button>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// SECCIÓN 5 — Abrir el paso obligatorio fuera de la tarjeta
// Al darle Done la tarjeta sale de la lista de Pendientes y se desmonta; por eso
// el paso se monta aparte en <body> y sigue abierto hasta compartir o cerrar.
// ---------------------------------------------------------------------------
let waHost: { el: HTMLDivElement; root: any } | null = null;
export function openWhatsAppStep(job: any, techId: any, lang: string | undefined, info: WhatsAppInfo) {
  if (info.kind !== 'update') markWhatsAppPending(job.id, info);
  closeWhatsAppStep();
  const el = document.createElement('div');
  el.setAttribute('data-gfs', 'wa-step');
  document.body.appendChild(el);
  const root = createRoot(el);
  waHost = { el, root };
  root.render(<WhatsAppShareStep job={job} techId={techId} lang={lang} info={info} onClose={closeWhatsAppStep} />);
}
export function closeWhatsAppStep() {
  if (!waHost) return;
  const h = waHost; waHost = null;
  window.setTimeout(() => { try { h.root.unmount(); } catch { /* noop */ } try { h.el.remove(); } catch { /* noop */ } }, 0);
}

// Aviso fijo en la tarjeta mientras falte compartir (también para cierres en cola sin señal)
export function WhatsAppPendingBanner({ job, techId, lang }: { job: any; techId: any; lang?: string }) {
  const es = (lang || 'es') === 'es';
  const [info, setInfo] = useState<WhatsAppInfo | null>(() => getWhatsAppPending(job.id));
  useEffect(() => {
    const h = () => setInfo(getWhatsAppPending(job.id));
    window.addEventListener(WA_EVENT, h);
    window.addEventListener('storage', h);
    return () => { window.removeEventListener(WA_EVENT, h); window.removeEventListener('storage', h); };
  }, [job?.id]);
  if (!info) return null;
  return (
    <button onClick={(e) => { e.stopPropagation(); if (!navigator.onLine) { alert(es ? 'Necesitas señal para compartir las fotos.' : 'You need signal to share the photos.'); return; } openWhatsAppStep(job, techId, lang, info); }}
      style={{ ...btnStyle, display: 'block', width: 'calc(100% - 16px)', margin: '6px 8px 8px', background: '#25d36622', border: '1px solid #25d366', color: '#25d366', fontSize: 12 }}>
      📲 {es ? 'Falta compartir en WhatsApp — toca para enviar' : 'WhatsApp share missing — tap to send'}
    </button>
  );
}

// ---------------------------------------------------------------------------
// SECCIÓN 6 — Borrar video y audio del servidor al cierre del día
// La función decide qué toca borrar (cierre hecho y nada pendiente, o 48 horas).
// ---------------------------------------------------------------------------
export function purgeTempMediaForTech(techId: any) {
  try { sb.functions.invoke('gfs-purge-temp-media', { body: { tech_id: String(techId) } }).catch(() => {}); } catch { /* noop */ }
}

export default VoiceNoteTools;
